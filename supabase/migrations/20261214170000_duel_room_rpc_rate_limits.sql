-- BLOODCHAOS duel room RPC hardening.
-- Rate-limit room creation, room-code joins and matchmaking on the server.
-- Clients must use the RPCs; direct room creation is disabled.

alter table public.duel_rooms add column if not exists matchmaking boolean not null default false;
create index if not exists duel_rooms_matchmaking_waiting_idx
  on public.duel_rooms(created_at)
  where matchmaking=true and status='waiting' and guest_id is null;

-- Centralized limits for room creation, matchmaking and room-code guessing.
create table if not exists public.duel_rate_limits (
  user_id uuid not null references auth.users(id) on delete cascade,
  action text not null check (action in ('create','join','match')),
  window_started_at timestamptz not null default clock_timestamp(),
  attempts integer not null default 1 check (attempts >= 0),
  updated_at timestamptz not null default clock_timestamp(),
  primary key(user_id,action)
);
alter table public.duel_rate_limits enable row level security;
revoke all on public.duel_rate_limits from public, anon, authenticated;

create or replace function public.bc_duel_check_rate_limit(
  p_action text,
  p_limit integer,
  p_window_seconds integer
)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user uuid := auth.uid();
  v_now timestamptz := clock_timestamp();
  v_attempts integer;
begin
  if v_user is null then raise exception 'Authentication required'; end if;
  if p_action not in ('create','join','match') or p_limit<1 or p_window_seconds<1 then
    raise exception 'Invalid rate limit parameters';
  end if;

  insert into public.duel_rate_limits(user_id,action,window_started_at,attempts,updated_at)
  values(v_user,p_action,v_now,1,v_now)
  on conflict(user_id,action) do update set
    window_started_at=case
      when v_now-public.duel_rate_limits.window_started_at>=make_interval(secs=>p_window_seconds)
      then v_now else public.duel_rate_limits.window_started_at end,
    attempts=case
      when v_now-public.duel_rate_limits.window_started_at>=make_interval(secs=>p_window_seconds)
      then 1 else least(p_limit+1,public.duel_rate_limits.attempts+1) end,
    updated_at=v_now
  returning attempts into v_attempts;

  return v_attempts<=p_limit;
end;
$$;
revoke all on function public.bc_duel_check_rate_limit(text,integer,integer) from public, anon, authenticated;

-- Manual room creation is server-owned; clients no longer INSERT duel_rooms.
create or replace function public.bc_create_duel_room()
returns public.duel_rooms
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user uuid := auth.uid();
  v_room public.duel_rooms;
  v_code text;
begin
  if v_user is null then raise exception 'Нужно войти в аккаунт.'; end if;
  -- Serialize all room-entry RPCs for this player, including create/join/match.
  perform pg_advisory_xact_lock(hashtextextended('bloodchaos_duel_user:'||v_user::text,0));
  if public.bc_user_is_restricted('account_lock') then raise exception 'Аккаунт ограничен.' using errcode='42501'; end if;
  if not public.bc_duel_check_rate_limit('create',5,600) then
    raise exception 'Слишком часто создаёшь комнаты. Подожди 10 минут.';
  end if;
  update public.duel_rooms set status='cancelled'
  where host_id=v_user and status='waiting' and guest_id is null
    and ((matchmaking=true and created_at<=clock_timestamp()-interval '3 minutes')
      or (matchmaking=false and created_at<=clock_timestamp()-interval '10 minutes'));
  select * into v_room from public.duel_rooms
  where host_id=v_user and status='waiting' and guest_id is null and matchmaking=false
  order by created_at desc limit 1 for update;
  if found then
    perform 1 from public.profiles p where p.id=v_user for update;
    if not found then raise exception 'Профиль командира не найден.'; end if;
    if public.bc_user_is_restricted('account_lock') then raise exception 'Аккаунт ограничен.' using errcode='42501'; end if;
    return v_room;
  end if;

  if exists(select 1 from public.duel_rooms where status in ('waiting','playing')
            and (host_id=v_user or guest_id=v_user)) then
    return null;
  end if;

  perform 1 from public.profiles p where p.id=v_user for update;
  if not found then raise exception 'Профиль командира не найден.'; end if;
  if public.bc_user_is_restricted('account_lock') then raise exception 'Аккаунт ограничен.' using errcode='42501'; end if;
  perform pg_advisory_xact_lock(hashtext('bloodchaos_room_code_generation'));
  loop
    v_code:=upper(substr(md5(random()::text||clock_timestamp()::text||gen_random_uuid()::text),1,6));
    exit when not exists(select 1 from public.duel_rooms where code=v_code);
  end loop;

  insert into public.duel_rooms(code,host_id,status,matchmaking)
  values(v_code,v_user,'waiting',false)
  returning * into v_room;
  return v_room;
