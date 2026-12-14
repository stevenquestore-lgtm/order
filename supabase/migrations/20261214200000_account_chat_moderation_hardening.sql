-- BLOODCHAOS account, chat and moderation hardening.
-- Uses the existing bc_admin_roles / bc_user_sanctions / bc_admin_audit / bc_notifications model.

create extension if not exists pgcrypto;

-- Clients need schema visibility for PostgREST, never CREATE rights.
-- Prevent object-shadowing attacks against SECURITY DEFINER functions.
revoke create on schema public from public, anon, authenticated;
grant usage on schema public to anon, authenticated;
do $$
begin
  if exists(select 1 from pg_namespace where nspname='extensions') then
    execute 'revoke create on schema extensions from public, anon, authenticated';
  end if;
end
$$;


create table if not exists public.bc_admin_roles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null check (role in ('owner','admin','moderator')),
  created_at timestamptz not null default now()
);
create table if not exists public.bc_user_sanctions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('chat_mute','account_lock')),
  reason text not null check (char_length(reason) between 1 and 300),
  expires_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz not null default now(),
  created_by uuid references auth.users(id) on delete set null
);
create index if not exists bc_user_sanctions_active_idx
  on public.bc_user_sanctions(user_id,kind,expires_at) where revoked_at is null;
create table if not exists public.bc_admin_audit (
  id bigint generated always as identity primary key,
  actor_id uuid references auth.users(id) on delete set null,
  action text not null,
  target_id uuid,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create table if not exists public.bc_notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 90),
  body text not null default '' check (char_length(body) <= 700),
  kind text not null default 'admin' check (kind in ('info','update','reward','admin','warning')),
  read_at timestamptz,
  created_at timestamptz not null default now(),
  created_by uuid references auth.users(id) on delete set null
);
create index if not exists bc_notifications_user_created_idx on public.bc_notifications(user_id,created_at desc);
create index if not exists bc_user_reports_reporter_created_idx on public.user_reports(reporter_id,created_at desc);

create table if not exists public.user_backups (
  user_id uuid primary key references auth.users(id) on delete cascade,
  payload jsonb not null default '{}'::jsonb check (jsonb_typeof(payload)='object'),
  updated_at timestamptz not null default now()
);
alter table public.user_backups enable row level security;
revoke all on public.user_backups from public,anon,authenticated;
drop policy if exists "users create own backup" on public.user_backups;
drop policy if exists "users read own backup" on public.user_backups;
drop policy if exists "users update own backup" on public.user_backups;
drop policy if exists "bc users read own backup" on public.user_backups;
create policy "bc users read own backup" on public.user_backups
  for select to authenticated using (user_id=(select auth.uid()));
grant select on public.user_backups to authenticated;
create table if not exists public.bc_chat_rate_limits (
  user_id uuid primary key references auth.users(id) on delete cascade,
  window_started_at timestamptz not null,
  last_sent_at timestamptz not null,
  message_count integer not null default 0 check (message_count between 0 and 20)
);

alter table public.bc_admin_roles enable row level security;
alter table public.bc_user_sanctions enable row level security;
alter table public.bc_admin_audit enable row level security;
alter table public.bc_notifications enable row level security;
alter table public.bc_chat_rate_limits enable row level security;

revoke all on public.bc_admin_roles,public.bc_user_sanctions,public.bc_admin_audit,public.bc_chat_rate_limits from public,anon,authenticated;
revoke all on public.bc_notifications from public,anon,authenticated;
grant select,update(read_at) on public.bc_notifications to authenticated;
drop policy if exists "users read own blood notifications" on public.bc_notifications;
drop policy if exists "users mark own blood notifications read" on public.bc_notifications;
drop policy if exists "users read own notifications" on public.bc_notifications;
drop policy if exists "users mark own notifications read" on public.bc_notifications;
create policy "users read own blood notifications" on public.bc_notifications
  for select to authenticated using (user_id=(select auth.uid()));
create policy "users mark own blood notifications read" on public.bc_notifications
  for update to authenticated using (user_id=(select auth.uid()))
  with check (user_id=(select auth.uid()));

create or replace function public.bc_create_profile()
returns trigger
language plpgsql security definer
set search_path = ''
as $function$
declare raw_name text; clean_name text; candidate text;
begin
  raw_name:=coalesce(new.raw_user_meta_data->>'username',split_part(new.email,'@',1),'Commander');
  clean_name:=left(regexp_replace(raw_name,'[^A-Za-zА-Яа-яЁё0-9_]','','g'),14);
  if char_length(clean_name)<3 then clean_name:='Tank'; end if;
  candidate:=clean_name;
  while exists(select 1 from public.profiles p where lower(p.username)=lower(candidate)) loop
    candidate:=left(clean_name,14)||'_'||substr(replace(pg_catalog.gen_random_uuid()::text,'-',''),1,4);
  end loop;
  insert into public.profiles(id,username) values(new.id,candidate) on conflict(id) do nothing;
  return new;
end;
$function$;
revoke all on function public.bc_create_profile() from public,anon,authenticated;
revoke all on function public.bc_add_xp(integer) from public,anon,authenticated;
grant execute on function public.bc_add_xp(integer) to service_role;

create or replace function public.bc_user_is_restricted(p_kind text)
returns boolean
language sql stable security definer
set search_path = ''
as $function$
  select exists (
    select 1 from public.bc_user_sanctions s
    where s.user_id=(select auth.uid())
      and s.kind=p_kind
      and s.revoked_at is null
      and (s.expires_at is null or s.expires_at>now())
  );
$function$;
revoke all on function public.bc_user_is_restricted(text) from public,anon;
grant execute on function public.bc_user_is_restricted(text) to authenticated;

create or replace function public.bc_my_active_sanction()
returns table(kind text,reason text,expires_at timestamptz)
language sql stable security definer
set search_path = ''
as $function$
  select s.kind,s.reason,s.expires_at
  from public.bc_user_sanctions s
  where s.user_id=(select auth.uid())
    and s.revoked_at is null
    and (s.expires_at is null or s.expires_at>now())
  order by case s.kind when 'account_lock' then 0 else 1 end,s.created_at desc
  limit 5;
