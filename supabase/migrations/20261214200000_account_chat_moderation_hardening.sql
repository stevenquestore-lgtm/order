-- BLOODCHAOS account, chat and moderation hardening.
-- All moderation decisions are made in PostgreSQL; client-side checks are display only.

create table if not exists public.bc_user_roles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null check (role in ('owner','admin','moderator')),
  assigned_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.bc_sanctions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('account_lock','chat_mute')),
  reason text not null check (char_length(btrim(reason)) between 1 and 500),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  expires_at timestamptz,
  revoked_at timestamptz,
  revoked_by uuid references auth.users(id) on delete set null,
  check (expires_at is null or expires_at > created_at)
);
create index if not exists user_reports_reporter_created_idx on public.user_reports(reporter_id,created_at desc);
create index if not exists bc_sanctions_active_user_idx
  on public.bc_sanctions(user_id,kind,expires_at) where revoked_at is null;

create table if not exists public.bc_admin_audit (
  id bigint generated always as identity primary key,
  actor_id uuid references auth.users(id) on delete set null,
  action text not null,
  target_id text,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists bc_admin_audit_created_idx on public.bc_admin_audit(created_at desc);

create table if not exists public.bc_notifications (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 120),
  body text not null default '' check (char_length(body) <= 2000),
  kind text not null default 'info' check (kind in ('info','warning','update','reward')),
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists bc_notifications_user_created_idx on public.bc_notifications(user_id,created_at desc);

create table if not exists public.bc_chat_rate_limits (
  user_id uuid not null references auth.users(id) on delete cascade,
  window_started_at timestamptz not null,
  last_sent_at timestamptz not null,
  message_count integer not null default 0 check (message_count between 0 and 1000),
  primary key(user_id)
);

alter table public.bc_user_roles enable row level security;
alter table public.bc_sanctions enable row level security;
alter table public.bc_admin_audit enable row level security;
alter table public.bc_notifications enable row level security;
alter table public.bc_chat_rate_limits enable row level security;

revoke all on public.bc_user_roles,public.bc_sanctions,public.bc_admin_audit,public.bc_chat_rate_limits from public,anon,authenticated;
revoke all on public.bc_notifications from public,anon,authenticated;
grant select,update(read_at) on public.bc_notifications to authenticated;
grant usage,select on sequence public.bc_notifications_id_seq to authenticated;
drop policy if exists "users read own notifications" on public.bc_notifications;
create policy "users read own notifications" on public.bc_notifications
for select to authenticated using (auth.uid()=user_id);
drop policy if exists "users mark own notifications read" on public.bc_notifications;
create policy "users mark own notifications read" on public.bc_notifications
for update to authenticated using (auth.uid()=user_id) with check (auth.uid()=user_id);

create or replace function public.bc_has_active_sanction(p_user_id uuid,p_kind text default null)
returns boolean
language sql stable security definer
set search_path = ''
as $pet$
  select exists(
    select 1 from public.bc_sanctions s
    where s.user_id=p_user_id
      and s.revoked_at is null
      and (s.expires_at is null or s.expires_at>now())
      and (p_kind is null or s.kind=p_kind)
  );
$pet$;
revoke all on function public.bc_has_active_sanction(uuid,text) from public,anon,authenticated;

create or replace function public.bc_current_account_is_locked()
returns boolean
language sql stable security definer
set search_path = ''
as $pet$
  select public.bc_has_active_sanction(auth.uid(),'account_lock');
$pet$;
revoke all on function public.bc_current_account_is_locked() from public,anon;
grant execute on function public.bc_current_account_is_locked() to authenticated;

create or replace function public.bc_my_active_sanction()
returns table(id uuid,kind text,reason text,expires_at timestamptz)
language sql stable security definer
set search_path = ''
as $pet$
  select s.id,s.kind,s.reason,s.expires_at
  from public.bc_sanctions s
  where s.user_id=auth.uid()
    and s.revoked_at is null
    and (s.expires_at is null or s.expires_at>now())
  order by s.created_at desc;
$pet$;
revoke all on function public.bc_my_active_sanction() from public,anon;
grant execute on function public.bc_my_active_sanction() to authenticated;

create or replace function public.bc_current_admin_role()
returns text
language plpgsql stable security definer
set search_path = ''
as $pet$
declare v_role text;
begin
  if auth.uid() is null then return null; end if;
  if coalesce(auth.jwt()->'app_metadata'->>'role','')='owner' then return 'owner'; end if;
  select r.role into v_role from public.bc_user_roles r where r.user_id=auth.uid();
  return v_role;
end;
$pet$;
revoke all on function public.bc_current_admin_role() from public,anon;
grant execute on function public.bc_current_admin_role() to authenticated;

create or replace function public.bc_admin_require(p_min_role text default 'admin')
returns text
language plpgsql stable security definer
set search_path = ''
as $pet$
declare v_role text; v_rank integer; v_required integer;
begin
  if auth.uid() is null then raise exception 'Authentication required' using errcode='28000'; end if;
  if public.bc_has_active_sanction(auth.uid(),'account_lock') then raise exception 'Account is restricted' using errcode='42501'; end if;
  if coalesce(auth.jwt()->'app_metadata'->>'role','')='owner' then v_role:='owner';
  else select r.role into v_role from public.bc_user_roles r where r.user_id=auth.uid(); end if;
  v_rank:=case v_role when 'owner' then 3 when 'admin' then 2 when 'moderator' then 1 else 0 end;
  v_required:=case p_min_role when 'moderator' then 1 when 'admin' then 2 when 'owner' then 3 else 99 end;
  if v_rank<v_required then raise exception 'Insufficient moderation permissions' using errcode='42501'; end if;
  return v_role;
end;
$pet$;
revoke all on function public.bc_admin_require(text) from public,anon,authenticated;

create or replace function public.bc_write_admin_audit(p_action text,p_target text,p_details jsonb default '{}'::jsonb)
returns void
language sql security definer
set search_path = ''
as $pet$
  insert into public.bc_admin_audit(actor_id,action,target_id,details)
  values(auth.uid(),left(p_action,100),left(p_target,200),coalesce(p_details,'{}'::jsonb));
$pet$;
revoke all on function public.bc_write_admin_audit(text,text,jsonb) from public,anon,authenticated;

create or replace function public.bc_guard_chat_insert()
returns trigger
language plpgsql security definer
set search_path = ''
as $pet$
declare v_uid uuid:=auth.uid(); v_username text; v_now timestamptz:=now(); v_count integer; v_last timestamptz;
begin
  if v_uid is null or new.user_id<>v_uid then raise exception 'Invalid chat sender' using errcode='42501'; end if;
  if public.bc_has_active_sanction(v_uid,'account_lock') then raise exception 'Account is restricted' using errcode='42501'; end if;
  if public.bc_has_active_sanction(v_uid,'chat_mute') then raise exception 'Chat is restricted for this account' using errcode='42501'; end if;
  if new.room_id not in ('general','squad','trade','recruit') then raise exception 'Unknown chat room'; end if;
  select p.username into v_username from public.profiles p where p.id=v_uid;
  if v_username is null then raise exception 'Player profile not found'; end if;
  new.username:=v_username;
  new.content:=btrim(regexp_replace(coalesce(new.content,''),'[[:cntrl:]]','','g'));
  if char_length(new.content)<1 or char_length(new.content)>1000 then raise exception 'Message length must be 1–1000 characters'; end if;
  perform pg_advisory_xact_lock(hashtextextended(v_uid::text,0));
  select r.message_count,r.last_sent_at into v_count,v_last from public.bc_chat_rate_limits r where r.user_id=v_uid for update;
  if v_last is not null and v_now-v_last<interval '1200 milliseconds' then raise exception 'Please wait before sending another message' using errcode='P0001'; end if;
  if v_last is null or v_now-v_last>=interval '1 minute' then
    insert into public.bc_chat_rate_limits(user_id,window_started_at,last_sent_at,message_count)
    values(v_uid,v_now,v_now,1)
    on conflict(user_id) do update set window_started_at=excluded.window_started_at,last_sent_at=excluded.last_sent_at,message_count=1;
  else
    if coalesce(v_count,0)>=20 then raise exception 'Chat rate limit reached. Try again in a minute.' using errcode='P0001'; end if;
    update public.bc_chat_rate_limits set last_sent_at=v_now,message_count=message_count+1 where user_id=v_uid;
  end if;
  return new;
end;
$pet$;
revoke all on function public.bc_guard_chat_insert() from public,anon,authenticated;
drop trigger if exists bc_chat_guard_before_insert on public.chat_messages;
create trigger bc_chat_guard_before_insert before insert on public.chat_messages
for each row execute function public.bc_guard_chat_insert();

create or replace function public.bc_guard_dm_insert()
returns trigger
language plpgsql security definer
set search_path = ''
as $pet$
declare v_uid uuid:=auth.uid(); v_now timestamptz:=now(); v_count integer; v_last timestamptz;
begin
  if v_uid is null or new.sender_id<>v_uid then raise exception 'Invalid direct-message sender' using errcode='42501'; end if;
  if public.bc_has_active_sanction(v_uid,'account_lock') then raise exception 'Account is restricted' using errcode='42501'; end if;
  if public.bc_has_active_sanction(v_uid,'chat_mute') then raise exception 'Chat is restricted for this account' using errcode='42501'; end if;
  if new.sender_id=new.recipient_id then raise exception 'Cannot message yourself'; end if;
  if exists(select 1 from public.user_blocks b where (b.blocker_id=new.sender_id and b.blocked_id=new.recipient_id) or (b.blocker_id=new.recipient_id and b.blocked_id=new.sender_id)) then
    raise exception 'Messaging is blocked between these accounts' using errcode='42501';
  end if;
  new.content:=btrim(regexp_replace(coalesce(new.content,''),'[[:cntrl:]]','','g'));
  if char_length(new.content)<1 or char_length(new.content)>1000 then raise exception 'Message length must be 1–1000 characters'; end if;
  perform pg_advisory_xact_lock(hashtextextended(v_uid::text,0));
  select r.message_count,r.last_sent_at into v_count,v_last from public.bc_chat_rate_limits r where r.user_id=v_uid for update;
  if v_last is not null and v_now-v_last<interval '1200 milliseconds' then raise exception 'Please wait before sending another message' using errcode='P0001'; end if;
  if v_last is null or v_now-v_last>=interval '1 minute' then
    insert into public.bc_chat_rate_limits(user_id,window_started_at,last_sent_at,message_count)
    values(v_uid,v_now,v_now,1)
    on conflict(user_id) do update set window_started_at=excluded.window_started_at,last_sent_at=excluded.last_sent_at,message_count=1;
  else
    if coalesce(v_count,0)>=20 then raise exception 'Chat rate limit reached. Try again in a minute.' using errcode='P0001'; end if;
    update public.bc_chat_rate_limits set last_sent_at=v_now,message_count=message_count+1 where user_id=v_uid;
  end if;
  return new;
end;
$pet$;
revoke all on function public.bc_guard_dm_insert() from public,anon,authenticated;
drop trigger if exists bc_dm_guard_before_insert on public.direct_messages;
create trigger bc_dm_guard_before_insert before insert on public.direct_messages
for each row execute function public.bc_guard_dm_insert();

create or replace function public.bc_guard_report_insert()
returns trigger
language plpgsql security definer
set search_path = ''
as $pet$
declare v_uid uuid:=auth.uid(); v_count integer;
begin
  if v_uid is null or new.reporter_id<>v_uid then raise exception 'Invalid report author' using errcode='42501'; end if;
  if public.bc_has_active_sanction(v_uid,'account_lock') then raise exception 'Account is restricted' using errcode='42501'; end if;
  new.reason:=btrim(regexp_replace(coalesce(new.reason,''),'[[:cntrl:]]','','g'));
  if char_length(new.reason)<1 or char_length(new.reason)>500 then raise exception 'Report reason must be 1–500 characters'; end if;
  perform pg_advisory_xact_lock(hashtextextended(v_uid::text,1));
  select count(*) into v_count from public.user_reports r where r.reporter_id=v_uid and r.created_at>now()-interval '1 hour';
  if v_count>=5 then raise exception 'Report limit reached. Try again later.' using errcode='P0001'; end if;
  return new;
end;
$pet$;
revoke all on function public.bc_guard_report_insert() from public,anon,authenticated;
drop trigger if exists bc_report_guard_before_insert on public.user_reports;
create trigger bc_report_guard_before_insert before insert on public.user_reports
for each row execute function public.bc_guard_report_insert();

create or replace function public.bc_admin_list_players()
returns table(user_id uuid,username text,xp integer,role text,created_at timestamptz)
language plpgsql stable security definer
set search_path = ''
as $pet$
begin
  perform public.bc_admin_require('moderator');
  return query select p.id,p.username,p.xp,case when coalesce(u.raw_app_meta_data->>'role','')='owner' then 'owner' else coalesce(r.role,'player') end,p.created_at
    from public.profiles p left join public.bc_user_roles r on r.user_id=p.id left join auth.users u on u.id=p.id
    order by p.created_at desc limit 500;
end;
$pet$;

create or replace function public.bc_admin_list_reports()
returns table(id bigint,reporter_username text,reported_username text,reason text,created_at timestamptz,status text)
language plpgsql stable security definer
set search_path = ''
as $pet$
begin
  perform public.bc_admin_require('moderator');
  return query select r.id,p1.username,p2.username,r.reason,r.created_at,r.status
    from public.user_reports r
    left join public.profiles p1 on p1.id=r.reporter_id
    left join public.profiles p2 on p2.id=r.reported_id
    order by case r.status when 'new' then 0 when 'reviewed' then 1 else 2 end,r.created_at desc limit 500;
end;
$pet$;

create or replace function public.bc_admin_list_chat()
returns table(id bigint,username text,room_id text,content text,created_at timestamptz)
language plpgsql stable security definer
set search_path = ''
as $pet$
begin
  perform public.bc_admin_require('admin');
  return query select m.id,m.username,m.room_id,m.content,m.created_at from public.chat_messages m order by m.created_at desc limit 500;
end;
$pet$;

create or replace function public.bc_admin_list_direct_messages()
returns table(id bigint,sender_username text,recipient_username text,content text,created_at timestamptz)
language plpgsql stable security definer
set search_path = ''
as $pet$
begin
  perform public.bc_admin_require('admin');
  return query select m.id,ps.username,pr.username,m.content,m.created_at
    from public.direct_messages m
    left join public.profiles ps on ps.id=m.sender_id
    left join public.profiles pr on pr.id=m.recipient_id
    order by m.created_at desc limit 500;
end;
$pet$;

create or replace function public.bc_admin_list_sanctions()
returns table(id uuid,user_id uuid,username text,kind text,reason text,expires_at timestamptz,revoked_at timestamptz,created_at timestamptz)
language plpgsql stable security definer
set search_path = ''
as $pet$
begin
  perform public.bc_admin_require('admin');
  return query select s.id,s.user_id,p.username,s.kind,s.reason,s.expires_at,s.revoked_at,s.created_at
    from public.bc_sanctions s left join public.profiles p on p.id=s.user_id
    order by s.created_at desc limit 500;
end;
$pet$;

create or replace function public.bc_admin_list_audit()
returns table(actor_username text,action text,target_id text,details jsonb,created_at timestamptz)
language plpgsql stable security definer
set search_path = ''
as $pet$
begin
  perform public.bc_admin_require('admin');
  return query select coalesce(p.username,'Удалённый пользователь'),a.action,a.target_id,a.details,a.created_at
    from public.bc_admin_audit a left join public.profiles p on p.id=a.actor_id
    order by a.created_at desc limit 500;
end;
$pet$;

create or replace function public.bc_admin_adjust_xp(p_user_id uuid,p_amount bigint,p_mode text)
returns integer
language plpgsql security definer
set search_path = ''
as $pet$
declare v_role text; v_old integer; v_new bigint;
begin
  v_role:=public.bc_admin_require('admin');
  if p_user_id is null or p_amount is null or p_amount<0 or p_amount>1000000000 then raise exception 'Invalid XP amount'; end if;
  if p_mode not in ('add','subtract','set') then raise exception 'Invalid XP operation'; end if;
  select xp into v_old from public.profiles where id=p_user_id for update;
  if not found then raise exception 'Player not found'; end if;
  v_new:=case p_mode when 'add' then v_old::bigint+p_amount when 'subtract' then greatest(0,v_old::bigint-p_amount) else p_amount end;
  if v_new>2147483647 then raise exception 'XP limit exceeded'; end if;
  update public.profiles set xp=v_new::integer where id=p_user_id;
  perform public.bc_write_admin_audit('adjust_xp',p_user_id::text,jsonb_build_object('mode',p_mode,'amount',p_amount,'old',v_old,'new',v_new,'actor_role',v_role));
  return v_new::integer;
end;
$pet$;

create or replace function public.bc_admin_set_role(p_user_id uuid,p_role text)
returns void
language plpgsql security definer
set search_path = ''
as $pet$
begin
  perform public.bc_admin_require('owner');
  if p_user_id is null or p_role not in ('player','moderator','admin') then raise exception 'Invalid role'; end if;
  if coalesce((select r.role from public.bc_user_roles r where r.user_id=p_user_id),'')='owner'
    or coalesce((select u.raw_app_meta_data->>'role' from auth.users u where u.id=p_user_id),'')='owner' then
    raise exception 'Owner role cannot be changed here';
  end if;
  if p_role='player' then delete from public.bc_user_roles where user_id=p_user_id;
  else insert into public.bc_user_roles(user_id,role,assigned_by) values(p_user_id,p_role,auth.uid())
    on conflict(user_id) do update set role=excluded.role,assigned_by=excluded.assigned_by,created_at=now(); end if;
  perform public.bc_write_admin_audit('set_role',p_user_id::text,jsonb_build_object('role',p_role));
end;
$pet$;

create or replace function public.bc_admin_delete_chat_message(p_message_id bigint)
returns void
language plpgsql security definer
set search_path = ''
as $pet$
begin
  perform public.bc_admin_require('admin');
  delete from public.chat_messages where id=p_message_id;
  perform public.bc_write_admin_audit('delete_chat_message',p_message_id::text,'{}'::jsonb);
end;
$pet$;

create or replace function public.bc_admin_delete_direct_message(p_message_id bigint)
returns void
language plpgsql security definer
set search_path = ''
as $pet$
begin
  perform public.bc_admin_require('admin');
  delete from public.direct_messages where id=p_message_id;
  perform public.bc_write_admin_audit('delete_direct_message',p_message_id::text,'{}'::jsonb);
end;
$pet$;

create or replace function public.bc_admin_resolve_report(p_report_id bigint)
returns void
language plpgsql security definer
set search_path = ''
as $pet$
begin
  perform public.bc_admin_require('moderator');
  update public.user_reports set status='closed' where id=p_report_id and status<>'closed';
  perform public.bc_write_admin_audit('resolve_report',p_report_id::text,'{}'::jsonb);
end;
$pet$;

create or replace function public.bc_admin_set_sanction(p_user_id uuid,p_kind text,p_reason text,p_hours integer)
returns uuid
language plpgsql security definer
set search_path = ''
as $pet$
declare v_id uuid; v_role text; v_expiry timestamptz;
begin
  v_role:=public.bc_admin_require('admin');
  if p_user_id is null or p_kind not in ('account_lock','chat_mute') then raise exception 'Invalid sanction'; end if;
  if p_reason is null or char_length(btrim(p_reason))<1 or char_length(p_reason)>500 then raise exception 'Reason must be 1–500 characters'; end if;
  if p_hours is null or p_hours<0 or p_hours>87600 then raise exception 'Duration must be between 0 and 87600 hours'; end if;
  if not exists(select 1 from public.profiles where id=p_user_id) then raise exception 'Player not found'; end if;
  if (coalesce((select r.role from public.bc_user_roles r where r.user_id=p_user_id),'') in ('owner','admin')
      or coalesce((select u.raw_app_meta_data->>'role' from auth.users u where u.id=p_user_id),'')='owner')
    and v_role<>'owner' then raise exception 'Only owner can sanction another administrator'; end if;
  v_expiry:=case when p_hours=0 then null else now()+make_interval(hours=>p_hours) end;
  insert into public.bc_sanctions(user_id,kind,reason,created_by,expires_at)
  values(p_user_id,p_kind,btrim(p_reason),auth.uid(),v_expiry) returning id into v_id;
  perform public.bc_write_admin_audit('set_sanction',p_user_id::text,jsonb_build_object('sanction_id',v_id,'kind',p_kind,'hours',p_hours,'reason',btrim(p_reason)));
  return v_id;
end;
$pet$;

create or replace function public.bc_admin_revoke_sanction(p_sanction_id uuid)
returns void
language plpgsql security definer
set search_path = ''
as $pet$
begin
  perform public.bc_admin_require('admin');
  update public.bc_sanctions set revoked_at=now(),revoked_by=auth.uid()
    where id=p_sanction_id and revoked_at is null;
  perform public.bc_write_admin_audit('revoke_sanction',p_sanction_id::text,'{}'::jsonb);
end;
$pet$;

create or replace function public.bc_admin_send_notification(p_user_id uuid,p_title text,p_body text,p_kind text)
returns integer
language plpgsql security definer
set search_path = ''
as $pet$
declare v_count integer;
begin
  perform public.bc_admin_require('admin');
  if p_title is null or char_length(btrim(p_title))<1 or char_length(p_title)>120 then raise exception 'Title must be 1–120 characters'; end if;
  if coalesce(char_length(p_body),0)>2000 or coalesce(p_kind,'') not in ('info','warning','update','reward') then raise exception 'Invalid notification'; end if;
  if p_user_id is not null then
    if not exists(select 1 from public.profiles where id=p_user_id) then raise exception 'Player not found'; end if;
    insert into public.bc_notifications(user_id,title,body,kind) values(p_user_id,btrim(p_title),coalesce(p_body,''),p_kind);
    v_count:=1;
  else
    insert into public.bc_notifications(user_id,title,body,kind)
      select p.id,btrim(p_title),coalesce(p_body,''),p_kind from public.profiles p;
    get diagnostics v_count=row_count;
  end if;
  perform public.bc_write_admin_audit('send_notification',coalesce(p_user_id::text,'all'),jsonb_build_object('title',btrim(p_title),'kind',p_kind,'recipients',v_count));
  return v_count;
end;
$pet$;

create or replace function public.bc_admin_clear_chat()
returns integer
language plpgsql security definer
set search_path = ''
as $pet$
declare v_count integer;
begin
  perform public.bc_admin_require('admin');
  delete from public.chat_messages;
  get diagnostics v_count=row_count;
  perform public.bc_write_admin_audit('clear_chat','all',jsonb_build_object('deleted',v_count));
  return v_count;
end;
$pet$;

create or replace function public.bc_admin_clear_direct_messages()
returns integer
language plpgsql security definer
set search_path = ''
as $pet$
declare v_count integer;
begin
  perform public.bc_admin_require('admin');
  delete from public.direct_messages;
  get diagnostics v_count=row_count;
  perform public.bc_write_admin_audit('clear_direct_messages','all',jsonb_build_object('deleted',v_count));
  return v_count;
end;
$pet$;

-- Re-assert the client-facing policies. Triggers above remain the final authority even
-- when a client writes directly through PostgREST instead of using the app UI.
drop policy if exists "profiles readable by authenticated" on public.profiles;
create policy "profiles readable by authenticated" on public.profiles
for select to authenticated using (not public.bc_current_account_is_locked());
drop policy if exists "authenticated read general chat" on public.chat_messages;
create policy "authenticated read general chat" on public.chat_messages
for select to authenticated using (room_id in ('general','squad','trade','recruit') and not public.bc_current_account_is_locked());
drop policy if exists "participants read direct messages" on public.direct_messages;
create policy "participants read direct messages" on public.direct_messages
for select to authenticated using (
  not public.bc_current_account_is_locked()
  and (auth.uid()=sender_id or auth.uid()=recipient_id)
  and not exists(select 1 from public.user_blocks b where
    (b.blocker_id=auth.uid() and b.blocked_id=case when auth.uid()=sender_id then recipient_id else sender_id end)
    or (b.blocker_id=case when auth.uid()=sender_id then recipient_id else sender_id end and b.blocked_id=auth.uid()))
);
drop policy if exists "users read own blocks" on public.user_blocks;
create policy "users read own blocks" on public.user_blocks
for select to authenticated using (auth.uid()=blocker_id and not public.bc_current_account_is_locked());
drop policy if exists "users create own blocks" on public.user_blocks;
create policy "users create own blocks" on public.user_blocks
for insert to authenticated with check (auth.uid()=blocker_id and blocker_id<>blocked_id and not public.bc_current_account_is_locked());
drop policy if exists "users read own reports" on public.user_reports;
create policy "users read own reports" on public.user_reports
for select to authenticated using (auth.uid()=reporter_id and not public.bc_current_account_is_locked());
drop policy if exists "authenticated send general chat" on public.chat_messages;
create policy "authenticated send general chat" on public.chat_messages
for insert to authenticated with check (
  auth.uid()=user_id and room_id in ('general','squad','trade','recruit')
  and char_length(content) between 1 and 1000
);
drop policy if exists "send direct messages" on public.direct_messages;
create policy "send direct messages" on public.direct_messages
for insert to authenticated with check (auth.uid()=sender_id and sender_id<>recipient_id);
drop policy if exists "users submit reports" on public.user_reports;
create policy "users submit reports" on public.user_reports
for insert to authenticated with check (auth.uid()=reporter_id and reporter_id<>reported_id);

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

do $pet$ begin
  alter publication supabase_realtime add table public.bc_notifications;
exception when duplicate_object then null;
when undefined_object then null;
end $pet$;

-- Bootstrap an owner by setting auth.users.raw_app_meta_data.role='owner' using a trusted
-- Supabase service-role/admin action. Never expose a client-side owner bootstrap RPC.