end;
$$;
revoke all on function public.bc_create_duel_room() from public, anon, authenticated;
grant execute on function public.bc_create_duel_room() to authenticated;
drop policy if exists "players can create own duel room" on public.duel_rooms;
revoke insert on public.duel_rooms from public, anon, authenticated;

-- Room-code joins are rate-limited and expired matchmaking rooms are closed.
create or replace function public.bc_join_duel(p_code text)
returns public.duel_rooms
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user uuid := auth.uid();
  v_room public.duel_rooms;
  v_locked_profiles integer;
begin
  if v_user is null then raise exception 'Нужно войти в аккаунт.'; end if;
  perform pg_advisory_xact_lock(hashtext('bloodchaos_random_matchmaking'));
  -- Serialize all room-entry RPCs for this player, including create/join/match.
  perform pg_advisory_xact_lock(hashtextextended('bloodchaos_duel_user:'||v_user::text,0));
  if public.bc_user_is_restricted('account_lock') then raise exception 'Аккаунт ограничен.' using errcode='42501'; end if;
  if not public.bc_duel_check_rate_limit('join',8,60) then
    raise exception 'Слишком много попыток входа. Подожди минуту.';
  end if;
  select * into v_room from public.duel_rooms
  where code=upper(trim(p_code))
  for update;
  -- Return normally so the failed code attempt is committed to the rate-limit counter.
  if not found then return null; end if;
  -- Lock both participants in the same room -> profiles order used by duel input.
  perform p.id from public.profiles p
  where p.id in (v_user,v_room.host_id)
  order by p.id for update;
  get diagnostics v_locked_profiles = row_count;
  if v_locked_profiles <> case when v_user=v_room.host_id then 1 else 2 end then
    raise exception 'Профиль участника дуэли не найден.';
  end if;
  if public.bc_user_is_restricted('account_lock') then raise exception 'Аккаунт ограничен.' using errcode='42501'; end if;
  if exists(select 1 from public.bc_user_sanctions s
            where s.user_id=v_room.host_id and s.kind='account_lock'
              and s.revoked_at is null and (s.expires_at is null or s.expires_at>clock_timestamp())) then
    update public.duel_rooms set status='cancelled' where id=v_room.id returning * into v_room;
    return v_room;
  end if;

  if v_room.status='playing' and (v_room.host_id=v_user or v_room.guest_id=v_user) then
    return v_room;
  end if;
  if exists(select 1 from public.duel_rooms where status in ('waiting','playing')
            and (host_id=v_user or guest_id=v_user)) then
    return null;
  end if;
  if v_room.host_id=v_user then return null; end if;
  if v_room.status<>'waiting' or v_room.guest_id is not null then
    return null;
  end if;
  if (v_room.matchmaking and v_room.created_at<clock_timestamp()-interval '3 minutes')
     or (not v_room.matchmaking and v_room.created_at<clock_timestamp()-interval '10 minutes') then
    update public.duel_rooms set status='cancelled' where id=v_room.id returning * into v_room;
    return v_room;
  end if;

  update public.duel_rooms set guest_id=v_user,status='playing'
  where id=v_room.id returning * into v_room;
  return v_room;
end;
$$;
revoke all on function public.bc_join_duel(text) from public, anon, authenticated;
grant execute on function public.bc_join_duel(text) to authenticated;

-- Random matchmaking reuses the caller's own queue room and expires abandoned
-- queue entries. A player cannot hold several active rooms simultaneously.
create or replace function public.bc_find_match()
returns public.duel_rooms
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user uuid := auth.uid();
  v_room public.duel_rooms;
  v_locked_profiles integer;
  v_code text;