$function$;
revoke all on function public.bc_my_active_sanction() from public,anon;
grant execute on function public.bc_my_active_sanction() to authenticated;

-- Award duel XP only to participants whose account is not currently locked.
-- Profile row locks serialize reward decisions with sanction creation/revocation.
create or replace function public.bc_award_duel_rewards(
  p_room_id uuid,
  p_host_id uuid,
  p_guest_id uuid,
  p_winner_id uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_now timestamptz := clock_timestamp();
begin
  if p_room_id is null or p_host_id is null or p_guest_id is null
     or p_host_id = p_guest_id
     or (p_winner_id is not null and p_winner_id not in (p_host_id,p_guest_id)) then
    raise exception 'Invalid duel reward participants';
  end if;
  if not exists (
    select 1 from public.duel_rooms r
    where r.id=p_room_id and r.host_id=p_host_id and r.guest_id=p_guest_id
      and r.status='finished' and r.winner_id is not distinct from p_winner_id
  ) then
    raise exception 'Duel reward participants do not match the room';
  end if;

  perform p.id
  from public.profiles p
  where p.id in (p_host_id,p_guest_id)
  order by p.id
  for update;
  v_now:=clock_timestamp();

  with participants(user_id,xp_awarded) as (
    values
      (p_host_id,case when p_winner_id=p_host_id then 25 else 10 end),
      (p_guest_id,case when p_winner_id=p_guest_id then 25 else 10 end)
  ),
  eligible as (
    select x.user_id,x.xp_awarded
    from participants x
    where not exists (
      select 1
      from public.bc_user_sanctions s
      where s.user_id=x.user_id
        and s.kind='account_lock'
        and s.revoked_at is null
        and (s.expires_at is null or s.expires_at>v_now)
    )
  ),
  inserted_rewards as (
    insert into public.duel_rewards(room_id,user_id,xp_awarded)
    select p_room_id,e.user_id,e.xp_awarded
    from eligible e
    on conflict(room_id,user_id) do nothing
    returning user_id,xp_awarded
  )
  update public.profiles p
    set xp=least(2147483647::bigint,coalesce(p.xp,0)::bigint+r.xp_awarded)::integer
  from inserted_rewards r
  where p.id=r.user_id;
end;
$function$;
revoke all on function public.bc_award_duel_rewards(uuid,uuid,uuid,uuid) from public,anon,authenticated;

create or replace function public.bc_current_admin_role()
returns text
language sql stable security definer
set search_path = ''
as $function$
  select r.role from public.bc_admin_roles r
  where r.user_id=(select auth.uid())
    and not public.bc_user_is_restricted('account_lock')
  limit 1;
$function$;
revoke all on function public.bc_current_admin_role() from public,anon;
grant execute on function public.bc_current_admin_role() to authenticated;

create or replace function public.bc_admin_require_owner()
returns void
language plpgsql volatile security definer
set search_path = ''
as $function$
declare v_uid uuid := (select auth.uid());
begin
  if v_uid is null then raise exception 'Нужно войти в аккаунт.' using errcode='42501'; end if;
  perform 1 from public.profiles p where p.id=v_uid for update;
  if not found then raise exception 'Профиль пользователя не найден.'; end if;
  if public.bc_user_is_restricted('account_lock') then raise exception 'Аккаунт ограничен.' using errcode='42501'; end if;
  if coalesce(public.bc_current_admin_role(),'') not in ('owner','admin') then
    raise exception 'Недостаточно прав: требуется owner/admin.' using errcode='42501';
  end if;
end;
$function$;
revoke all on function public.bc_admin_require_owner() from public,anon,authenticated;

create or replace function public.bc_consume_chat_rate_limit(p_user_id uuid)
returns void
language plpgsql security definer
set search_path = ''
as $function$
declare
  v_now timestamptz:=clock_timestamp();
  v_started timestamptz;
  v_last timestamptz;
  v_count integer;
begin
  if p_user_id is null or p_user_id is distinct from auth.uid() then
    raise exception 'Invalid chat sender' using errcode='42501';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(p_user_id::text,0));
  select r.window_started_at,r.last_sent_at,r.message_count
    into v_started,v_last,v_count
    from public.bc_chat_rate_limits r where r.user_id=p_user_id for update;
  if not found then
    insert into public.bc_chat_rate_limits(user_id,window_started_at,last_sent_at,message_count)
    values(p_user_id,v_now,v_now,1);
    return;
  end if;
  if v_now-v_last<interval '1200 milliseconds' then
    raise exception 'Подожди перед отправкой следующего сообщения.' using errcode='P0001';
  end if;
  if v_now-v_started>=interval '1 minute' then
    update public.bc_chat_rate_limits
      set window_started_at=v_now,last_sent_at=v_now,message_count=1
      where user_id=p_user_id;
    return;
  end if;
  if v_count>=20 then
    raise exception 'Лимит сообщений достигнут. Попробуй через минуту.' using errcode='P0001';
  end if;
  update public.bc_chat_rate_limits
    set last_sent_at=v_now,message_count=message_count+1
    where user_id=p_user_id;
end;
$function$;
revoke all on function public.bc_consume_chat_rate_limit(uuid) from public,anon,authenticated;

