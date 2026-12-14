-- BLOODCHAOS security update 2: authoritative server-side tank duel simulation.
-- Clients submit only bounded movement/aim/fire input. PostgreSQL owns positions,
-- projectiles, collisions, HP, score, winner and one-time XP rewards.

create table if not exists public.duel_authority (
  room_id uuid primary key references public.duel_rooms(id) on delete cascade,
  state jsonb not null,
  host_seq bigint not null default 0,
  guest_seq bigint not null default 0,
  host_input_at timestamptz,
  guest_input_at timestamptz,
  host_last_shot timestamptz,
  guest_last_shot timestamptz,
  last_tick_at timestamptz not null default clock_timestamp(),
  status text not null default 'playing' check (status in ('playing','finished')),
  winner_id uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default clock_timestamp()
);

alter table public.duel_authority enable row level security;
drop policy if exists "duel participants can read authoritative state" on public.duel_authority;
create policy "duel participants can read authoritative state"
on public.duel_authority for select to authenticated
using (
  exists (
    select 1 from public.duel_rooms r
    where r.id = room_id and (r.host_id = auth.uid() or r.guest_id = auth.uid())
  )
);
revoke all on public.duel_authority from public, anon, authenticated;
grant select on public.duel_authority to authenticated;

create table if not exists public.duel_rewards (
  room_id uuid not null references public.duel_rooms(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  xp_awarded integer not null check (xp_awarded between 0 and 100),
  created_at timestamptz not null default clock_timestamp(),
  primary key (room_id, user_id)
);
alter table public.duel_rewards enable row level security;
revoke all on public.duel_rewards from public, anon, authenticated;

create or replace function public.bc_duel_submit_input(
  p_room_id uuid,
  p_seq bigint,
  p_move_x integer,
  p_move_y integer,
  p_aim double precision,
  p_fire boolean
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user uuid := auth.uid();
  v_room public.duel_rooms;
  v_auth public.duel_authority;
  v_now timestamptz := clock_timestamp();
  v_side text;
  v_seq bigint;
  v_input_at timestamptz;
  v_last_shot timestamptz;
  v_dt double precision;
  v_player_dt double precision;
  v_move_x double precision;
  v_move_y double precision;
  v_norm double precision;
  v_aim double precision;
  v_host jsonb;
  v_guest jsonb;
  v_bullets jsonb;
  v_new_bullets jsonb := '[]'::jsonb;
  v_bullet jsonb;
  v_owner text;
  v_x double precision;
  v_y double precision;
  v_vx double precision;
  v_vy double precision;
  v_life double precision;
  v_target_x double precision;
  v_target_y double precision;
  v_host_hp integer;
  v_guest_hp integer;
  v_winner uuid;
  v_status text := 'playing';
begin
  if v_user is null then raise exception 'Authentication required'; end if;
  if p_room_id is null or p_seq is null or p_seq <= 0 then raise exception 'Invalid duel input sequence'; end if;
  if p_move_x is null or p_move_y is null or p_move_x not in (-1,0,1) or p_move_y not in (-1,0,1) then raise exception 'Invalid movement input'; end if;
  if p_aim is null or p_aim < -pi() or p_aim > pi() then raise exception 'Invalid aim angle'; end if;

  -- Serialize all inputs for one room. This makes sequence checks, simulation,
  -- collision resolution and reward issuance atomic under concurrent requests.
  select * into v_room
  from public.duel_rooms
  where id = p_room_id
  for update;

  if not found then raise exception 'Duel room not found'; end if;
  if v_user = v_room.host_id then
    v_side := 'host';
  elsif v_user = v_room.guest_id then
    v_side := 'guest';
  else
    raise exception 'Not a participant in this duel';
  end if;

  if v_room.status = 'finished' then
    select * into v_auth from public.duel_authority where room_id = p_room_id;
    if not found then raise exception 'Finished duel state is missing'; end if;
    return jsonb_build_object('state',v_auth.state,'status','finished','winner_id',v_room.winner_id);
  end if;
  if v_room.status <> 'playing' or v_room.guest_id is null then
    raise exception 'Duel is not ready';
  end if;

  insert into public.duel_authority(room_id,state)
  values (
    p_room_id,
    jsonb_build_object(
      'host',jsonb_build_object('x',115,'y',210,'a',0,'hp',100,'score',0),
      'guest',jsonb_build_object('x',605,'y',210,'a',pi(),'hp',100,'score',0),
      'bullets','[]'::jsonb
    )
  )
  on conflict (room_id) do nothing;

  select * into v_auth
  from public.duel_authority
  where room_id = p_room_id
  for update;

  if v_auth.status <> 'playing' then
    return jsonb_build_object('state',v_auth.state,'status',v_auth.status,'winner_id',v_auth.winner_id);
  end if;

  if v_side = 'host' then
    v_seq := v_auth.host_seq;
    v_input_at := v_auth.host_input_at;
    v_last_shot := v_auth.host_last_shot;
  else
    v_seq := v_auth.guest_seq;
    v_input_at := v_auth.guest_input_at;
    v_last_shot := v_auth.guest_last_shot;
  end if;

  if p_seq <= v_seq then raise exception 'Stale or replayed duel input'; end if;
  if v_input_at is not null and v_now - v_input_at < interval '45 milliseconds' then
    raise exception 'Duel input rate limit exceeded';
  end if;

  v_dt := greatest(0,least(0.15,extract(epoch from (v_now-v_auth.last_tick_at))));
  v_player_dt := greatest(0,least(0.15,extract(epoch from (v_now-coalesce(v_input_at,v_now-interval '100 milliseconds')))));
  v_move_x := p_move_x;
  v_move_y := p_move_y;
  v_norm := sqrt(v_move_x*v_move_x+v_move_y*v_move_y);
  if v_norm > 0 then
    v_move_x := v_move_x/v_norm;
    v_move_y := v_move_y/v_norm;
  end if;

  v_host := v_auth.state->'host';
  v_guest := v_auth.state->'guest';
  v_bullets := coalesce(v_auth.state->'bullets','[]'::jsonb);

  if v_side = 'host' then
    v_host := jsonb_set(v_host,'{x}',to_jsonb(greatest(24,least(696,(v_host->>'x')::double precision+v_move_x*82*v_player_dt))),true);
    v_host := jsonb_set(v_host,'{y}',to_jsonb(greatest(24,least(396,(v_host->>'y')::double precision+v_move_y*82*v_player_dt))),true);
    v_host := jsonb_set(v_host,'{a}',to_jsonb(p_aim),true);
  else
    v_guest := jsonb_set(v_guest,'{x}',to_jsonb(greatest(24,least(696,(v_guest->>'x')::double precision+v_move_x*82*v_player_dt))),true);
    v_guest := jsonb_set(v_guest,'{y}',to_jsonb(greatest(24,least(396,(v_guest->>'y')::double precision+v_move_y*82*v_player_dt))),true);
    v_guest := jsonb_set(v_guest,'{a}',to_jsonb(p_aim),true);
  end if;

  -- Advance every projectile using server time and resolve all hits here.
  for v_bullet in select value from jsonb_array_elements(v_bullets)
  loop
    v_owner := v_bullet->>'owner';
    v_x := (v_bullet->>'x')::double precision + (v_bullet->>'vx')::double precision*v_dt;
    v_y := (v_bullet->>'y')::double precision + (v_bullet->>'vy')::double precision*v_dt;
    v_vx := (v_bullet->>'vx')::double precision;
    v_vy := (v_bullet->>'vy')::double precision;
    v_life := (v_bullet->>'life')::double precision-v_dt;

    if v_owner = 'host' then
      v_target_x := (v_guest->>'x')::double precision;
      v_target_y := (v_guest->>'y')::double precision;
    elsif v_owner = 'guest' then
      v_target_x := (v_host->>'x')::double precision;
      v_target_y := (v_host->>'y')::double precision;
    else
      continue;
    end if;

    if v_life > 0 and v_x > 0 and v_x < 720 and v_y > 0 and v_y < 420 then
      if sqrt((v_x-v_target_x)*(v_x-v_target_x)+(v_y-v_target_y)*(v_y-v_target_y)) < 22 then
        if v_owner = 'host' then
          v_guest := jsonb_set(v_guest,'{hp}',to_jsonb(greatest(0,(v_guest->>'hp')::integer-20)),true);
          v_host := jsonb_set(v_host,'{score}',to_jsonb((v_host->>'score')::integer+1),true);
        else
          v_host := jsonb_set(v_host,'{hp}',to_jsonb(greatest(0,(v_host->>'hp')::integer-20)),true);
          v_guest := jsonb_set(v_guest,'{score}',to_jsonb((v_guest->>'score')::integer+1),true);
        end if;
      else
        v_new_bullets := v_new_bullets || jsonb_build_array(jsonb_build_object('x',v_x,'y',v_y,'vx',v_vx,'vy',v_vy,'owner',v_owner,'life',v_life));
      end if;
    end if;
  end loop;
  v_bullets := v_new_bullets;

  -- Fire is a request, not a client-created projectile. Server owns cooldown,
  -- spawn position, velocity and lifetime.
  if coalesce(p_fire,false) and (v_last_shot is null or v_now-v_last_shot >= interval '650 milliseconds') then
    if v_side = 'host' then
      v_x := (v_host->>'x')::double precision;
      v_y := (v_host->>'y')::double precision;
    else
      v_x := (v_guest->>'x')::double precision;
      v_y := (v_guest->>'y')::double precision;
    end if;
    v_bullets := v_bullets || jsonb_build_array(jsonb_build_object(
      'x',v_x+cos(p_aim)*28,'y',v_y+sin(p_aim)*28,
      'vx',cos(p_aim)*195,'vy',sin(p_aim)*195,
      'owner',v_side,'life',3.0
    ));
    v_last_shot := v_now;
  end if;

  v_host_hp := (v_host->>'hp')::integer;
  v_guest_hp := (v_guest->>'hp')::integer;
  if v_host_hp <= 0 and v_guest_hp > 0 then
    v_winner := v_room.guest_id;
  elsif v_guest_hp <= 0 and v_host_hp > 0 then
    v_winner := v_room.host_id;
  elsif v_host_hp <= 0 and v_guest_hp <= 0 then
    v_winner := null;
  end if;

  if v_host_hp <= 0 or v_guest_hp <= 0 then
    v_status := 'finished';
    update public.duel_rooms
      set status='finished', winner_id=v_winner
    where id=p_room_id;

    -- Unique (room,player) rows make XP awards idempotent even if the final
    -- state is submitted/retried more than once.
    with inserted_rewards as (
      insert into public.duel_rewards(room_id,user_id,xp_awarded)
      values
        (p_room_id,v_room.host_id,case when v_winner=v_room.host_id then 25 else 10 end),
        (p_room_id,v_room.guest_id,case when v_winner=v_room.guest_id then 25 else 10 end)
      on conflict (room_id,user_id) do nothing
      returning user_id,xp_awarded
    )
    update public.profiles p
      set xp=coalesce(p.xp,0)+r.xp_awarded
    from inserted_rewards r
    where p.id=r.user_id;
  end if;

  v_auth.state := jsonb_build_object('host',v_host,'guest',v_guest,'bullets',v_bullets);
  v_auth.host_seq := case when v_side='host' then p_seq else v_auth.host_seq end;
  v_auth.guest_seq := case when v_side='guest' then p_seq else v_auth.guest_seq end;
  v_auth.host_input_at := case when v_side='host' then v_now else v_auth.host_input_at end;
  v_auth.guest_input_at := case when v_side='guest' then v_now else v_auth.guest_input_at end;
  v_auth.host_last_shot := case when v_side='host' then v_last_shot else v_auth.host_last_shot end;
  v_auth.guest_last_shot := case when v_side='guest' then v_last_shot else v_auth.guest_last_shot end;
  v_auth.last_tick_at := v_now;
  v_auth.status := v_status;
  v_auth.winner_id := v_winner;
  v_auth.updated_at := v_now;

  update public.duel_authority
  set state=v_auth.state,
      host_seq=v_auth.host_seq,
      guest_seq=v_auth.guest_seq,
      host_input_at=v_auth.host_input_at,
      guest_input_at=v_auth.guest_input_at,
      host_last_shot=v_auth.host_last_shot,
      guest_last_shot=v_auth.guest_last_shot,
      last_tick_at=v_auth.last_tick_at,
      status=v_auth.status,
      winner_id=v_auth.winner_id,
      updated_at=v_auth.updated_at
  where room_id=p_room_id;

  return jsonb_build_object('state',v_auth.state,'status',v_status,'winner_id',v_winner);
end;
$$;

revoke all on function public.bc_duel_submit_input(uuid,bigint,integer,integer,double precision,boolean) from public, anon, authenticated;
grant execute on function public.bc_duel_submit_input(uuid,bigint,integer,integer,double precision,boolean) to authenticated;

do $$
begin
  if exists (select 1 from pg_publication where pubname='supabase_realtime')
     and not exists (
       select 1 from pg_publication_tables
       where pubname='supabase_realtime' and schemaname='public' and tablename='duel_authority'
     ) then
    alter publication supabase_realtime add table public.duel_authority;
  end if;
end;
$$;