begin
  if v_user is null then raise exception 'Сначала войди в аккаунт.'; end if;
  perform pg_advisory_xact_lock(hashtext('bloodchaos_random_matchmaking'));
  -- Serialize all room-entry RPCs for this player, including create/join/match.
  perform pg_advisory_xact_lock(hashtextextended('bloodchaos_duel_user:'||v_user::text,0));
  if public.bc_user_is_restricted('account_lock') then raise exception 'Аккаунт ограничен.' using errcode='42501'; end if;

  if not public.bc_duel_check_rate_limit('match',6,60) then
    raise exception 'Слишком часто запускаешь поиск. Подожди минуту.';
  end if;

  update public.duel_rooms set status='cancelled'
  where matchmaking=true and status='waiting' and guest_id is null
    and created_at<=clock_timestamp()-interval '3 minutes';
  update public.duel_rooms set status='cancelled'
  where host_id=v_user and status='waiting' and guest_id is null
    and matchmaking=false and created_at<=clock_timestamp()-interval '10 minutes';
  select * into v_room from public.duel_rooms
  where matchmaking=true and status='playing'
    and (host_id=v_user or guest_id=v_user)
  order by created_at desc limit 1 for update;
  if found then
    perform 1 from public.profiles p where p.id=v_user for update;
    if not found then raise exception 'Профиль командира не найден.'; end if;
    if public.bc_user_is_restricted('account_lock') then raise exception 'Аккаунт ограничен.' using errcode='42501'; end if;
    return v_room;
  end if;

  select * into v_room from public.duel_rooms
  where host_id=v_user and matchmaking=true and status='waiting' and guest_id is null
  order by created_at desc limit 1 for update;
  if found then
    perform 1 from public.profiles p where p.id=v_user for update;
    if not found then raise exception 'Профиль командира не найден.'; end if;
    if public.bc_user_is_restricted('account_lock') then raise exception 'Аккаунт ограничен.' using errcode='42501'; end if;
    return v_room;
  end if;

  if exists(select 1 from public.duel_rooms where status in ('waiting','playing')
            and (host_id=v_user or guest_id=v_user)) then
    return null;
  end if;

  select * into v_room from public.duel_rooms
  where matchmaking=true and status='waiting' and guest_id is null
    and host_id<>v_user and created_at>clock_timestamp()-interval '3 minutes'
  order by created_at asc limit 1 for update;

  if found then
    -- Lock both participants in the same room -> profiles order used by duel input.
    perform p.id from public.profiles p
    where p.id in (v_user,v_room.host_id)
    order by p.id for update;
    get diagnostics v_locked_profiles = row_count;
    if v_locked_profiles<>case when v_user=v_room.host_id then 1 else 2 end then
      raise exception 'Профиль участника дуэли не найден.';
    end if;
    if public.bc_user_is_restricted('account_lock') then raise exception 'Аккаунт ограничен.' using errcode='42501'; end if;
    if exists(select 1 from public.bc_user_sanctions s
              where s.user_id=v_room.host_id and s.kind='account_lock'
                and s.revoked_at is null and (s.expires_at is null or s.expires_at>clock_timestamp())) then
      update public.duel_rooms set status='cancelled' where id=v_room.id;
      return null;
    end if;
    update public.duel_rooms set guest_id=v_user,status='playing'
    where id=v_room.id returning * into v_room;
    return v_room;
  end if;

  perform 1 from public.profiles p where p.id=v_user for update;
  if not found then raise exception 'Профиль командира не найден.'; end if;
  if public.bc_user_is_restricted('account_lock') then raise exception 'Аккаунт ограничен.' using errcode='42501'; end if;
  perform pg_advisory_xact_lock(hashtext('bloodchaos_room_code_generation'));
  loop
    v_code:=upper(substr(md5(random()::text||clock_timestamp()::text||gen_random_uuid()::text),1,6));
    exit when not exists(select 1 from public.duel_rooms where code=v_code);
  end loop;
  insert into public.duel_rooms(code,host_id,status,matchmaking)
  values(v_code,v_user,'waiting',true)
  returning * into v_room;
  return v_room;
end;
$$;
revoke all on function public.bc_find_match() from public, anon, authenticated;
grant execute on function public.bc_find_match() to authenticated;