create or replace function public.bc_guard_chat_insert()
returns trigger
language plpgsql security definer
set search_path = ''
as $function$
declare v_uid uuid:=(select auth.uid()); v_username text;
begin
  if v_uid is null or new.user_id is distinct from v_uid then
    raise exception 'Invalid chat sender' using errcode='42501';
  end if;
  perform 1 from public.profiles p where p.id=v_uid for update;
  if not found then raise exception 'Player profile not found'; end if;
  if public.bc_user_is_restricted('account_lock') or public.bc_user_is_restricted('chat_mute') then
    raise exception 'Отправка сообщений ограничена для этого аккаунта.' using errcode='42501';
  end if;
  if new.room_id not in ('general','squad','trade','recruit') then raise exception 'Unknown chat room'; end if;
  select p.username into v_username from public.profiles p where p.id=v_uid;
  if v_username is null then raise exception 'Player profile not found'; end if;
  new.username:=v_username;
  new.created_at:=clock_timestamp();
  new.content:=btrim(regexp_replace(coalesce(new.content,''),'[[:cntrl:]]','','g'));
  if char_length(new.content)<1 or char_length(new.content)>1000 then
    raise exception 'Сообщение должно содержать от 1 до 1000 символов.';
  end if;
  perform public.bc_consume_chat_rate_limit(v_uid);
  return new;
end;
$function$;
revoke all on function public.bc_guard_chat_insert() from public,anon,authenticated;
drop trigger if exists bc_chat_guard_before_insert on public.chat_messages;
create trigger bc_chat_guard_before_insert before insert on public.chat_messages
for each row execute function public.bc_guard_chat_insert();

create or replace function public.bc_guard_dm_insert()
returns trigger
language plpgsql security definer
set search_path = ''
as $function$
declare v_uid uuid:=(select auth.uid());
begin
  if v_uid is null or new.sender_id is distinct from v_uid then
    raise exception 'Invalid direct-message sender' using errcode='42501';
  end if;
  if new.recipient_id is null or new.recipient_id=v_uid then raise exception 'Invalid direct-message recipient'; end if;
  -- Lock both participants in a stable order so account sanctions cannot race
  -- the send and opposite-direction DMs cannot deadlock each other.
  perform p.id from public.profiles p where p.id in (v_uid,new.recipient_id) order by p.id for update;
  if not found or not exists(select 1 from public.profiles p where p.id=new.recipient_id) then raise exception 'Получатель не найден.'; end if;
  if exists(select 1 from public.bc_user_sanctions s where s.user_id=new.recipient_id and s.kind='account_lock' and s.revoked_at is null and (s.expires_at is null or s.expires_at>clock_timestamp())) then
    raise exception 'Получатель временно недоступен.' using errcode='42501';
  end if;
  if public.bc_user_is_restricted('account_lock') or public.bc_user_is_restricted('chat_mute') then
    raise exception 'Отправка сообщений ограничена для этого аккаунта.' using errcode='42501';
  end if;
  if new.sender_id=new.recipient_id then raise exception 'Нельзя написать самому себе.'; end if;
  if exists(select 1 from public.user_blocks b where
      (b.blocker_id=new.sender_id and b.blocked_id=new.recipient_id)
      or (b.blocker_id=new.recipient_id and b.blocked_id=new.sender_id)) then
    raise exception 'Переписка между этими аккаунтами заблокирована.' using errcode='42501';
  end if;
  new.created_at:=clock_timestamp();
  new.content:=btrim(regexp_replace(coalesce(new.content,''),'[[:cntrl:]]','','g'));
  if char_length(new.content)<1 or char_length(new.content)>1000 then
    raise exception 'Сообщение должно содержать от 1 до 1000 символов.';
  end if;
  perform public.bc_consume_chat_rate_limit(v_uid);
  return new;
end;
$function$;
revoke all on function public.bc_guard_dm_insert() from public,anon,authenticated;
drop trigger if exists bc_dm_guard_before_insert on public.direct_messages;
create trigger bc_dm_guard_before_insert before insert on public.direct_messages
for each row execute function public.bc_guard_dm_insert();

create or replace function public.bc_guard_report_insert()
returns trigger
language plpgsql security definer
set search_path = ''
as $function$
declare v_uid uuid:=(select auth.uid()); v_count integer;
begin
  if v_uid is null or new.reporter_id is distinct from v_uid then
    raise exception 'Invalid report author' using errcode='42501';
  end if;
  perform 1 from public.profiles p where p.id=v_uid for update;
  if not found then raise exception 'Player profile not found'; end if;
  if public.bc_user_is_restricted('account_lock') then
    raise exception 'Аккаунт ограничен.' using errcode='42501';
  end if;
  if new.reported_id=v_uid then raise exception 'Нельзя отправить жалобу на себя.'; end if;
  new.created_at:=clock_timestamp();
  new.status:='new';
  new.reason:=btrim(regexp_replace(coalesce(new.reason,''),'[[:cntrl:]]','','g'));
  if char_length(new.reason)<1 or char_length(new.reason)>500 then
    raise exception 'Причина жалобы должна содержать от 1 до 500 символов.';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(v_uid::text,1));
  select count(*) into v_count from public.user_reports r
    where r.reporter_id=v_uid and r.created_at>clock_timestamp()-interval '1 hour';
  if v_count>=5 then raise exception 'Слишком много жалоб. Попробуй позже.' using errcode='P0001'; end if;
  return new;
end;
$function$;
revoke all on function public.bc_guard_report_insert() from public,anon,authenticated;
drop trigger if exists bc_report_guard_before_insert on public.user_reports;
create trigger bc_report_guard_before_insert before insert on public.user_reports
for each row execute function public.bc_guard_report_insert();

create or replace function public.bc_guard_user_backup_write()
returns trigger
language plpgsql security definer
set search_path = ''
as $function$
declare
  v_key text;
