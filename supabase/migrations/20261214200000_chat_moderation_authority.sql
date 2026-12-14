-- BLOODCHAOS chat, moderation and role authority.
-- No client can create roles or sanctions directly. Bootstrap the first owner
-- by inserting their auth.users UUID as role='owner' with the SQL Editor.

create table if not exists public.bc_admin_roles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null check (role in ('owner','admin','moderator')),
  created_at timestamptz not null default now()
);
alter table public.bc_admin_roles enable row level security;
revoke all on public.bc_admin_roles from public, anon, authenticated;

create table if not exists public.bc_user_sanctions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('account_lock','chat_mute')),
  reason text not null check (char_length(reason) between 1 and 500),
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  expires_at timestamptz,
  revoked_at timestamptz,
  revoked_by uuid references auth.users(id),
  check (expires_at is null or expires_at > created_at)
);
alter table public.user_reports add column if not exists status text not null default 'new';
update public.user_reports set status='new' where status is null;

create index if not exists bc_user_sanctions_active_idx
  on public.bc_user_sanctions(user_id,kind,created_at desc)
  where revoked_at is null;
alter table public.bc_user_sanctions enable row level security;
revoke all on public.bc_user_sanctions from anon, authenticated;

create table if not exists public.bc_chat_rate_limits (
  user_id uuid primary key references auth.users(id) on delete cascade,
  window_started_at timestamptz not null default now(),
  message_count integer not null default 0 check (message_count>=0),
  last_sent_at timestamptz
);
alter table public.bc_chat_rate_limits enable row level security;
revoke all on public.bc_chat_rate_limits from public,anon,authenticated;

create table if not exists public.bc_admin_audit (
  id bigint generated always as identity primary key,
  actor_id uuid references auth.users(id) on delete set null,
  action text not null,
  target_id text,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
alter table public.bc_admin_audit enable row level security;
revoke all on public.bc_admin_audit from anon, authenticated;

create table if not exists public.bc_notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 120),
  body text not null default '' check (char_length(body) <= 2000),
  kind text not null default 'info' check (kind in ('admin','info','reward','warning','update')),
  created_at timestamptz not null default now(),
  read_at timestamptz
);
create index if not exists bc_notifications_user_created_idx
  on public.bc_notifications(user_id,created_at desc);
alter table public.bc_notifications enable row level security;
drop policy if exists "users read own notifications" on public.bc_notifications;
create policy "users read own notifications" on public.bc_notifications
  for select to authenticated using (auth.uid()=user_id);
drop policy if exists "users mark own notifications read" on public.bc_notifications;
create policy "users mark own notifications read" on public.bc_notifications
  for update to authenticated using (auth.uid()=user_id)
  with check (auth.uid()=user_id);
revoke all on public.bc_notifications from anon,authenticated;
grant select on public.bc_notifications to authenticated;
grant update(read_at) on public.bc_notifications to authenticated;

-- Replace legacy admin-center / power-tools RPC definitions with one
-- consistent contract (legacy scripts used 'open'/'resolved' and bigint XP).
do $block$
declare v_constraint record;
begin
  for v_constraint in
    select conname from pg_constraint
    where conrelid='public.user_reports'::regclass
      and contype='c' and pg_get_constraintdef(oid) ilike '%status%'
  loop
    execute format('alter table public.user_reports drop constraint %I',v_constraint.conname);
  end loop;
end
$block$;
update public.user_reports set status=case status when 'open' then 'new' when 'resolved' then 'closed' else status end;
alter table public.user_reports alter column status set default 'new';
alter table public.user_reports add constraint bc_user_reports_status_check
  check (status in ('new','reviewed','closed'));

