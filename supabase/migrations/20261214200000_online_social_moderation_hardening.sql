-- BLOODCHAOS online, chat, moderation and admin RPC hardening.
create extension if not exists pgcrypto;

create table if not exists public.bc_admin_roles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null check (role in ('owner','admin','moderator')),
  created_at timestamptz not null default now()
);
alter table public.bc_admin_roles enable row level security;
revoke all on public.bc_admin_roles from public, anon, authenticated;

create table if not exists public.bc_sanctions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('account_lock','chat_mute')),
  reason text not null check (char_length(reason) between 1 and 500),
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  expires_at timestamptz,
  revoked_by uuid references auth.users(id),
  revoked_at timestamptz
);
create index if not exists bc_sanctions_user_active_idx on public.bc_sanctions(user_id,kind,expires_at) where revoked_at is null;
alter table public.bc_sanctions enable row level security;
revoke all on public.bc_sanctions from public, anon, authenticated;

create table if not exists public.bc_admin_audit_log (
  id bigint generated always as identity primary key,
  actor_id uuid references auth.users(id) on delete set null,
  action text not null check (char_length(action) between 1 and 100),
  target_id text,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists bc_admin_audit_created_idx on public.bc_admin_audit_log(created_at desc);
alter table public.bc_admin_audit_log enable row level security;
revoke all on public.bc_admin_audit_log from public, anon, authenticated;

create table if not exists public.bc_notifications (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 120),
  body text not null default '' check (char_length(body) <= 1000),
  kind text not null default 'system' check (kind in ('reward','warning','update','system','admin','info')),
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists bc_notifications_user_created_idx on public.bc_notifications(user_id,created_at desc);
do $social$
begin
  alter publication supabase_realtime add table public.bc_notifications;
exception
  when duplicate_object then null;
  when undefined_object then null;
end;
$social$;
alter table public.bc_notifications enable row level security;
revoke all on public.bc_notifications from public, anon, authenticated;

create table if not exists public.bc_social_rate_limits (
  user_id uuid not null references auth.users(id) on delete cascade,
  action text not null,
  window_started_at timestamptz not null,
  request_count integer not null default 0 check (request_count >= 0),
  primary key(user_id,action)
);
alter table public.bc_social_rate_limits enable row level security;
revoke all on public.bc_social_rate_limits from public, anon, authenticated;

create table if not exists public.user_reports (
  id bigint generated always as identity primary key,
  reporter_id uuid not null references public.profiles(id) on delete cascade,
  reported_id uuid not null references public.profiles(id) on delete cascade,
  reason text not null check (char_length(reason) between 1 and 500),
  created_at timestamptz not null default now(),
  status text not null default 'new',
  check (reporter_id <> reported_id)
);

alter table public.user_reports add column if not exists status text not null default 'new';
do $social$
declare c record;
begin
  for c in
    select conname from pg_constraint
    where conrelid='public.user_reports'::regclass
      and contype='c'
      and pg_get_constraintdef(oid) ilike '%status%'
  loop
    execute format('alter table public.user_reports drop constraint %I',c.conname);
  end loop;
end;
$social$;
update public.user_reports
set status=case when status in ('closed','resolved') then 'closed'
                when status='reviewed' then 'reviewed'
                else 'new' end;
alter table public.user_reports alter column status set default 'new';
alter table public.user_reports add constraint user_reports_status_allowed_check check(status in ('new','reviewed','closed'));
alter table public.chat_messages enable row level security;
alter table public.direct_messages enable row level security;
alter table public.user_blocks enable row level security;
alter table public.user_reports enable row level security;

-- Remove older permissive policies before installing the authoritative set.
do $social$
declare p record;
begin
  for p in
    select schemaname,tablename,policyname
    from pg_policies
    where schemaname='public'
      and tablename in ('chat_messages','direct_messages','user_blocks','user_reports','bc_notifications')
  loop
    execute format('drop policy if exists %I on %I.%I',p.policyname,p.schemaname,p.tablename);
  end loop;
end;
$social$;

create or replace function public.bc_account_is_locked()
returns boolean
language sql
stable
security definer
set search_path = ''
as $social$
  select exists(
    select 1 from public.bc_sanctions s
    where s.user_id=(select auth.uid()) and s.kind='account_lock'
      and s.revoked_at is null and (s.expires_at is null or s.expires_at>now())
  );
$social$;
revoke all on function public.bc_account_is_locked() from public,anon;
grant execute on function public.bc_account_is_locked() to authenticated;

create or replace function public.bc_dm_pair_allowed(p_other_id uuid)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $social$
declare v_user uuid:=auth.uid();
begin
  if v_user is null or p_other_id is null or p_other_id=v_user then return false; end if;
  return not exists(
    select 1 from public.user_blocks b
    where (b.blocker_id=v_user and b.blocked_id=p_other_id)
       or (b.blocker_id=p_other_id and b.blocked_id=v_user)
  );
end;
$social$;
revoke all on function public.bc_dm_pair_allowed(uuid) from public,anon;
grant execute on function public.bc_dm_pair_allowed(uuid) to authenticated;

create policy "bc_chat_read_unblocked" on public.chat_messages
for select to authenticated
using (
  room_id in ('general','squad','trade','recruit')
  and not public.bc_account_is_locked()
  and not exists (
    select 1 from public.user_blocks b
    where b.blocker_id=(select auth.uid()) and b.blocked_id=chat_messages.user_id
  )
);
create policy "bc_dm_read_participants_unblocked" on public.direct_messages
for select to authenticated
using (
  ((select auth.uid())=sender_id or (select auth.uid())=recipient_id)
  and not public.bc_account_is_locked()
  and public.bc_dm_pair_allowed(case when (select auth.uid())=sender_id then recipient_id else sender_id end)
);
create policy "bc_blocks_read_own" on public.user_blocks
for select to authenticated using ((select auth.uid())=blocker_id);
create policy "bc_reports_read_own" on public.user_reports
for select to authenticated using ((select auth.uid())=reporter_id);
create policy "bc_chat_insert_own" on public.chat_messages
for insert to authenticated
with check (
  user_id=(select auth.uid())
  and room_id in ('general','squad','trade','recruit')
  and char_length(btrim(content)) between 1 and 1000
);
create policy "bc_dm_insert_own" on public.direct_messages
for insert to authenticated
with check (
  sender_id=(select auth.uid())
  and recipient_id<>(select auth.uid())
  and public.bc_dm_pair_allowed(recipient_id)
  and char_length(btrim(content)) between 1 and 1000
);
create policy "bc_blocks_insert_own" on public.user_blocks
for insert to authenticated
with check (
  blocker_id=(select auth.uid())
  and blocked_id<>(select auth.uid())
);
create policy "bc_reports_insert_own" on public.user_reports
for insert to authenticated
with check (
  reporter_id=(select auth.uid())
  and reported_id<>(select auth.uid())
  and char_length(btrim(reason)) between 1 and 500
);
create policy "bc_notifications_read_own" on public.bc_notifications
for select to authenticated using ((select auth.uid())=user_id);
create policy "bc_notifications_mark_own_read" on public.bc_notifications
for update to authenticated
using ((select auth.uid())=user_id)
with check ((select auth.uid())=user_id and read_at is not null);

revoke all on public.chat_messages from public, anon, authenticated;
revoke all on public.direct_messages from public, anon, authenticated;
revoke all on public.user_blocks from public, anon, authenticated;
revoke all on public.user_reports from public, anon, authenticated;
grant select,insert on public.chat_messages,public.direct_messages,public.user_blocks,public.user_reports to authenticated;
grant select on public.bc_notifications to authenticated;
grant update(read_at) on public.bc_notifications to authenticated;

create or replace function public.bc_assert_account_active()
returns void
language plpgsql
stable
security definer
set search_path = ''
as $social$
declare v_user uuid:=auth.uid();
begin
  if v_user is null then raise exception 'Нужно войти в аккаунт.'; end if;
  if exists(
    select 1 from public.bc_sanctions s
    where s.user_id=v_user and s.kind='account_lock'
      and s.revoked_at is null and (s.expires_at is null or s.expires_at>now())
  ) then raise exception 'Доступ к аккаунту ограничен администрацией.'; end if;
end;
$social$;
revoke all on function public.bc_assert_account_active() from public,anon,authenticated;

create or replace function public.bc_current_admin_role()
returns text
language sql
stable
security definer
set search_path = ''
as $social$
  select r.role from public.bc_admin_roles r
  where r.user_id=(select auth.uid())
  limit 1;
$social$;
revoke all on function public.bc_current_admin_role() from public,anon;
grant execute on function public.bc_current_admin_role() to authenticated;

create or replace function public.bc_admin_require_owner()
returns void
language plpgsql
stable
security definer
set search_path = ''
as $social$
begin
  perform public.bc_assert_account_active();
  if coalesce(public.bc_current_admin_role(),'') not in ('owner','admin') then
    raise exception 'Недостаточно прав: требуется owner/admin.';
  end if;
end;
$social$;
revoke all on function public.bc_admin_require_owner() from public,anon,authenticated;

create or replace function public.bc_admin_require_moderator()
returns void
language plpgsql
stable
security definer
set search_path = ''
as $social$
begin
  perform public.bc_assert_account_active();
  if coalesce(public.bc_current_admin_role(),'') not in ('owner','admin','moderator') then
    raise exception 'Недостаточно прав.';
  end if;
end;
$social$;
revoke all on function public.bc_admin_require_moderator() from public,anon,authenticated;

create or replace function public.bc_admin_audit_event(p_action text,p_target_id text,p_details jsonb default '{}'::jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $social$
begin
  insert into public.bc_admin_audit_log(actor_id,action,target_id,details)
  values(auth.uid(),left(coalesce(p_action,'admin_action'),100),p_target_id,coalesce(p_details,'{}'::jsonb));
end;
$social$;
revoke all on function public.bc_admin_audit_event(text,text,jsonb) from public,anon,authenticated;

create or replace function public.bc_social_rate_limit(p_action text,p_limit integer,p_window_seconds integer)
returns void
language plpgsql
security definer
set search_path = ''
as $social$
declare
  v_user uuid:=auth.uid();
  v_now timestamptz:=clock_timestamp();
  v_started timestamptz;
  v_count integer;
begin
  if v_user is null then raise exception 'Нужно войти в аккаунт.'; end if;
  if p_limit<1 or p_window_seconds<1 or p_window_seconds>86400 then raise exception 'Некорректный лимит.'; end if;
  insert into public.bc_social_rate_limits(user_id,action,window_started_at,request_count)
  values(v_user,p_action,v_now,0) on conflict(user_id,action) do nothing;
  select window_started_at,request_count into v_started,v_count
  from public.bc_social_rate_limits where user_id=v_user and action=p_action for update;
  if v_now-v_started>=make_interval(secs=>p_window_seconds) then
    update public.bc_social_rate_limits set window_started_at=v_now,request_count=1
    where user_id=v_user and action=p_action;
  elsif v_count>=p_limit then
    raise exception 'Слишком много действий. Подожди немного и повтори.';
  else
    update public.bc_social_rate_limits set request_count=request_count+1
    where user_id=v_user and action=p_action;
  end if;
end;
$social$;
revoke all on function public.bc_social_rate_limit(text,integer,integer) from public,anon,authenticated;



create or replace function public.bc_my_active_sanction()
returns table(kind text,reason text,expires_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $social$
  select s.kind,s.reason,s.expires_at
  from public.bc_sanctions s
  where s.user_id=(select auth.uid())
    and s.revoked_at is null
    and (s.expires_at is null or s.expires_at>now())
  order by s.created_at desc;
$social$;
revoke all on function public.bc_my_active_sanction() from public,anon;
grant execute on function public.bc_my_active_sanction() to authenticated;

create or replace function public.bc_guard_social_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $social$
declare
  v_user uuid:=auth.uid();
  v_now timestamptz:=clock_timestamp();
  v_name text;
  v_content text;
begin
  if v_user is null then raise exception 'Нужно войти в аккаунт.'; end if;
  if TG_TABLE_NAME='chat_messages' then
    if new.user_id is distinct from v_user then raise exception 'Нельзя отправлять сообщения от имени другого игрока.'; end if;
    if new.room_id is null or new.room_id not in ('general','squad','trade','recruit') then raise exception 'Неизвестная комната.'; end if;
    if exists(select 1 from public.bc_sanctions s where s.user_id=v_user and s.revoked_at is null and (s.expires_at is null or s.expires_at>v_now) and s.kind in ('account_lock','chat_mute')) then raise exception 'Чат временно недоступен для этого аккаунта.'; end if;
    select username into v_name from public.profiles where id=v_user;
    if v_name is null then raise exception 'Профиль не найден.'; end if;
    v_content:=btrim(coalesce(new.content,''));
    if char_length(v_content)<1 or char_length(v_content)>1000 then raise exception 'Сообщение должно содержать от 1 до 1000 символов.'; end if;
    perform public.bc_social_rate_limit('chat',5,10);
    new.username:=v_name; new.content:=v_content; new.created_at:=v_now;
  elsif TG_TABLE_NAME='direct_messages' then
    if new.sender_id is distinct from v_user then raise exception 'Нельзя отправлять сообщение от имени другого игрока.'; end if;
    if new.recipient_id is null or new.recipient_id=v_user or not exists(select 1 from public.profiles where id=new.recipient_id) then raise exception 'Некорректный получатель.'; end if;
    if exists(select 1 from public.bc_sanctions s where s.user_id=v_user and s.revoked_at is null and (s.expires_at is null or s.expires_at>v_now) and s.kind in ('account_lock','chat_mute')) then raise exception 'Личные сообщения временно недоступны для этого аккаунта.'; end if;
    if exists(select 1 from public.user_blocks b where (b.blocker_id=v_user and b.blocked_id=new.recipient_id) or (b.blocker_id=new.recipient_id and b.blocked_id=v_user)) then raise exception 'Личные сообщения между этими игроками закрыты.'; end if;
    v_content:=btrim(coalesce(new.content,''));
    if char_length(v_content)<1 or char_length(v_content)>1000 then raise exception 'Сообщение должно содержать от 1 до 1000 символов.'; end if;
    perform public.bc_social_rate_limit('dm',5,10);
    new.content:=v_content; new.created_at:=v_now;
  elsif TG_TABLE_NAME='user_reports' then
    if new.reporter_id is distinct from v_user then raise exception 'Нельзя отправлять жалобу от имени другого игрока.'; end if;
    if new.reported_id is null or new.reported_id=v_user or not exists(select 1 from public.profiles where id=new.reported_id) then raise exception 'Игрок не найден.'; end if;
    if exists(select 1 from public.bc_sanctions s where s.user_id=v_user and s.kind='account_lock' and s.revoked_at is null and (s.expires_at is null or s.expires_at>v_now)) then raise exception 'Аккаунт ограничен.'; end if;
    v_content:=btrim(coalesce(new.reason,''));
    if char_length(v_content)<1 or char_length(v_content)>500 then raise exception 'Укажи причину жалобы (до 500 символов).'; end if;
    perform public.bc_social_rate_limit('report',3,3600);
    if exists(select 1 from public.user_reports r where r.reporter_id=v_user and r.reported_id=new.reported_id and r.created_at>v_now-interval '24 hours') then raise exception 'Ты уже отправлял жалобу на этого игрока за последние 24 часа.'; end if;
    new.reason:=v_content; new.status:='new'; new.created_at:=v_now;
  elsif TG_TABLE_NAME='user_blocks' then
    if new.blocker_id is distinct from v_user then raise exception 'Нельзя менять блокировки другого игрока.'; end if;
    if new.blocked_id is null or new.blocked_id=v_user or not exists(select 1 from public.profiles where id=new.blocked_id) then raise exception 'Игрок не найден.'; end if;
    perform public.bc_social_rate_limit('block',20,3600);
    new.created_at:=v_now;
  end if;
  return new;
end;
$social$;
revoke all on function public.bc_guard_social_insert() from public,anon,authenticated;

drop trigger if exists bc_guard_chat_insert on public.chat_messages;
create trigger bc_guard_chat_insert before insert on public.chat_messages
for each row execute function public.bc_guard_social_insert();
drop trigger if exists bc_guard_dm_insert on public.direct_messages;
create trigger bc_guard_dm_insert before insert on public.direct_messages
for each row execute function public.bc_guard_social_insert();
drop trigger if exists bc_guard_report_insert on public.user_reports;
create trigger bc_guard_report_insert before insert on public.user_reports
for each row execute function public.bc_guard_social_insert();
drop trigger if exists bc_guard_block_insert on public.user_blocks;
create trigger bc_guard_block_insert before insert on public.user_blocks
for each row execute function public.bc_guard_social_insert();

create or replace function public.bc_send_chat_message(p_room_id text,p_content text)
returns bigint
language plpgsql
security definer
set search_path = ''
as $social$
declare
  v_user uuid:=auth.uid();
  v_name text;
  v_content text:=btrim(coalesce(p_content,''));
  v_id bigint;
begin
  if v_user is null then raise exception 'Нужно войти в аккаунт.'; end if;
  if exists(select 1 from public.bc_sanctions s where s.user_id=v_user and s.revoked_at is null and (s.expires_at is null or s.expires_at>now()) and s.kind='account_lock') then raise exception 'Аккаунт ограничен.'; end if;
  if exists(select 1 from public.bc_sanctions s where s.user_id=v_user and s.revoked_at is null and (s.expires_at is null or s.expires_at>now()) and s.kind='chat_mute') then raise exception 'Чат временно недоступен для этого аккаунта.'; end if;
  if p_room_id is null or p_room_id not in ('general','squad','trade','recruit') then raise exception 'Неизвестная комната.'; end if;
  if char_length(v_content)<1 or char_length(v_content)>1000 then raise exception 'Сообщение должно содержать от 1 до 1000 символов.'; end if;
  select username into v_name from public.profiles where id=v_user;
  if v_name is null then raise exception 'Профиль не найден.'; end if;
  insert into public.chat_messages(room_id,user_id,username,content)
  values(p_room_id,v_user,v_name,v_content) returning id into v_id;
  return v_id;
end;
$social$;
revoke all on function public.bc_send_chat_message(text,text) from public,anon;
grant execute on function public.bc_send_chat_message(text,text) to authenticated;

create or replace function public.bc_send_direct_message(p_recipient_id uuid,p_content text)
returns bigint
language plpgsql
security definer
set search_path = ''
as $social$
declare
  v_user uuid:=auth.uid();
  v_content text:=btrim(coalesce(p_content,''));
  v_id bigint;
begin
  if v_user is null then raise exception 'Нужно войти в аккаунт.'; end if;
  if exists(select 1 from public.bc_sanctions s where s.user_id=v_user and s.revoked_at is null and (s.expires_at is null or s.expires_at>now()) and s.kind in ('account_lock','chat_mute')) then raise exception 'Личные сообщения временно недоступны для этого аккаунта.'; end if;
  if p_recipient_id is null or p_recipient_id=v_user then raise exception 'Некорректный получатель.'; end if;
  if not exists(select 1 from public.profiles where id=p_recipient_id) then raise exception 'Игрок не найден.'; end if;
  if exists(select 1 from public.user_blocks b where (b.blocker_id=v_user and b.blocked_id=p_recipient_id) or (b.blocker_id=p_recipient_id and b.blocked_id=v_user)) then raise exception 'Личные сообщения между этими игроками закрыты.'; end if;
  if char_length(v_content)<1 or char_length(v_content)>1000 then raise exception 'Сообщение должно содержать от 1 до 1000 символов.'; end if;
  insert into public.direct_messages(sender_id,recipient_id,content)
  values(v_user,p_recipient_id,v_content) returning id into v_id;
  return v_id;
end;
$social$;
revoke all on function public.bc_send_direct_message(uuid,text) from public,anon;
grant execute on function public.bc_send_direct_message(uuid,text) to authenticated;

create or replace function public.bc_report_user(p_reported_id uuid,p_reason text)
returns bigint
language plpgsql
security definer
set search_path = ''
as $social$
declare
  v_user uuid:=auth.uid();
  v_reason text:=btrim(coalesce(p_reason,''));
  v_id bigint;
begin
  if v_user is null then raise exception 'Нужно войти в аккаунт.'; end if;
  if exists(select 1 from public.bc_sanctions s where s.user_id=v_user and s.kind='account_lock' and s.revoked_at is null and (s.expires_at is null or s.expires_at>now())) then raise exception 'Аккаунт ограничен.'; end if;
  if p_reported_id is null or p_reported_id=v_user or not exists(select 1 from public.profiles where id=p_reported_id) then raise exception 'Игрок не найден.'; end if;
  if char_length(v_reason)<1 or char_length(v_reason)>500 then raise exception 'Укажи причину жалобы (до 500 символов).'; end if;
  if exists(select 1 from public.user_reports where reporter_id=v_user and reported_id=p_reported_id and created_at>now()-interval '24 hours') then raise exception 'Ты уже отправлял жалобу на этого игрока за последние 24 часа.'; end if;
  insert into public.user_reports(reporter_id,reported_id,reason) values(v_user,p_reported_id,v_reason) returning id into v_id;
  return v_id;
end;
$social$;
revoke all on function public.bc_report_user(uuid,text) from public,anon;
grant execute on function public.bc_report_user(uuid,text) to authenticated;

create or replace function public.bc_block_user(p_blocked_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $social$
declare v_user uuid:=auth.uid();
begin
  if v_user is null then raise exception 'Нужно войти в аккаунт.'; end if;
  if p_blocked_id is null or p_blocked_id=v_user or not exists(select 1 from public.profiles where id=p_blocked_id) then raise exception 'Игрок не найден.'; end if;
  insert into public.user_blocks(blocker_id,blocked_id) values(v_user,p_blocked_id) on conflict(blocker_id,blocked_id) do nothing;
  return true;
end;
$social$;
revoke all on function public.bc_block_user(uuid) from public,anon;
grant execute on function public.bc_block_user(uuid) to authenticated;

create or replace function public.bc_unblock_user(p_blocked_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $social$
declare v_user uuid:=auth.uid();
begin
  if v_user is null then raise exception 'Нужно войти в аккаунт.'; end if;
  delete from public.user_blocks where blocker_id=v_user and blocked_id=p_blocked_id;
  return found;
end;
$social$;
revoke all on function public.bc_unblock_user(uuid) from public,anon;
grant execute on function public.bc_unblock_user(uuid) to authenticated;

-- Moderation/admin read and mutation RPCs.
create or replace function public.bc_admin_list_players()
returns table(user_id uuid,username text,xp bigint,created_at timestamptz,role text)
language plpgsql security definer set search_path=''
as $social$
begin
  perform public.bc_admin_require_moderator();
  return query select p.id,p.username,p.xp,p.created_at,coalesce(r.role,'player')
  from public.profiles p left join public.bc_admin_roles r on r.user_id=p.id
  order by p.created_at desc limit 300;
end;
$social$;
revoke all on function public.bc_admin_list_players() from public,anon;
grant execute on function public.bc_admin_list_players() to authenticated;

create or replace function public.bc_admin_list_reports()
returns table(id bigint,reporter_username text,reported_username text,reason text,created_at timestamptz,status text)
language plpgsql security definer set search_path=''
as $social$
begin
  perform public.bc_admin_require_moderator();
  return query select ur.id,coalesce(a.username,'Удалённый игрок'),coalesce(b.username,'Удалённый игрок'),ur.reason,ur.created_at,ur.status
  from public.user_reports ur
  left join public.profiles a on a.id=ur.reporter_id
  left join public.profiles b on b.id=ur.reported_id
  order by (ur.status<>'closed') desc,ur.created_at desc limit 300;
end;
$social$;
revoke all on function public.bc_admin_list_reports() from public,anon;
grant execute on function public.bc_admin_list_reports() to authenticated;

create or replace function public.bc_admin_resolve_report(p_report_id bigint)
returns boolean
language plpgsql security definer set search_path=''
as $social$
begin
  perform public.bc_admin_require_moderator();
  update public.user_reports set status='closed' where id=p_report_id and status<>'closed';
  if found then perform public.bc_admin_audit_event('resolve_report',p_report_id::text,'{}'::jsonb); end if;
  return found;
end;
$social$;
revoke all on function public.bc_admin_resolve_report(bigint) from public,anon;
grant execute on function public.bc_admin_resolve_report(bigint) to authenticated;

create or replace function public.bc_admin_list_chat()
returns table(id bigint,room_id text,username text,content text,created_at timestamptz)
language plpgsql stable security definer set search_path=''
as $social$
begin
  perform public.bc_admin_require_owner();
  return query select m.id,m.room_id,m.username,m.content,m.created_at
  from public.chat_messages m order by m.created_at desc limit 100;
end;
$social$;
revoke all on function public.bc_admin_list_chat() from public,anon;
grant execute on function public.bc_admin_list_chat() to authenticated;

create or replace function public.bc_admin_list_direct_messages()
returns table(id bigint,sender_username text,recipient_username text,content text,created_at timestamptz)
language plpgsql stable security definer set search_path=''
as $social$
begin
  perform public.bc_admin_require_owner();
  return query select d.id,coalesce(s.username,'Удалённый игрок'),coalesce(r.username,'Удалённый игрок'),d.content,d.created_at
  from public.direct_messages d
  left join public.profiles s on s.id=d.sender_id
  left join public.profiles r on r.id=d.recipient_id
  order by d.created_at desc limit 100;
end;
$social$;
revoke all on function public.bc_admin_list_direct_messages() from public,anon;
grant execute on function public.bc_admin_list_direct_messages() to authenticated;

create or replace function public.bc_admin_delete_chat_message(p_message_id bigint)
returns boolean language plpgsql security definer set search_path=''
as $social$
declare n bigint;
begin
  perform public.bc_admin_require_owner();
  delete from public.chat_messages where id=p_message_id;
  get diagnostics n=row_count;
  if n>0 then perform public.bc_admin_audit_event('delete_chat_message',p_message_id::text,'{}'::jsonb); end if;
  return n>0;
end;
$social$;
revoke all on function public.bc_admin_delete_chat_message(bigint) from public,anon;
grant execute on function public.bc_admin_delete_chat_message(bigint) to authenticated;

create or replace function public.bc_admin_delete_direct_message(p_message_id bigint)
returns boolean language plpgsql security definer set search_path=''
as $social$
declare n bigint;
begin
  perform public.bc_admin_require_owner();
  delete from public.direct_messages where id=p_message_id;
  get diagnostics n=row_count;
  if n>0 then perform public.bc_admin_audit_event('delete_direct_message',p_message_id::text,'{}'::jsonb); end if;
  return n>0;
end;
$social$;
revoke all on function public.bc_admin_delete_direct_message(bigint) from public,anon;
grant execute on function public.bc_admin_delete_direct_message(bigint) to authenticated;

create or replace function public.bc_admin_clear_chat()
returns bigint language plpgsql security definer set search_path=''
as $social$
declare n bigint;
begin
  perform public.bc_admin_require_owner();
  delete from public.chat_messages;
  get diagnostics n=row_count;
  perform public.bc_admin_audit_event('clear_chat',null,jsonb_build_object('deleted',n));
  return n;
end;
$social$;
revoke all on function public.bc_admin_clear_chat() from public,anon;
grant execute on function public.bc_admin_clear_chat() to authenticated;

create or replace function public.bc_admin_clear_direct_messages()
returns bigint language plpgsql security definer set search_path=''
as $social$
declare n bigint;
begin
  perform public.bc_admin_require_owner();
  delete from public.direct_messages;
  get diagnostics n=row_count;
  perform public.bc_admin_audit_event('clear_direct_messages',null,jsonb_build_object('deleted',n));
  return n;
end;
$social$;
revoke all on function public.bc_admin_clear_direct_messages() from public,anon;
grant execute on function public.bc_admin_clear_direct_messages() to authenticated;

create or replace function public.bc_admin_adjust_xp(p_user_id uuid,p_amount bigint,p_mode text)
returns bigint language plpgsql security definer set search_path=''
as $social$
declare old_xp bigint; new_xp bigint; target_role text;
begin
  perform public.bc_admin_require_owner();
  if p_amount<0 or p_amount>2147483647 then raise exception 'Количество XP вне допустимого диапазона.'; end if;
  if p_mode is null or p_mode not in ('add','subtract','set') then raise exception 'Неизвестный режим.'; end if;
  select coalesce(r.role,'player') into target_role from public.profiles p left join public.bc_admin_roles r on r.user_id=p.id where p.id=p_user_id for update of p;
  if not found then raise exception 'Игрок не найден.'; end if;
  if public.bc_current_admin_role()='admin' and target_role in ('owner','admin') then raise exception 'Администратор не может менять XP владельца или другого администратора.'; end if;
  select xp into old_xp from public.profiles where id=p_user_id for update;
  new_xp:=case when p_mode='add' then least(2147483647::bigint,old_xp+p_amount)
               when p_mode='subtract' then greatest(0,old_xp-p_amount)
               else p_amount end;
  update public.profiles set xp=new_xp::integer where id=p_user_id;
  perform public.bc_admin_audit_event('adjust_xp',p_user_id::text,jsonb_build_object('mode',p_mode,'amount',p_amount,'old_xp',old_xp,'new_xp',new_xp));
  return new_xp;
end;
$social$;
revoke all on function public.bc_admin_adjust_xp(uuid,bigint,text) from public,anon;
grant execute on function public.bc_admin_adjust_xp(uuid,bigint,text) to authenticated;

create or replace function public.bc_admin_set_role(p_user_id uuid,p_role text)
returns text language plpgsql security definer set search_path=''
as $social$
declare old_role text;
begin
  perform public.bc_assert_account_active();
  if coalesce(public.bc_current_admin_role(),'')<>'owner' then raise exception 'Только владелец может менять роли.'; end if;
  if p_user_id is null or p_role is null or p_role not in ('player','moderator','admin') then raise exception 'Некорректная роль или игрок.'; end if;
  if not exists(select 1 from public.profiles where id=p_user_id) then raise exception 'Игрок не найден.'; end if;
  select role into old_role from public.bc_admin_roles where user_id=p_user_id for update;
  if old_role='owner' then raise exception 'Нельзя изменить роль владельца.'; end if;
  if p_role='player' then
    delete from public.bc_admin_roles where user_id=p_user_id;
  else
    insert into public.bc_admin_roles(user_id,role) values(p_user_id,p_role)
    on conflict(user_id) do update set role=excluded.role;
  end if;
  perform public.bc_admin_audit_event('set_role',p_user_id::text,jsonb_build_object('old_role',coalesce(old_role,'player'),'new_role',p_role));
  return p_role;
end;
$social$;
revoke all on function public.bc_admin_set_role(uuid,text) from public,anon;
grant execute on function public.bc_admin_set_role(uuid,text) to authenticated;

create or replace function public.bc_admin_list_sanctions()
returns table(id uuid,username text,kind text,reason text,created_at timestamptz,expires_at timestamptz,revoked_at timestamptz)
language plpgsql stable security definer set search_path=''
as $social$
begin
  perform public.bc_admin_require_owner();
  return query select s.id,coalesce(p.username,'Удалённый игрок'),s.kind,s.reason,s.created_at,s.expires_at,s.revoked_at
  from public.bc_sanctions s left join public.profiles p on p.id=s.user_id
  order by s.created_at desc limit 300;
end;
$social$;
revoke all on function public.bc_admin_list_sanctions() from public,anon;
grant execute on function public.bc_admin_list_sanctions() to authenticated;

create or replace function public.bc_admin_set_sanction(p_user_id uuid,p_kind text,p_reason text,p_hours integer)
returns uuid language plpgsql security definer set search_path=''
as $social$
declare v_id uuid; v_expires timestamptz; v_actor_role text; v_target_role text;
begin
  perform public.bc_admin_require_owner();
  if p_user_id is null or not exists(select 1 from auth.users where id=p_user_id) then raise exception 'Игрок не найден.'; end if;
  v_actor_role:=public.bc_current_admin_role();
  select role into v_target_role from public.bc_admin_roles where user_id=p_user_id;
  if v_target_role='owner' or (v_actor_role='admin' and v_target_role='admin') then raise exception 'Недостаточно прав для ограничения этого администратора.'; end if;
  if p_kind is null or p_kind not in ('account_lock','chat_mute') then raise exception 'Неизвестный тип ограничения.'; end if;
  if char_length(btrim(coalesce(p_reason,'')))<1 or char_length(p_reason)>500 then raise exception 'Укажи причину ограничения.'; end if;
  if p_hours is null or p_hours<0 or p_hours>8760 then raise exception 'Срок должен быть от 0 до 8760 часов.'; end if;
  v_expires:=case when p_hours=0 then null else now()+make_interval(hours=>p_hours) end;
  insert into public.bc_sanctions(user_id,kind,reason,created_by,expires_at)
  values(p_user_id,p_kind,btrim(p_reason),auth.uid(),v_expires) returning id into v_id;
  perform public.bc_admin_audit_event('set_sanction',p_user_id::text,jsonb_build_object('sanction_id',v_id,'kind',p_kind,'hours',p_hours,'reason',p_reason));
  return v_id;
end;
$social$;
revoke all on function public.bc_admin_set_sanction(uuid,text,text,integer) from public,anon;
grant execute on function public.bc_admin_set_sanction(uuid,text,text,integer) to authenticated;

create or replace function public.bc_admin_revoke_sanction(p_sanction_id uuid)
returns boolean language plpgsql security definer set search_path=''
as $social$
declare v_user uuid; v_target_role text; v_actor_role text;
begin
  perform public.bc_admin_require_owner();
  update public.bc_sanctions set revoked_at=now(),revoked_by=auth.uid()
  where id=p_sanction_id and revoked_at is null returning user_id into v_user;
  if not found then return false; end if;
  v_actor_role:=public.bc_current_admin_role();
  select role into v_target_role from public.bc_admin_roles where user_id=v_user;
  if v_target_role='owner' or (v_actor_role='admin' and v_target_role='admin') then raise exception 'Недостаточно прав для снятия ограничения с этого администратора.'; end if;
  perform public.bc_admin_audit_event('revoke_sanction',v_user::text,jsonb_build_object('sanction_id',p_sanction_id));
  return true;
end;
$social$;
revoke all on function public.bc_admin_revoke_sanction(uuid) from public,anon;
grant execute on function public.bc_admin_revoke_sanction(uuid) to authenticated;

create or replace function public.bc_admin_list_audit()
returns table(actor_username text,action text,target_id text,details jsonb,created_at timestamptz)
language plpgsql stable security definer set search_path=''
as $social$
begin
  perform public.bc_admin_require_owner();
  return query select coalesce(p.username,'Удалённый администратор'),a.action,a.target_id,a.details,a.created_at
  from public.bc_admin_audit_log a left join public.profiles p on p.id=a.actor_id
  order by a.created_at desc limit 300;
end;
$social$;
revoke all on function public.bc_admin_list_audit() from public,anon;
grant execute on function public.bc_admin_list_audit() to authenticated;

create or replace function public.bc_admin_send_notification(p_user_id uuid,p_title text,p_body text,p_kind text)
returns integer language plpgsql security definer set search_path=''
as $social$
declare n integer;
begin
  perform public.bc_admin_require_owner();
  if char_length(btrim(coalesce(p_title,'')))<1 or char_length(p_title)>120 then raise exception 'Заголовок: от 1 до 120 символов.'; end if;
  if char_length(coalesce(p_body,''))>1000 then raise exception 'Текст уведомления слишком длинный.'; end if;
  if p_kind is null or p_kind not in ('reward','warning','update','system','admin','info') then raise exception 'Неизвестный тип уведомления.'; end if;
  if p_user_id is null then
    insert into public.bc_notifications(user_id,title,body,kind)
    select id,btrim(p_title),coalesce(p_body,''),p_kind from public.profiles;
  else
    if not exists(select 1 from public.profiles where id=p_user_id) then raise exception 'Игрок не найден.'; end if;
    insert into public.bc_notifications(user_id,title,body,kind) values(p_user_id,btrim(p_title),coalesce(p_body,''),p_kind);
  end if;
  get diagnostics n=row_count;
  perform public.bc_admin_audit_event('send_notification',coalesce(p_user_id::text,'ALL'),jsonb_build_object('title',p_title,'kind',p_kind,'recipients',n));
  return n;
end;
$social$;
revoke all on function public.bc_admin_send_notification(uuid,text,text,text) from public,anon;
grant execute on function public.bc_admin_send_notification(uuid,text,text,text) to authenticated;