begin
  if auth.uid() is null or new.user_id is distinct from auth.uid() then
    raise exception 'Invalid backup owner' using errcode='42501';
  end if;
  -- Match the merge RPC lock order so sanctions cannot race legacy backup writes.
  perform 1 from public.profiles p where p.id=auth.uid() for update;
  if not found then raise exception 'Профиль командира не найден.'; end if;
  if public.bc_user_is_restricted('account_lock') then
    raise exception 'Аккаунт ограничен.' using errcode='42501';
  end if;
  if new.payload is null or jsonb_typeof(new.payload)<>'object' then
    raise exception 'Backup payload is invalid or too large.';
  end if;
  -- Apply the same secret/server-state filter to legacy clients that still
  -- write their own user_backups row directly instead of using the merge RPC.
  for v_key in select k from jsonb_object_keys(new.payload) as keys(k) loop
    if v_key='bc_supabase_config'
       or v_key in ('bc_casino_v1','bc_casino_pending','bc_tank_pet_v1','bc_tank_pet_local_v1',
         'bc_pet_brain_v1','bc_pet_pending_v1','bc_steel_garage_v1','bc_steel_pending_run_v1',
         'bc_last_blood_2026','bc_arcade','bc_daily','bc_challenges_v1','bc_backup_base_v1')
       or v_key like 'bc_backup_pending_local_v1:%'
       or v_key ~* '^sb-' then
      new.payload:=new.payload-v_key;
    end if;
  end loop;
  if pg_column_size(new.payload)>1000000 then
    raise exception 'Backup payload is invalid or too large.';
  end if;
  new.updated_at:=clock_timestamp();
  return new;
end;
$function$;
revoke all on function public.bc_guard_user_backup_write() from public,anon,authenticated;
drop trigger if exists bc_backup_guard_before_write on public.user_backups;
create trigger bc_backup_guard_before_write before insert or update on public.user_backups
for each row execute function public.bc_guard_user_backup_write();

drop policy if exists "bc users create own backup" on public.user_backups;
drop policy if exists "bc users read own backup" on public.user_backups;
drop policy if exists "bc users update own backup" on public.user_backups;
drop policy if exists "bc backup access blocked for locked accounts" on public.user_backups;
create policy "bc users create own backup" on public.user_backups
  for insert to authenticated with check (auth.uid()=user_id);
create policy "bc users read own backup" on public.user_backups
  for select to authenticated using (auth.uid()=user_id);
create policy "bc users update own backup" on public.user_backups
  for update to authenticated using (auth.uid()=user_id) with check (auth.uid()=user_id);
create policy "bc backup access blocked for locked accounts" on public.user_backups
  as restrictive for all to authenticated
  using (not public.bc_user_is_restricted('account_lock'))
  with check (not public.bc_user_is_restricted('account_lock'));

-- Remove permissive policy overlaps: PostgreSQL ORs permissive policies, so a single
-- broad legacy policy would otherwise bypass the sanction policy.
drop policy if exists "authenticated can read chat" on public.chat_messages;
drop policy if exists "authenticated read general chat" on public.chat_messages;
drop policy if exists "bc chat read allowed" on public.chat_messages;
create policy "bc chat read allowed" on public.chat_messages
  for select to authenticated
  using (room_id in ('general','squad','trade','recruit') and not public.bc_user_is_restricted('account_lock'));
drop policy if exists "bc chat reads blocked for locked accounts" on public.chat_messages;
create policy "bc chat reads blocked for locked accounts" on public.chat_messages
  as restrictive for select to authenticated
  using (not public.bc_user_is_restricted('account_lock'));

drop policy if exists "authenticated send general chat" on public.chat_messages;
drop policy if exists "players can send chat as themselves" on public.chat_messages;
drop policy if exists "bc sanctions restrict chat inserts" on public.chat_messages;
drop policy if exists "bc chat send allowed" on public.chat_messages;
create policy "bc chat send allowed" on public.chat_messages
  for insert to authenticated
  with check (
    auth.uid()=user_id
    and room_id in ('general','squad','trade','recruit')
    and char_length(content) between 1 and 1000
    and username=(select p.username from public.profiles p where p.id=auth.uid())
    and not public.bc_user_is_restricted('account_lock')
    and not public.bc_user_is_restricted('chat_mute')
  );
drop policy if exists "bc chat sanctions are restrictive" on public.chat_messages;
create policy "bc chat sanctions are restrictive" on public.chat_messages
  as restrictive for insert to authenticated
  with check (not public.bc_user_is_restricted('account_lock') and not public.bc_user_is_restricted('chat_mute'));

drop policy if exists "participants can read direct messages" on public.direct_messages;
drop policy if exists "participants read direct messages" on public.direct_messages;
drop policy if exists "bc participants read direct messages" on public.direct_messages;
create policy "bc participants read direct messages" on public.direct_messages
  for select to authenticated
  using (
    not public.bc_user_is_restricted('account_lock')
    and (auth.uid()=sender_id or auth.uid()=recipient_id)
    and not exists(select 1 from public.user_blocks b where
      (b.blocker_id=auth.uid() and b.blocked_id=case when auth.uid()=sender_id then recipient_id else sender_id end)
      or (b.blocker_id=case when auth.uid()=sender_id then recipient_id else sender_id end and b.blocked_id=auth.uid()))
  );
drop policy if exists "bc direct message reads blocked for locked accounts" on public.direct_messages;
create policy "bc direct message reads blocked for locked accounts" on public.direct_messages
  as restrictive for select to authenticated
  using (not public.bc_user_is_restricted('account_lock'));

drop policy if exists "send direct messages" on public.direct_messages;
drop policy if exists "senders can create direct messages" on public.direct_messages;
drop policy if exists "bc sanctions restrict direct message inserts" on public.direct_messages;
drop policy if exists "bc send direct messages" on public.direct_messages;
create policy "bc send direct messages" on public.direct_messages
  for insert to authenticated
  with check (
    auth.uid()=sender_id and sender_id<>recipient_id
    and char_length(content) between 1 and 1000
    and not public.bc_user_is_restricted('account_lock')
    and not public.bc_user_is_restricted('chat_mute')
    and not exists(select 1 from public.user_blocks b where
      (b.blocker_id=sender_id and b.blocked_id=recipient_id)
      or (b.blocker_id=recipient_id and b.blocked_id=sender_id))
  );