drop function if exists public.bc_admin_list_players();
drop function if exists public.bc_admin_list_reports();
drop function if exists public.bc_admin_resolve_report(bigint);
drop function if exists public.bc_admin_list_chat();
drop function if exists public.bc_admin_list_direct_messages();
drop function if exists public.bc_admin_delete_chat_message(bigint);
drop function if exists public.bc_admin_delete_direct_message(bigint);
drop function if exists public.bc_admin_clear_chat();
drop function if exists public.bc_admin_clear_direct_messages();
drop function if exists public.bc_admin_adjust_xp(uuid,bigint,text);
drop function if exists public.bc_admin_adjust_xp(uuid,integer,text);

create or replace function public.bc_current_admin_role()
returns text
language sql stable security definer
set search_path = ''
as $fn$
  select r.role from public.bc_admin_roles r where r.user_id=auth.uid()
$fn$;

create or replace function public.bc_user_is_locked(p_user_id uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $fn$
  select exists(
    select 1 from public.bc_user_sanctions s
    where s.user_id=p_user_id and s.kind='account_lock'
      and s.revoked_at is null and (s.expires_at is null or s.expires_at>now())
  )
$fn$;

create or replace function public.bc_user_is_chat_muted(p_user_id uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $fn$
  select exists(
    select 1 from public.bc_user_sanctions s
    where s.user_id=p_user_id and s.kind='chat_mute'
      and s.revoked_at is null and (s.expires_at is null or s.expires_at>now())
  )
$fn$;

create or replace function public.bc_current_user_is_locked()
returns boolean language sql stable security definer set search_path = ''
as $fn$ select public.bc_user_is_locked(auth.uid()) $fn$;

create or replace function public.bc_current_user_is_chat_muted()
returns boolean language sql stable security definer set search_path = ''
as $fn$ select public.bc_user_is_chat_muted(auth.uid()) $fn$;

create or replace function public.bc_my_active_sanction()
returns table(kind text,reason text,expires_at timestamptz)
language sql stable security definer
set search_path = ''
as $fn$
  select s.kind,s.reason,s.expires_at
  from public.bc_user_sanctions s
  where s.user_id=auth.uid() and s.revoked_at is null
    and (s.expires_at is null or s.expires_at>now())
  order by s.created_at desc
$fn$;

create or replace function public.bc_require_admin(p_minimum text default 'moderator')
returns text
language plpgsql stable security definer
set search_path = ''
as $fn$
declare v_role text;
begin
  select r.role into v_role from public.bc_admin_roles r where r.user_id=auth.uid();
  if v_role is null then raise exception 'Недостаточно прав.' using errcode='42501'; end if;
  if p_minimum='owner' and v_role<>'owner' then raise exception 'Требуются права владельца.' using errcode='42501'; end if;
  if p_minimum='admin' and v_role not in ('owner','admin') then raise exception 'Недостаточно прав.' using errcode='42501'; end if;
  if p_minimum='moderator' and v_role not in ('owner','admin','moderator') then raise exception 'Недостаточно прав.' using errcode='42501'; end if;
  return v_role;
end
$fn$;

create or replace function public.bc_admin_write_audit(p_action text,p_target text,p_details jsonb default '{}'::jsonb)
returns void
language sql security definer
set search_path = ''
as $fn$
  insert into public.bc_admin_audit(actor_id,action,target_id,details)
  values(auth.uid(),left(p_action,100),left(p_target,160),coalesce(p_details,'{}'::jsonb))
$fn$;

create or replace function public.bc_admin_set_sanction(p_user_id uuid,p_kind text,p_reason text,p_hours integer)
returns uuid
language plpgsql security definer
set search_path = ''
as $fn$
declare v_id uuid; v_hours integer;
begin
  perform public.bc_require_admin('admin');
  if p_user_id is null or p_user_id=auth.uid() then raise exception 'Нельзя применить ограничение к этому аккаунту.'; end if;
  if exists(select 1 from public.bc_admin_roles r where r.user_id=p_user_id and r.role='owner')
     and coalesce(public.bc_current_admin_role(),'')<>'owner' then
    raise exception 'Только владелец может ограничить другой аккаунт владельца.';
  end if;
  if p_kind is null or p_kind not in ('account_lock','chat_mute') then raise exception 'Неизвестный тип ограничения.'; end if;
  if char_length(trim(coalesce(p_reason,''))) not between 1 and 500 then raise exception 'Укажи причину (до 500 символов).'; end if;
  perform 1 from public.profiles p where p.id=p_user_id for update;
  if not found then raise exception 'Игрок не найден.'; end if;
  if p_hours is null or p_hours<0 or p_hours>87600 then raise exception 'Некорректный срок ограничения.'; end if;
  v_hours:=p_hours;
  insert into public.bc_user_sanctions(user_id,kind,reason,created_by,expires_at,created_at)
  values(p_user_id,p_kind,trim(p_reason),auth.uid(),case when v_hours=0 then null else clock_timestamp()+make_interval(hours=>v_hours) end,clock_timestamp())
  returning id into v_id;
  perform public.bc_admin_write_audit('sanction.create',p_user_id::text,jsonb_build_object('kind',p_kind,'hours',v_hours,'reason',left(trim(p_reason),500)));
  insert into public.bc_notifications(user_id,title,body,kind)
  values(p_user_id,case when p_kind='account_lock' then 'Доступ к аккаунту ограничен' else 'Ограничение чата' end,
    trim(p_reason)||case when v_hours=0 then ' · Без срока.' else ' · Срок: '||v_hours||' ч.' end,'warning');
  return v_id;
end
$fn$;

create or replace function public.bc_admin_revoke_sanction(p_sanction_id uuid)
returns boolean
language plpgsql security definer
set search_path = ''
as $fn$
declare v_target uuid; v_target_role text; v_actor_role text; v_revoked boolean;
begin
  v_actor_role:=public.bc_require_admin('admin');
  select user_id into v_target from public.bc_user_sanctions where id=p_sanction_id and revoked_at is null;
  if v_target is null then return false; end if;
  perform 1 from public.profiles p where p.id=v_target for update;
  select role into v_target_role from public.bc_admin_roles where user_id=v_target;
  if v_target_role='owner' and v_actor_role<>'owner' then raise exception 'Только владелец может снять ограничение с владельца.'; end if;
  update public.bc_user_sanctions set revoked_at=clock_timestamp(),revoked_by=auth.uid()
  where id=p_sanction_id and revoked_at is null;
  v_revoked:=found;
  if not v_revoked then return false; end if;
  perform public.bc_admin_write_audit('sanction.revoke',v_target::text,jsonb_build_object('sanction_id',p_sanction_id));
  insert into public.bc_notifications(user_id,title,body,kind)
  values(v_target,'Ограничение снято','Действовавшее ограничение снято администрацией.','info');
  return true;
end
$fn$;

create or replace function public.bc_admin_list_sanctions()
returns table(id uuid,username text,kind text,reason text,expires_at timestamptz,revoked_at timestamptz,created_at timestamptz)
language plpgsql stable security definer
set search_path = ''
as $fn$
begin
  perform public.bc_require_admin('admin');
  return query select s.id,p.username,s.kind,s.reason,s.expires_at,s.revoked_at,s.created_at
    from public.bc_user_sanctions s join public.profiles p on p.id=s.user_id
    order by s.created_at desc limit 500;
end
$fn$;

create or replace function public.bc_admin_list_players()
returns table(user_id uuid,username text,xp bigint,created_at timestamptz,role text)
language plpgsql stable security definer
set search_path = ''
as $fn$
begin
  perform public.bc_require_admin('moderator');
  return query select p.id,p.username,p.xp::bigint,p.created_at,coalesce(r.role,'player')
    from public.profiles p left join public.bc_admin_roles r on r.user_id=p.id
    order by p.created_at desc limit 500;
end
$fn$;

create or replace function public.bc_admin_list_reports()
returns table(id bigint,reporter_username text,reported_username text,reason text,created_at timestamptz,status text)
language plpgsql stable security definer
set search_path = ''
as $fn$
begin
  perform public.bc_require_admin('moderator');
  return query select r.id,coalesce(a.username,'Удалённый игрок'),coalesce(b.username,'Удалённый игрок'),r.reason,
    r.created_at,coalesce(r.status,'new')
    from public.user_reports r left join public.profiles a on a.id=r.reporter_id
    left join public.profiles b on b.id=r.reported_id
    order by r.created_at desc limit 500;
end
$fn$;

create or replace function public.bc_admin_resolve_report(p_report_id bigint)
returns boolean
language plpgsql security definer
set search_path = ''
as $fn$
declare v_count integer;
begin
  perform public.bc_require_admin('moderator');
  update public.user_reports set status='closed' where id=p_report_id and status<>'closed';
  get diagnostics v_count = row_count;
  perform public.bc_admin_write_audit('report.resolve',p_report_id::text,'{}'::jsonb);
  return v_count>0;
end
$fn$;

create or replace function public.bc_admin_list_chat()
returns table(id bigint,room_id text,username text,content text,created_at timestamptz)
language plpgsql stable security definer
set search_path = ''
as $fn$
begin
  perform public.bc_require_admin('admin');
  return query select m.id,m.room_id,m.username,m.content,m.created_at
    from public.chat_messages m order by m.created_at desc limit 500;
end
$fn$;

create or replace function public.bc_admin_list_direct_messages()
returns table(id bigint,sender_username text,recipient_username text,content text,created_at timestamptz)
language plpgsql stable security definer
set search_path = ''
as $fn$
begin
  perform public.bc_require_admin('admin');
  return query select m.id,coalesce(a.username,'Игрок'),coalesce(b.username,'Игрок'),m.content,m.created_at
    from public.direct_messages m left join public.profiles a on a.id=m.sender_id
    left join public.profiles b on b.id=m.recipient_id
    order by m.created_at desc limit 500;
end
$fn$;

create or replace function public.bc_admin_list_audit()
returns table(actor_username text,action text,target_id text,details jsonb,created_at timestamptz)
language plpgsql stable security definer
set search_path = ''
as $fn$
begin
  perform public.bc_require_admin('admin');
  return query select coalesce(p.username,'Система'),a.action,a.target_id,a.details,a.created_at
    from public.bc_admin_audit a left join public.profiles p on p.id=a.actor_id
    order by a.created_at desc limit 500;
end
$fn$;

create or replace function public.bc_admin_adjust_xp(p_user_id uuid,p_amount bigint,p_mode text)
returns bigint
language plpgsql security definer
set search_path = ''
as $fn$
declare v_xp bigint;
begin
  perform public.bc_require_admin('admin');
  if p_amount is null or p_amount<0 or p_amount>1000000000 then raise exception 'Некорректное количество XP.'; end if;
  if p_mode is null or p_mode not in ('add','subtract','set') then raise exception 'Неизвестный режим изменения XP.'; end if;
  update public.profiles set xp=case p_mode
    when 'add' then least(2147483647::bigint,xp::bigint+p_amount)
    when 'subtract' then greatest(0::bigint,xp::bigint-p_amount)
    else p_amount end
    where id=p_user_id returning xp into v_xp;
  if v_xp is null then raise exception 'Игрок не найден.'; end if;
  perform public.bc_admin_write_audit('profile.xp.'||p_mode,p_user_id::text,jsonb_build_object('amount',p_amount));
  return v_xp;
end
$fn$;

create or replace function public.bc_admin_set_role(p_user_id uuid,p_role text)
returns boolean
language plpgsql security definer
set search_path = ''
as $fn$
begin
  perform public.bc_require_admin('owner');
  if p_user_id is null or p_user_id=auth.uid() then raise exception 'Нельзя изменить собственную роль.'; end if;
  if not exists(select 1 from auth.users u where u.id=p_user_id) then raise exception 'Аккаунт не найден.'; end if;
  if exists(select 1 from public.bc_admin_roles r where r.user_id=p_user_id and r.role='owner') then raise exception 'Роль владельца нельзя изменить из панели.'; end if;
  if p_role='player' then
    delete from public.bc_admin_roles where user_id=p_user_id and role<>'owner';
  elsif p_role in ('admin','moderator') then
    insert into public.bc_admin_roles(user_id,role) values(p_user_id,p_role)
      on conflict(user_id) do update set role=excluded.role where public.bc_admin_roles.role<>'owner';
  else raise exception 'Недопустимая роль.'; end if;
  perform public.bc_admin_write_audit('role.set',p_user_id::text,jsonb_build_object('role',p_role));
  return true;
end
$fn$;

create or replace function public.bc_admin_delete_chat_message(p_message_id bigint)
returns boolean
language plpgsql security definer
set search_path = ''
as $fn$
declare v_deleted boolean;
begin
  perform public.bc_require_admin('admin');
  delete from public.chat_messages where id=p_message_id;
  v_deleted:=found;
  perform public.bc_admin_write_audit('chat.delete',p_message_id::text,'{}'::jsonb);
  return v_deleted;
end
$fn$;

create or replace function public.bc_admin_delete_direct_message(p_message_id bigint)
returns boolean
language plpgsql security definer
set search_path = ''
as $fn$
declare v_deleted boolean;
begin
  perform public.bc_require_admin('admin');
  delete from public.direct_messages where id=p_message_id;
  v_deleted:=found;
  perform public.bc_admin_write_audit('dm.delete',p_message_id::text,'{}'::jsonb);
  return v_deleted;
end
$fn$;

create or replace function public.bc_admin_clear_chat()
returns bigint
language plpgsql security definer
set search_path = ''
as $fn$
declare v_count bigint;
begin
  perform public.bc_require_admin('admin');
  delete from public.chat_messages;
  get diagnostics v_count = row_count;
  perform public.bc_admin_write_audit('chat.clear',null,jsonb_build_object('deleted',v_count));
  return v_count;
end
$fn$;

create or replace function public.bc_admin_clear_direct_messages()
returns bigint
language plpgsql security definer
set search_path = ''
as $fn$
declare v_count bigint;
begin
  perform public.bc_require_admin('admin');
  delete from public.direct_messages;
  get diagnostics v_count = row_count;
  perform public.bc_admin_write_audit('dm.clear',null,jsonb_build_object('deleted',v_count));
  return v_count;
end
$fn$;

create or replace function public.bc_admin_send_notification(p_user_id uuid,p_title text,p_body text,p_kind text)
returns integer
language plpgsql security definer
set search_path = ''
as $fn$
declare v_count integer;
begin
  perform public.bc_require_admin('admin');
  if char_length(trim(coalesce(p_title,''))) not between 1 and 120 then raise exception 'Заголовок: 1–120 символов.'; end if;
  if char_length(coalesce(p_body,''))>2000 then raise exception 'Текст уведомления слишком длинный.'; end if;
  if p_kind is null or p_kind not in ('admin','info','reward','warning','update') then raise exception 'Неизвестный тип уведомления.'; end if;
  if p_user_id is null then
    insert into public.bc_notifications(user_id,title,body,kind)
      select id,trim(p_title),coalesce(p_body,''),p_kind from public.profiles;
    get diagnostics v_count = row_count;
  else
    insert into public.bc_notifications(user_id,title,body,kind)
      select id,trim(p_title),coalesce(p_body,''),p_kind from public.profiles where id=p_user_id;
    get diagnostics v_count = row_count;
  end if;
  perform public.bc_admin_write_audit('notification.send',coalesce(p_user_id::text,'all'),jsonb_build_object('kind',p_kind,'count',v_count));
  return v_count;
end
$fn$;

create or replace function public.bc_enforce_chat_access()
returns trigger
language plpgsql security definer
set search_path = ''
as $fn$
declare v_sender uuid; v_rate_user uuid;
begin
  if tg_table_name='chat_messages' then v_sender:=new.user_id; else v_sender:=new.sender_id; end if;
  if public.bc_user_is_locked(v_sender) then raise exception 'Аккаунт ограничен.' using errcode='42501'; end if;
  if public.bc_user_is_chat_muted(v_sender) then raise exception 'Чат временно недоступен для этого аккаунта.' using errcode='42501'; end if;
  insert into public.bc_chat_rate_limits(user_id,window_started_at,message_count,last_sent_at)
  values(v_sender,now(),1,now())
  on conflict(user_id) do update set
    window_started_at=case when public.bc_chat_rate_limits.window_started_at<now()-interval '1 minute' then now() else public.bc_chat_rate_limits.window_started_at end,
    message_count=case when public.bc_chat_rate_limits.window_started_at<now()-interval '1 minute' then 1 else public.bc_chat_rate_limits.message_count+1 end,
    last_sent_at=now()
  where (public.bc_chat_rate_limits.last_sent_at is null or public.bc_chat_rate_limits.last_sent_at<=now()-interval '2 seconds')
    and (public.bc_chat_rate_limits.window_started_at<now()-interval '1 minute' or public.bc_chat_rate_limits.message_count<8)
  returning user_id into v_rate_user;
  if v_rate_user is null then raise exception 'Слишком часто. Подожди немного перед следующим сообщением.' using errcode='P0001'; end if;
  if tg_table_name='direct_messages' then
    if public.bc_user_is_locked(new.recipient_id) then raise exception 'Получатель временно недоступен.' using errcode='42501'; end if;
    if exists(select 1 from public.user_blocks b where (b.blocker_id=new.sender_id and b.blocked_id=new.recipient_id) or (b.blocker_id=new.recipient_id and b.blocked_id=new.sender_id)) then
      raise exception 'Личные сообщения между этими игроками отключены.' using errcode='42501';
    end if;
  end if;
  return new;
end
$fn$;

drop trigger if exists bc_enforce_chat_access_global on public.chat_messages;
create trigger bc_enforce_chat_access_global before insert on public.chat_messages
for each row execute function public.bc_enforce_chat_access();
drop trigger if exists bc_enforce_chat_access_dm on public.direct_messages;
create trigger bc_enforce_chat_access_dm before insert on public.direct_messages
for each row execute function public.bc_enforce_chat_access();

-- Restrictive policies are ANDed with any older permissive policies, including
-- policies created by earlier setup scripts.
drop policy if exists "bc account lock read chat" on public.chat_messages;
create policy "bc account lock read chat" on public.chat_messages as restrictive
for select to authenticated using (not public.bc_current_user_is_locked());
drop policy if exists "bc sanction insert chat" on public.chat_messages;
create policy "bc sanction insert chat" on public.chat_messages as restrictive
for insert to authenticated with check (
  auth.uid()=user_id and not public.bc_current_user_is_locked()
  and not public.bc_current_user_is_chat_muted()
);
drop policy if exists "bc account lock read dm" on public.direct_messages;
create policy "bc account lock read dm" on public.direct_messages as restrictive
for select to authenticated using (not public.bc_current_user_is_locked());
drop policy if exists "bc sanction insert dm" on public.direct_messages;
create policy "bc sanction insert dm" on public.direct_messages as restrictive
for insert to authenticated with check (
  auth.uid()=sender_id and not public.bc_current_user_is_locked()
  and not public.bc_current_user_is_chat_muted()
);

-- A locked account cannot enumerate the online directory or profile data.
drop policy if exists "bc account lock read profiles" on public.profiles;
create policy "bc account lock read profiles" on public.profiles as restrictive
for select to authenticated using (not public.bc_current_user_is_locked() or id=auth.uid());

revoke all on function public.bc_current_admin_role() from public,anon;
revoke all on function public.bc_user_is_locked(uuid) from public,anon,authenticated;
revoke all on function public.bc_user_is_chat_muted(uuid) from public,anon,authenticated;
revoke all on function public.bc_current_user_is_locked() from public,anon;
revoke all on function public.bc_current_user_is_chat_muted() from public,anon;
grant execute on function public.bc_current_user_is_locked() to authenticated;
grant execute on function public.bc_current_user_is_chat_muted() to authenticated;
revoke all on function public.bc_my_active_sanction() from public,anon;
revoke all on function public.bc_require_admin(text) from public,anon,authenticated;
revoke all on function public.bc_admin_write_audit(text,text,jsonb) from public,anon,authenticated;
grant execute on function public.bc_current_admin_role() to authenticated;
grant execute on function public.bc_my_active_sanction() to authenticated;

revoke all on function public.bc_admin_set_sanction(uuid,text,text,integer) from public,anon;
revoke all on function public.bc_admin_revoke_sanction(uuid) from public,anon;
revoke all on function public.bc_admin_list_sanctions() from public,anon;
revoke all on function public.bc_admin_list_players() from public,anon;
revoke all on function public.bc_admin_list_reports() from public,anon;
revoke all on function public.bc_admin_resolve_report(bigint) from public,anon;
revoke all on function public.bc_admin_list_chat() from public,anon;
revoke all on function public.bc_admin_list_direct_messages() from public,anon;
revoke all on function public.bc_admin_list_audit() from public,anon;
revoke all on function public.bc_admin_adjust_xp(uuid,bigint,text) from public,anon;
revoke all on function public.bc_admin_set_role(uuid,text) from public,anon;
revoke all on function public.bc_admin_delete_chat_message(bigint) from public,anon;
revoke all on function public.bc_admin_delete_direct_message(bigint) from public,anon;
revoke all on function public.bc_admin_clear_chat() from public,anon;
revoke all on function public.bc_admin_clear_direct_messages() from public,anon;
revoke all on function public.bc_admin_send_notification(uuid,text,text,text) from public,anon;
grant execute on function public.bc_admin_set_sanction(uuid,text,text,integer) to authenticated;
grant execute on function public.bc_admin_revoke_sanction(uuid) to authenticated;
grant execute on function public.bc_admin_list_sanctions() to authenticated;
grant execute on function public.bc_admin_list_players() to authenticated;
grant execute on function public.bc_admin_list_reports() to authenticated;
grant execute on function public.bc_admin_resolve_report(bigint) to authenticated;
grant execute on function public.bc_admin_list_chat() to authenticated;
grant execute on function public.bc_admin_list_direct_messages() to authenticated;
grant execute on function public.bc_admin_list_audit() to authenticated;
grant execute on function public.bc_admin_adjust_xp(uuid,bigint,text) to authenticated;
grant execute on function public.bc_admin_set_role(uuid,text) to authenticated;
grant execute on function public.bc_admin_delete_chat_message(bigint) to authenticated;
grant execute on function public.bc_admin_delete_direct_message(bigint) to authenticated;
grant execute on function public.bc_admin_clear_chat() to authenticated;
grant execute on function public.bc_admin_clear_direct_messages() to authenticated;
grant execute on function public.bc_admin_send_notification(uuid,text,text,text) to authenticated;

do $publication$
begin
  alter publication supabase_realtime add table public.bc_notifications;
exception when duplicate_object then null;
when undefined_object then null;
end
$publication$;

-- One-time owner bootstrap (run manually after migration with the real auth.users UUID):
-- insert into public.bc_admin_roles(user_id,role)
-- values ('00000000-0000-0000-0000-000000000000'::uuid,'owner')
-- on conflict(user_id) do update set role='owner';