drop policy if exists "bc direct message sanctions are restrictive" on public.direct_messages;
create policy "bc direct message sanctions are restrictive" on public.direct_messages
  as restrictive for insert to authenticated
  with check (not public.bc_user_is_restricted('account_lock') and not public.bc_user_is_restricted('chat_mute'));

drop policy if exists "players can update own profile" on public.profiles;
drop policy if exists "users update own profile" on public.profiles;
drop policy if exists "bc users update own username" on public.profiles;
create policy "bc users update own username" on public.profiles
  for update to authenticated using (auth.uid()=id and not public.bc_user_is_restricted('account_lock'))
  with check (auth.uid()=id and not public.bc_user_is_restricted('account_lock'));
drop policy if exists "profiles readable by authenticated" on public.profiles;
drop policy if exists "profiles visible to authenticated players" on public.profiles;
drop policy if exists "bc profiles visible to active accounts" on public.profiles;
create policy "bc profiles visible to active accounts" on public.profiles
  for select to authenticated using (not public.bc_user_is_restricted('account_lock'));
drop policy if exists "bc profile reads blocked for locked accounts" on public.profiles;
create policy "bc profile reads blocked for locked accounts" on public.profiles
  as restrictive for select to authenticated using (not public.bc_user_is_restricted('account_lock'));

drop policy if exists "users read own reports" on public.user_reports;
drop policy if exists "bc users read own reports" on public.user_reports;
create policy "bc users read own reports" on public.user_reports
  for select to authenticated using (auth.uid()=reporter_id and not public.bc_user_is_restricted('account_lock'));
drop policy if exists "bc report reads blocked for locked accounts" on public.user_reports;
create policy "bc report reads blocked for locked accounts" on public.user_reports
  as restrictive for select to authenticated using (not public.bc_user_is_restricted('account_lock'));
drop policy if exists "users submit reports" on public.user_reports;
drop policy if exists "players can submit reports" on public.user_reports;
drop policy if exists "bc users submit reports" on public.user_reports;
create policy "bc users submit reports" on public.user_reports
  for insert to authenticated
  with check (auth.uid()=reporter_id and reporter_id<>reported_id and not public.bc_user_is_restricted('account_lock'));
drop policy if exists "bc report inserts blocked for locked accounts" on public.user_reports;
create policy "bc report inserts blocked for locked accounts" on public.user_reports
  as restrictive for insert to authenticated
  with check (not public.bc_user_is_restricted('account_lock'));

drop policy if exists "players can see block relationships involving them" on public.user_blocks;
drop policy if exists "players manage own blocks" on public.user_blocks;
drop policy if exists "users read own blocks" on public.user_blocks;
drop policy if exists "users create own blocks" on public.user_blocks;
drop policy if exists "bc users read relevant blocks" on public.user_blocks;
create policy "bc users read relevant blocks" on public.user_blocks
  for select to authenticated using (auth.uid()=blocker_id or auth.uid()=blocked_id);
drop policy if exists "bc users manage own blocks" on public.user_blocks;
create policy "bc users manage own blocks" on public.user_blocks
  for all to authenticated using (auth.uid()=blocker_id)
  with check (auth.uid()=blocker_id and blocker_id<>blocked_id);
drop policy if exists "bc blocks unavailable to locked accounts" on public.user_blocks;
create policy "bc blocks unavailable to locked accounts" on public.user_blocks
  as restrictive for all to authenticated
  using (not public.bc_user_is_restricted('account_lock'))
  with check (not public.bc_user_is_restricted('account_lock'));


-- Admin RPCs retained on the same table/return contracts used by the current client.
create or replace function public.bc_admin_list_players()
returns table(user_id uuid,username text,xp bigint,created_at timestamptz,role text)
language plpgsql security definer set search_path=''
as $function$
begin
  if public.bc_user_is_restricted('account_lock') or coalesce(public.bc_current_admin_role(),'') not in ('owner','admin','moderator') then raise exception 'Недостаточно прав.' using errcode='42501'; end if;
  return query select p.id,p.username,p.xp::bigint,p.created_at,coalesce(r.role,'player')
    from public.profiles p left join public.bc_admin_roles r on r.user_id=p.id
    order by p.created_at desc limit 300;
end;
$function$;

create or replace function public.bc_admin_list_reports()
returns table(id bigint,reporter_username text,reported_username text,reason text,created_at timestamptz,status text)
language plpgsql stable security definer set search_path=''
as $function$
begin
  if public.bc_user_is_restricted('account_lock') or coalesce(public.bc_current_admin_role(),'') not in ('owner','admin','moderator') then raise exception 'Недостаточно прав.' using errcode='42501'; end if;
  return query select r.id,coalesce(a.username,'Удалённый игрок'),coalesce(b.username,'Удалённый игрок'),r.reason,r.created_at,r.status
    from public.user_reports r left join public.profiles a on a.id=r.reporter_id
    left join public.profiles b on b.id=r.reported_id
    order by case r.status when 'new' then 0 when 'reviewed' then 1 else 2 end,r.created_at desc limit 300;
end;
$function$;

create or replace function public.bc_admin_list_chat()
returns table(id bigint,room_id text,username text,content text,created_at timestamptz)
language plpgsql volatile security definer set search_path=''
as $function$
begin
  perform public.bc_admin_require_owner();
  return query select m.id,m.room_id,m.username,m.content,m.created_at
    from public.chat_messages m order by m.created_at desc limit 100;
end;
$function$;

create or replace function public.bc_admin_list_direct_messages()
returns table(id bigint,sender_username text,recipient_username text,content text,created_at timestamptz)
language plpgsql volatile security definer set search_path=''
as $function$
begin
  perform public.bc_admin_require_owner();
  return query select d.id,coalesce(s.username,'Удалённый игрок'),coalesce(r.username,'Удалённый игрок'),d.content,d.created_at
    from public.direct_messages d left join public.profiles s on s.id=d.sender_id
    left join public.profiles r on r.id=d.recipient_id
    order by d.created_at desc limit 100;
end;
$function$;

create or replace function public.bc_admin_list_sanctions()
returns table(id uuid,user_id uuid,username text,kind text,reason text,expires_at timestamptz,created_at timestamptz,revoked_at timestamptz)
language plpgsql volatile security definer set search_path=''
as $function$
begin
  perform public.bc_admin_require_owner();
  return query select s.id,s.user_id,coalesce(p.username,'Удалённый игрок'),s.kind,s.reason,s.expires_at,s.created_at,s.revoked_at
    from public.bc_user_sanctions s left join public.profiles p on p.id=s.user_id
    order by s.created_at desc limit 100;
end;
$function$;

create or replace function public.bc_admin_list_audit()
returns table(id bigint,actor_username text,action text,target_id uuid,details jsonb,created_at timestamptz)
language plpgsql volatile security definer set search_path=''
as $function$
begin
  perform public.bc_admin_require_owner();
  return query select a.id,coalesce(p.username,'Администратор'),a.action,a.target_id,a.details,a.created_at
    from public.bc_admin_audit a left join public.profiles p on p.id=a.actor_id
    order by a.created_at desc limit 100;
end;
$function$;

create or replace function public.bc_admin_adjust_xp(p_user_id uuid,p_amount bigint,p_mode text)
returns bigint
language plpgsql security definer set search_path=''
as $function$
declare result_xp bigint; previous_xp bigint;
begin
  perform public.bc_admin_require_owner();
  if p_user_id is null or p_amount is null or p_amount<0 or p_amount>2147483647 then raise exception 'Количество XP должно быть от 0 до 2147483647.'; end if;
  if p_mode is null or p_mode not in ('add','subtract','set') then raise exception 'Неизвестный режим.'; end if;
  select xp::bigint into previous_xp from public.profiles where id=p_user_id for update;
  if not found then raise exception 'Игрок не найден.'; end if;
  if p_mode='add' and previous_xp>2147483647-p_amount then raise exception 'Превышен максимальный запас XP.'; end if;
  update public.profiles set xp=case when p_mode='add' then xp+p_amount when p_mode='subtract' then greatest(0,xp-p_amount) else p_amount end
    where id=p_user_id returning xp::bigint into result_xp;
  insert into public.bc_admin_audit(actor_id,action,target_id,details)
    values(auth.uid(),'xp_adjusted',p_user_id,jsonb_build_object('mode',p_mode,'amount',p_amount,'before',previous_xp,'after',result_xp));
  return result_xp;
end;
$function$;

create or replace function public.bc_admin_set_role(p_user_id uuid,p_role text)
returns boolean
language plpgsql security definer set search_path=''
as $function$
declare old_role text;
begin
  if public.bc_user_is_restricted('account_lock') or coalesce(public.bc_current_admin_role(),'')<>'owner' then raise exception 'Недостаточно прав: только владелец может менять роли.' using errcode='42501'; end if;
  if p_user_id is null or p_user_id=auth.uid() then raise exception 'Нельзя менять собственную роль.'; end if;
  if p_role is null or p_role not in ('player','admin','moderator') then raise exception 'Допустимы роли player, admin или moderator.'; end if;
  -- Serialize role changes with sanctions and other admin actions on this player.
  perform 1 from public.profiles p where p.id=p_user_id for update;
  if not found then raise exception 'Игрок не найден.'; end if;
  select r.role into old_role from public.bc_admin_roles r where r.user_id=p_user_id;
  if old_role='owner' then raise exception 'Роль владельца нельзя изменить из приложения.'; end if;
  if p_role='player' then delete from public.bc_admin_roles where user_id=p_user_id;
  else insert into public.bc_admin_roles(user_id,role) values(p_user_id,p_role)
    on conflict(user_id) do update set role=excluded.role; end if;
  insert into public.bc_admin_audit(actor_id,action,target_id,details)
    values(auth.uid(),'role_changed',p_user_id,jsonb_build_object('from',coalesce(old_role,'player'),'to',p_role));
  return true;
end;
$function$;

create or replace function public.bc_admin_delete_chat_message(p_message_id bigint)
returns boolean
language plpgsql security definer set search_path=''
as $function$
begin
  perform public.bc_admin_require_owner();
  delete from public.chat_messages where id=p_message_id;
  if found then
    insert into public.bc_admin_audit(actor_id,action,details)
      values(auth.uid(),'chat_message_deleted',jsonb_build_object('message_id',p_message_id));
    return true;
  end if;
  return false;
end;
$function$;

create or replace function public.bc_admin_delete_direct_message(p_message_id bigint)
returns boolean
language plpgsql security definer set search_path=''
as $function$
begin
  perform public.bc_admin_require_owner();
  delete from public.direct_messages where id=p_message_id;
  if found then
    insert into public.bc_admin_audit(actor_id,action,details)
      values(auth.uid(),'direct_message_deleted',jsonb_build_object('message_id',p_message_id));
    return true;
  end if;
  return false;
end;
$function$;

create or replace function public.bc_admin_resolve_report(p_report_id bigint)
returns boolean
language plpgsql security definer set search_path=''
as $function$
declare changed boolean;
begin
  if public.bc_user_is_restricted('account_lock')
     or coalesce(public.bc_current_admin_role(),'') not in ('owner','admin','moderator') then
    raise exception 'Недостаточно прав.' using errcode='42501';
  end if;
  update public.user_reports set status='closed' where id=p_report_id and status<>'closed';
  changed:=found;
  if changed then
    insert into public.bc_admin_audit(actor_id,action,details)
      values(auth.uid(),'report_closed',jsonb_build_object('report_id',p_report_id));
  end if;
  return changed;
end;
$function$;

create or replace function public.bc_admin_set_sanction(p_user_id uuid,p_kind text,p_reason text,p_hours integer default 24)
returns uuid
language plpgsql security definer set search_path=''
as $function$
declare new_id uuid; expiry timestamptz; v_role text;
begin
  perform public.bc_admin_require_owner();
  if p_user_id is null or p_user_id=auth.uid() then raise exception 'Выбери другого игрока.'; end if;
  perform 1 from public.profiles p where p.id=p_user_id for update;
  if not found then raise exception 'Игрок не найден.'; end if;
  if p_kind is null or p_kind not in ('chat_mute','account_lock') then raise exception 'Неизвестный тип ограничения.'; end if;
  if p_reason is null or char_length(btrim(p_reason)) not between 1 and 300 then raise exception 'Укажи причину (1–300 символов).'; end if;
  if p_hours is null or p_hours<0 or p_hours>8760 then raise exception 'Срок должен быть от 0 до 8760 часов.'; end if;
  v_role:=public.bc_current_admin_role();
  if exists(select 1 from public.bc_admin_roles r where r.user_id=p_user_id and r.role in ('owner','admin')) and v_role<>'owner' then
    raise exception 'Только владелец может ограничить администратора.' using errcode='42501';
  end if;
  expiry:=case when p_hours=0 then null else clock_timestamp()+make_interval(hours=>p_hours) end;
  insert into public.bc_user_sanctions(user_id,kind,reason,expires_at,created_by,created_at)
    values(p_user_id,p_kind,btrim(p_reason),expiry,auth.uid(),clock_timestamp()) returning id into new_id;
  insert into public.bc_notifications(user_id,title,body,kind,created_by)
    values(p_user_id,case p_kind when 'account_lock' then 'ДОСТУП ОГРАНИЧЕН' else 'ОГРАНИЧЕНИЕ ЧАТА' end,
      btrim(p_reason)||case when expiry is null then ' · срок не ограничен' else ' · до '||to_char(expiry at time zone 'UTC','DD.MM.YYYY HH24:MI')||' UTC' end,
      'warning',auth.uid());
  insert into public.bc_admin_audit(actor_id,action,target_id,details)
    values(auth.uid(),'sanction_created',p_user_id,jsonb_build_object('sanction_id',new_id,'kind',p_kind,'reason',btrim(p_reason),'hours',p_hours));
  return new_id;
end;
$function$;

create or replace function public.bc_admin_revoke_sanction(p_sanction_id uuid)
returns boolean
language plpgsql security definer set search_path=''
as $function$
declare
  target uuid;
  sanction_creator uuid;
  target_role text;
  creator_role text;
  v_role text;
begin
  perform public.bc_admin_require_owner();
  v_role:=public.bc_current_admin_role();
  select s.user_id,s.created_by into target,sanction_creator
  from public.bc_user_sanctions s
  where s.id=p_sanction_id and s.revoked_at is null
  for update;
  if target is null then return false; end if;
  perform 1 from public.profiles p where p.id=target for update;
  select r.role into target_role from public.bc_admin_roles r where r.user_id=target;
  select r.role into creator_role from public.bc_admin_roles r where r.user_id=sanction_creator;
  if v_role<>'owner' and (target_role in ('owner','admin') or creator_role='owner') then
    raise exception 'Только владелец может снимать это ограничение.' using errcode='42501';
  end if;
  update public.bc_user_sanctions set revoked_at=clock_timestamp()
    where id=p_sanction_id and revoked_at is null;
  insert into public.bc_admin_audit(actor_id,action,target_id,details)
    values(auth.uid(),'sanction_revoked',target,jsonb_build_object('sanction_id',p_sanction_id));
  insert into public.bc_notifications(user_id,title,body,kind,created_by)
    values(target,'ОГРАНИЧЕНИЕ СНЯТО','Администрация BLOODCHAOS сняла ограничение с аккаунта.','info',auth.uid());
  return true;
end;
$function$;

create or replace function public.bc_admin_send_notification(p_user_id uuid,p_title text,p_body text,p_kind text default 'admin')
returns integer
language plpgsql security definer set search_path=''
as $function$
declare n integer;
begin
  perform public.bc_admin_require_owner();
  if p_title is null or char_length(btrim(p_title)) not between 1 and 90 then raise exception 'Заголовок должен содержать от 1 до 90 символов.'; end if;
  if coalesce(char_length(p_body),0)>700 then raise exception 'Текст слишком длинный.'; end if;
  if coalesce(p_kind,'') not in ('info','update','reward','admin','warning') then raise exception 'Неизвестный тип уведомления.'; end if;
  if p_user_id is not null and not exists(select 1 from public.profiles p where p.id=p_user_id) then raise exception 'Игрок не найден.'; end if;
  if p_user_id is null then
    insert into public.bc_notifications(user_id,title,body,kind,created_by)
      select p.id,btrim(p_title),coalesce(p_body,''),p_kind,auth.uid() from public.profiles p;
    get diagnostics n=row_count;
  else
    insert into public.bc_notifications(user_id,title,body,kind,created_by)
      values(p_user_id,btrim(p_title),coalesce(p_body,''),p_kind,auth.uid());
    n:=1;
  end if;
  insert into public.bc_admin_audit(actor_id,action,target_id,details)
    values(auth.uid(),'notification_sent',p_user_id,jsonb_build_object('title',btrim(p_title),'kind',p_kind,'recipients',n));
  return n;
end;
$function$;

create or replace function public.bc_admin_clear_chat()
returns bigint
language plpgsql security definer set search_path=''
as $function$
declare n bigint;
begin
  perform public.bc_admin_require_owner();
  delete from public.chat_messages;
  get diagnostics n=row_count;
  insert into public.bc_admin_audit(actor_id,action,details) values(auth.uid(),'chat_cleared',jsonb_build_object('deleted_count',n));
  return n;
end;
$function$;

create or replace function public.bc_admin_clear_direct_messages()
returns bigint
language plpgsql security definer set search_path=''
as $function$
declare n bigint;
begin
  perform public.bc_admin_require_owner();
  delete from public.direct_messages;
  get diagnostics n=row_count;
  insert into public.bc_admin_audit(actor_id,action,details) values(auth.uid(),'direct_messages_cleared',jsonb_build_object('deleted_count',n));
  return n;
end;
$function$;

-- Remove broad default table/sequence grants (including TRUNCATE, TRIGGER and REFERENCES)
-- and restore only the operations the client actually needs.
revoke all privileges on all tables in schema public from anon,authenticated;
revoke update(username) on public.profiles from anon,authenticated;
revoke update(id,user_id,title,body,kind,read_at,created_at,created_by) on public.bc_notifications from anon,authenticated;
revoke all privileges on all sequences in schema public from anon,authenticated;
alter default privileges in schema public revoke all on tables from anon,authenticated;
alter default privileges in schema public revoke all on sequences from anon,authenticated;
alter default privileges in schema public revoke execute on functions from public,anon,authenticated;

revoke all on public.profiles from public,anon,authenticated;
revoke all on public.chat_messages,public.direct_messages,public.user_blocks,public.user_reports from public,anon,authenticated;
grant select on public.profiles to authenticated;
revoke update(username) on public.profiles from anon,authenticated;
grant update(username) on public.profiles to authenticated;
grant select,insert on public.chat_messages to authenticated;
grant select,insert on public.direct_messages to authenticated;
grant select,insert,delete on public.user_blocks to authenticated;
grant select,insert on public.user_reports to authenticated;
-- Backups are read by the client; writes must use the conflict-safe merge RPC.
grant select on public.user_backups to authenticated;
revoke insert,update,delete on public.user_backups from authenticated;
grant select,update(read_at) on public.bc_notifications to authenticated;
grant usage,select on sequence public.chat_messages_id_seq,public.direct_messages_id_seq,public.user_reports_id_seq to authenticated;

do $function$ begin
  if to_regclass('public.duel_rooms') is not null then
    execute 'grant select on public.duel_rooms to authenticated';
    execute 'drop policy if exists "duel room participants can read" on public.duel_rooms';
    execute 'drop policy if exists "bc duel room participants can read" on public.duel_rooms';
    execute 'drop policy if exists "bc duel room reads blocked for locked accounts" on public.duel_rooms';
    execute 'create policy "bc duel room participants can read" on public.duel_rooms for select to authenticated using ((auth.uid()=host_id or auth.uid()=guest_id) and not public.bc_user_is_restricted(''account_lock''))';
    execute 'create policy "bc duel room reads blocked for locked accounts" on public.duel_rooms as restrictive for select to authenticated using (not public.bc_user_is_restricted(''account_lock''))';
  end if;
  if to_regclass('public.duel_authority') is not null then
    execute 'grant select on public.duel_authority to authenticated';
    execute 'drop policy if exists "bc duel authority reads blocked for locked accounts" on public.duel_authority';
    execute 'create policy "bc duel authority reads blocked for locked accounts" on public.duel_authority as restrictive for select to authenticated using (not public.bc_user_is_restricted(''account_lock''))';
  end if;
end $function$;

revoke all on function public.bc_create_profile() from public,anon,authenticated;
revoke all on function public.bc_admin_list_players() from public,anon;
revoke all on function public.bc_admin_list_reports() from public,anon;
revoke all on function public.bc_admin_list_chat() from public,anon;
revoke all on function public.bc_admin_list_direct_messages() from public,anon;
revoke all on function public.bc_admin_list_sanctions() from public,anon;
revoke all on function public.bc_admin_list_audit() from public,anon;
revoke all on function public.bc_admin_adjust_xp(uuid,bigint,text) from public,anon;
revoke all on function public.bc_admin_set_role(uuid,text) from public,anon;
revoke all on function public.bc_admin_delete_chat_message(bigint) from public,anon;
revoke all on function public.bc_admin_delete_direct_message(bigint) from public,anon;
revoke all on function public.bc_admin_resolve_report(bigint) from public,anon;
revoke all on function public.bc_admin_set_sanction(uuid,text,text,integer) from public,anon;
revoke all on function public.bc_admin_revoke_sanction(uuid) from public,anon;
revoke all on function public.bc_admin_send_notification(uuid,text,text,text) from public,anon;
revoke all on function public.bc_admin_clear_chat() from public,anon;
revoke all on function public.bc_admin_clear_direct_messages() from public,anon;

grant execute on function public.bc_admin_list_players() to authenticated;
grant execute on function public.bc_admin_list_reports() to authenticated;
grant execute on function public.bc_admin_list_chat() to authenticated;
grant execute on function public.bc_admin_list_direct_messages() to authenticated;
grant execute on function public.bc_admin_list_sanctions() to authenticated;
grant execute on function public.bc_admin_list_audit() to authenticated;
grant execute on function public.bc_admin_adjust_xp(uuid,bigint,text) to authenticated;
grant execute on function public.bc_admin_set_role(uuid,text) to authenticated;
grant execute on function public.bc_admin_delete_chat_message(bigint) to authenticated;
grant execute on function public.bc_admin_delete_direct_message(bigint) to authenticated;
grant execute on function public.bc_admin_resolve_report(bigint) to authenticated;
grant execute on function public.bc_admin_set_sanction(uuid,text,text,integer) to authenticated;
grant execute on function public.bc_admin_revoke_sanction(uuid) to authenticated;
grant execute on function public.bc_admin_send_notification(uuid,text,text,text) to authenticated;
grant execute on function public.bc_admin_clear_chat() to authenticated;
grant execute on function public.bc_admin_clear_direct_messages() to authenticated;

-- First-owner bootstrap for a brand-new project (trusted SQL Editor only):
-- INSERT INTO public.bc_admin_roles(user_id,role)
-- SELECT id,'owner' FROM auth.users WHERE lower(email)=lower('YOUR_OWNER_EMAIL')
-- ON CONFLICT(user_id) DO UPDATE SET role='owner';
-- Never expose an owner-bootstrap RPC to the public client.

do $function$ begin
  alter publication supabase_realtime add table public.bc_notifications;
exception when duplicate_object then null;
when undefined_object then null;
end $function$;
