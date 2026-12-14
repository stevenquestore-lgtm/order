-- BLOODCHAOS account access, moderation, roles, reports and admin operations.
-- The first owner must be provisioned manually by a trusted project owner:
-- insert into public.bc_admin_roles(user_id, role) values ('AUTH_USER_UUID', 'owner');
-- Never expose service-role credentials to the client.

create table if not exists public.bc_admin_roles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null check (role in ('owner','admin','moderator')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  granted_by uuid references auth.users(id) on delete set null
);

create table if not exists public.bc_sanctions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('account_lock','chat_mute')),
  reason text not null check (char_length(reason) between 1 and 500),
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  expires_at timestamptz,
  revoked_at timestamptz,
  revoked_by uuid references auth.users(id) on delete set null,
  check (expires_at is null or expires_at > created_at)
);
create index if not exists bc_sanctions_active_user_idx
  on public.bc_sanctions(user_id, kind, expires_at)
  where revoked_at is null;

create table if not exists public.bc_admin_audit (
  id bigint generated always as identity primary key,
  actor_id uuid references auth.users(id) on delete set null,
  action text not null,
  target_id text,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists bc_admin_audit_created_idx
  on public.bc_admin_audit(created_at desc);

create table if not exists public.bc_notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 120),
  body text not null default '' check (char_length(body) <= 2000),
  kind text not null default 'info' check (kind in ('admin','info','reward','warning','update')),
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists bc_notifications_user_created_idx
  on public.bc_notifications(user_id, created_at desc);

alter table public.user_reports
  add column if not exists status text not null default 'new';
do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.user_reports'::regclass
      and conname = 'user_reports_status_check'
  ) then
    alter table public.user_reports
      add constraint user_reports_status_check
      check (status in ('new','reviewed','closed'));
  end if;
end
$$;

create or replace function public.bc_chat_rate_guard()
returns trigger language plpgsql security definer
set search_path = ''
as $$
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('bc-chat:'||new.user_id::text,0));
  if exists (
    select 1 from public.chat_messages m
    where m.user_id=new.user_id
      and m.created_at > pg_catalog.now()-interval '2 seconds'
  ) then
    raise exception 'Слишком часто отправляешь сообщения. Подожди пару секунд.';
  end if;
  return new;
end;
$$;

create or replace function public.bc_dm_rate_guard()
returns trigger language plpgsql security definer
set search_path = ''
as $$
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('bc-dm:'||new.sender_id::text,0));
  if exists (
    select 1 from public.direct_messages m
    where m.sender_id=new.sender_id
      and m.created_at > pg_catalog.now()-interval '1 second'
  ) then
    raise exception 'Слишком часто отправляешь личные сообщения.';
  end if;
  return new;
end;
$$;

create or replace function public.bc_report_rate_guard()
returns trigger language plpgsql security definer
set search_path = ''
as $$
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('bc-report-user:'||new.reporter_id::text,0));
  if exists (
    select 1 from public.user_reports r
    where r.reporter_id=new.reporter_id
      and r.created_at > pg_catalog.now()-interval '30 seconds'
  ) then
    raise exception 'Слишком часто отправляешь жалобы. Подожди 30 секунд.';
  end if;
  if exists (
    select 1 from public.user_reports r
    where r.reporter_id=new.reporter_id and r.reported_id=new.reported_id
      and r.created_at > pg_catalog.now()-interval '10 minutes'
  ) then
    raise exception 'На этого игрока уже отправлена недавняя жалоба. Дождись ответа модерации.';
  end if;
  return new;
end;
$$;

drop trigger if exists bc_chat_rate_guard_trigger on public.chat_messages;
create trigger bc_chat_rate_guard_trigger
  before insert on public.chat_messages
  for each row execute function public.bc_chat_rate_guard();
drop trigger if exists bc_dm_rate_guard_trigger on public.direct_messages;
create trigger bc_dm_rate_guard_trigger
  before insert on public.direct_messages
  for each row execute function public.bc_dm_rate_guard();
drop trigger if exists bc_report_rate_guard_trigger on public.user_reports;
create trigger bc_report_rate_guard_trigger
  before insert on public.user_reports
  for each row execute function public.bc_report_rate_guard();

revoke all on function public.bc_chat_rate_guard() from public, anon, authenticated;
revoke all on function public.bc_dm_rate_guard() from public, anon, authenticated;
revoke all on function public.bc_report_rate_guard() from public, anon, authenticated;

alter table public.bc_admin_roles enable row level security;
alter table public.bc_sanctions enable row level security;
alter table public.bc_admin_audit enable row level security;
alter table public.bc_notifications enable row level security;

revoke all on public.bc_admin_roles, public.bc_sanctions, public.bc_admin_audit from public, anon, authenticated;
revoke all on public.bc_notifications from public, anon, authenticated;
grant select on public.bc_notifications to authenticated;
grant update(read_at) on public.bc_notifications to authenticated;

drop policy if exists "bc_notifications_read_own" on public.bc_notifications;
create policy "bc_notifications_read_own"
  on public.bc_notifications for select to authenticated
  using (auth.uid() = user_id);
drop policy if exists "bc_notifications_mark_own_read" on public.bc_notifications;
create policy "bc_notifications_mark_own_read"
  on public.bc_notifications for update to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- Keep profile identity editable, but never let a client write XP or other profile fields.
revoke update on public.profiles from public, anon, authenticated;
grant update(username) on public.profiles to authenticated;

create or replace function public.bc_user_has_active_sanction(p_user_id uuid, p_kind text)
returns boolean
language plpgsql stable security definer
set search_path = ''
as $$
begin
  if p_user_id is distinct from auth.uid() then
    perform public.bc_require_admin('admin');
  end if;
  return exists (
    select 1
    from public.bc_sanctions s
    where s.user_id = p_user_id
      and s.kind = p_kind
      and s.revoked_at is null
      and (s.expires_at is null or s.expires_at > pg_catalog.now())
  );
end;
$$;

create or replace function public.bc_users_have_block(p_user_a uuid, p_user_b uuid)
returns boolean
language plpgsql stable security definer
set search_path = ''
as $$
begin
  -- RLS may evaluate this predicate for unrelated rows; hide those rows
  -- instead of raising and aborting the whole conversation query.
  if auth.uid() is null or (auth.uid() <> p_user_a and auth.uid() <> p_user_b) then
    return true;
  end if;
  return exists (
    select 1 from public.user_blocks b
    where (b.blocker_id=p_user_a and b.blocked_id=p_user_b)
       or (b.blocker_id=p_user_b and b.blocked_id=p_user_a)
  );
end;
$$;

create or replace function public.bc_my_active_sanction()
returns table(id uuid, kind text, reason text, expires_at timestamptz)
language sql stable security definer
set search_path = ''
as $$
  select s.id, s.kind, s.reason, s.expires_at
  from public.bc_sanctions s
  where s.user_id = auth.uid()
    and s.revoked_at is null
    and (s.expires_at is null or s.expires_at > pg_catalog.now())
  order by s.created_at desc;
$$;

create or replace function public.bc_require_active_account()
returns void
language plpgsql stable security definer
set search_path = ''
as $$
declare v_user uuid := auth.uid();
begin
  if v_user is null then raise exception 'Authentication required' using errcode = '28000'; end if;
  if exists (
    select 1 from public.bc_sanctions s
    where s.user_id=v_user and s.kind='account_lock'
      and s.revoked_at is null
      and (s.expires_at is null or s.expires_at > pg_catalog.now())
  ) then
    raise exception 'Account access restricted' using errcode = '42501';
  end if;
end;
$$;

create or replace function public.bc_current_admin_role()
returns text
language sql stable security definer
set search_path = ''
as $$
  select r.role from public.bc_admin_roles r
  where r.user_id = auth.uid()
    and not public.bc_user_has_active_sanction(auth.uid(),'account_lock');
$$;

create or replace function public.bc_require_admin(p_min_role text default 'moderator')
returns text
language plpgsql stable security definer
set search_path = ''
as $$
declare
  v_role text;
  v_level integer;
  v_required integer;
begin
  if auth.uid() is null then raise exception 'Authentication required' using errcode = '28000'; end if;
  perform public.bc_require_active_account();
  select r.role into v_role from public.bc_admin_roles r where r.user_id = auth.uid();
  v_level := case v_role when 'owner' then 3 when 'admin' then 2 when 'moderator' then 1 else 0 end;
  v_required := case p_min_role when 'moderator' then 1 when 'admin' then 2 when 'owner' then 3 else 99 end;
  if v_level < v_required then raise exception 'Insufficient privileges' using errcode = '42501'; end if;
  return v_role;
end;
$$;

create or replace function public.bc_write_admin_audit(p_action text, p_target_id text, p_details jsonb default '{}'::jsonb)
returns void
language plpgsql security definer
set search_path = ''
as $$
begin
  insert into public.bc_admin_audit(actor_id, action, target_id, details)
  values (auth.uid(), left(p_action,100), left(p_target_id,200), coalesce(p_details,'{}'::jsonb));
end;
$$;

create or replace function public.bc_admin_list_players()
returns table(user_id uuid, username text, xp bigint, role text, created_at timestamptz)
language plpgsql stable security definer
set search_path = ''
as $$
begin
  perform public.bc_require_admin('moderator');
  return query
    select p.id, p.username, p.xp::bigint,
           coalesce(r.role,'player'), p.created_at
    from public.profiles p
    left join public.bc_admin_roles r on r.user_id=p.id
    order by p.created_at desc
    limit 500;
end;
$$;

create or replace function public.bc_admin_list_reports()
returns table(id bigint, reporter_username text, reported_username text, reason text, status text, created_at timestamptz)
language plpgsql stable security definer
set search_path = ''
as $$
begin
  perform public.bc_require_admin('moderator');
  return query
    select r.id, coalesce(a.username,'Игрок'), coalesce(b.username,'Игрок'),
           r.reason, r.status, r.created_at
    from public.user_reports r
    left join public.profiles a on a.id=r.reporter_id
    left join public.profiles b on b.id=r.reported_id
    order by r.created_at desc
    limit 500;
end;
$$;

create or replace function public.bc_admin_list_chat()
returns table(id bigint, username text, room_id text, content text, created_at timestamptz)
language plpgsql stable security definer
set search_path = ''
as $$
begin
  perform public.bc_require_admin('admin');
  return query
    select m.id, m.username, m.room_id, m.content, m.created_at
    from public.chat_messages m order by m.created_at desc limit 500;
end;
$$;

create or replace function public.bc_admin_list_direct_messages()
returns table(id bigint, sender_username text, recipient_username text, content text, created_at timestamptz)
language plpgsql stable security definer
set search_path = ''
as $$
begin
  perform public.bc_require_admin('admin');
  return query
    select m.id, coalesce(a.username,'Игрок'), coalesce(b.username,'Игрок'), m.content, m.created_at
    from public.direct_messages m
    left join public.profiles a on a.id=m.sender_id
    left join public.profiles b on b.id=m.recipient_id
    order by m.created_at desc limit 500;
end;
$$;

create or replace function public.bc_admin_list_sanctions()
returns table(id uuid, username text, kind text, reason text, revoked_at timestamptz, expires_at timestamptz, created_at timestamptz)
language plpgsql stable security definer
set search_path = ''
as $$
begin
  perform public.bc_require_admin('admin');
  return query
    select s.id, coalesce(p.username,'Игрок'), s.kind, s.reason, s.revoked_at, s.expires_at, s.created_at
    from public.bc_sanctions s
    left join public.profiles p on p.id=s.user_id
    order by s.created_at desc limit 500;
end;
$$;

create or replace function public.bc_admin_list_audit()
returns table(actor_username text, action text, target_id text, details jsonb, created_at timestamptz)
language plpgsql stable security definer
set search_path = ''
as $$
begin
  perform public.bc_require_admin('admin');
  return query
    select coalesce(p.username,'Система'), a.action, a.target_id, a.details, a.created_at
    from public.bc_admin_audit a
    left join public.profiles p on p.id=a.actor_id
    order by a.created_at desc limit 500;
end;
$$;

create or replace function public.bc_admin_set_role(p_user_id uuid, p_role text)
returns void
language plpgsql security definer
set search_path = ''
as $$
begin
  perform public.bc_require_admin('owner');
  if p_user_id is null or p_role is null or p_role not in ('player','moderator','admin') then
    raise exception 'Invalid role assignment';
  end if;
  if exists(select 1 from public.bc_admin_roles r where r.user_id=p_user_id and r.role='owner') then
    raise exception 'Owner role can only be changed through trusted database administration';
  end if;
  if p_role='player' then
    delete from public.bc_admin_roles where user_id=p_user_id;
  else
    insert into public.bc_admin_roles(user_id,role,granted_by)
    values(p_user_id,p_role,auth.uid())
    on conflict(user_id) do update
      set role=excluded.role, updated_at=pg_catalog.now(), granted_by=auth.uid();
  end if;
  perform public.bc_write_admin_audit('role_changed',p_user_id::text,jsonb_build_object('role',p_role));
end;
$$;

create or replace function public.bc_admin_adjust_xp(p_user_id uuid, p_amount bigint, p_mode text)
returns bigint
language plpgsql security definer
set search_path = ''
as $$
declare v_current bigint; v_next bigint;
begin
  perform public.bc_require_admin('admin');
  if p_user_id is null or p_amount is null or p_amount < 0 or p_amount > 1000000000
     or p_mode is null or p_mode not in ('add','subtract','set') then
    raise exception 'Invalid XP adjustment';
  end if;
  select p.xp::bigint into v_current from public.profiles p where p.id=p_user_id for update;
  if not found then raise exception 'Player not found'; end if;
  v_next := case p_mode
    when 'add' then least(2147483647::bigint,v_current+p_amount)
    when 'subtract' then greatest(0::bigint,v_current-p_amount)
    else least(2147483647::bigint,p_amount)
  end;
  update public.profiles set xp=v_next where id=p_user_id;
  perform public.bc_write_admin_audit('xp_'||p_mode,p_user_id::text,jsonb_build_object('before',v_current,'after',v_next));
  return v_next;
end;
$$;

create or replace function public.bc_admin_resolve_report(p_report_id bigint)
returns void
language plpgsql security definer
set search_path = ''
as $$
begin
  perform public.bc_require_admin('moderator');
  update public.user_reports set status='closed' where id=p_report_id;
  if not found then raise exception 'Report not found'; end if;
  perform public.bc_write_admin_audit('report_closed',p_report_id::text,'{}'::jsonb);
end;
$$;

create or replace function public.bc_admin_delete_chat_message(p_message_id bigint)
returns void
language plpgsql security definer
set search_path = ''
as $$
begin
  perform public.bc_require_admin('admin');
  delete from public.chat_messages where id=p_message_id;
  if not found then raise exception 'Message not found'; end if;
  perform public.bc_write_admin_audit('chat_message_deleted',p_message_id::text,'{}'::jsonb);
end;
$$;

create or replace function public.bc_admin_delete_direct_message(p_message_id bigint)
returns void
language plpgsql security definer
set search_path = ''
as $$
begin
  perform public.bc_require_admin('admin');
  delete from public.direct_messages where id=p_message_id;
  if not found then raise exception 'Message not found'; end if;
  perform public.bc_write_admin_audit('direct_message_deleted',p_message_id::text,'{}'::jsonb);
end;
$$;


create or replace function public.bc_admin_set_sanction(p_user_id uuid, p_kind text, p_reason text, p_hours integer)
returns uuid
language plpgsql security definer
set search_path = ''
as $$
declare v_id uuid; v_actor_role text; v_target_role text;
begin
  v_actor_role := public.bc_require_admin('admin');
  if p_user_id is null or p_kind is null or p_kind not in ('account_lock','chat_mute')
     or p_reason is null or pg_catalog.char_length(pg_catalog.btrim(p_reason)) not between 1 and 500
     or p_hours is null or p_hours < 0 or p_hours > 8760 then
    raise exception 'Invalid sanction';
  end if;
  select r.role into v_target_role from public.bc_admin_roles r where r.user_id=p_user_id;
  if v_target_role='owner' or (v_target_role='admin' and v_actor_role<>'owner') then
    raise exception 'Only an owner may sanction another administrator';
  end if;
  if p_user_id=auth.uid() then raise exception 'You cannot sanction your own account'; end if;
  insert into public.bc_sanctions(user_id,kind,reason,created_by,expires_at)
  values(p_user_id,p_kind,pg_catalog.btrim(p_reason),auth.uid(),
    case when p_hours=0 then null else pg_catalog.now()+pg_catalog.make_interval(hours=>p_hours) end)
  returning id into v_id;
  perform public.bc_write_admin_audit('sanction_created',p_user_id::text,
    jsonb_build_object('sanction_id',v_id,'kind',p_kind,'hours',p_hours));
  return v_id;
end;
$$;

create or replace function public.bc_admin_revoke_sanction(p_sanction_id uuid)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_user_id uuid;
  v_created_by uuid;
  v_actor_role text;
  v_target_role text;
  v_creator_role text;
begin
  v_actor_role := public.bc_require_admin('admin');
  select s.user_id, s.created_by into v_user_id, v_created_by
  from public.bc_sanctions s
  where s.id=p_sanction_id and s.revoked_at is null
  for update;
  if not found then raise exception 'Active sanction not found'; end if;

  select r.role into v_target_role
  from public.bc_admin_roles r where r.user_id=v_user_id;
  select r.role into v_creator_role
  from public.bc_admin_roles r where r.user_id=v_created_by;

  if v_actor_role<>'owner'
     and (v_target_role in ('owner','admin') or v_creator_role='owner') then
    raise exception 'Only an owner may revoke this sanction';
  end if;

  update public.bc_sanctions
    set revoked_at=pg_catalog.now(), revoked_by=auth.uid()
    where id=p_sanction_id and revoked_at is null;
  perform public.bc_write_admin_audit('sanction_revoked',v_user_id::text,
    jsonb_build_object('sanction_id',p_sanction_id));
end;
$$;

create or replace function public.bc_admin_clear_chat()
returns bigint
language plpgsql security definer
set search_path = ''
as $$
declare v_count bigint;
begin
  perform public.bc_require_admin('admin');
  delete from public.chat_messages;
  get diagnostics v_count = row_count;
  perform public.bc_write_admin_audit('chat_cleared',null,jsonb_build_object('deleted',v_count));
  return v_count;
end;
$$;

create or replace function public.bc_admin_clear_direct_messages()
returns bigint
language plpgsql security definer
set search_path = ''
as $$
declare v_count bigint;
begin
  perform public.bc_require_admin('admin');
  delete from public.direct_messages;
  get diagnostics v_count = row_count;
  perform public.bc_write_admin_audit('direct_messages_cleared',null,jsonb_build_object('deleted',v_count));
  return v_count;
end;
$$;

create or replace function public.bc_admin_send_notification(p_user_id uuid, p_title text, p_body text, p_kind text)
returns integer
language plpgsql security definer
set search_path = ''
as $$
declare v_count integer;
begin
  perform public.bc_require_admin('admin');
  if p_title is null or pg_catalog.char_length(pg_catalog.btrim(p_title)) not between 1 and 120
     or pg_catalog.char_length(coalesce(p_body,'')) > 2000
     or p_kind is null or p_kind not in ('admin','info','reward','warning','update') then
    raise exception 'Invalid notification';
  end if;
  if p_user_id is not null and not exists(select 1 from public.profiles p where p.id=p_user_id) then
    raise exception 'Player not found';
  end if;
  insert into public.bc_notifications(user_id,title,body,kind)
  select p.id,pg_catalog.btrim(p_title),coalesce(p_body,''),p_kind
  from public.profiles p
  where p_user_id is null or p.id=p_user_id;
  get diagnostics v_count = row_count;
  perform public.bc_write_admin_audit('notification_sent',
    coalesce(p_user_id::text,'all'),
    jsonb_build_object('kind',p_kind,'recipients',v_count));
  return v_count;
end;
$$;

-- Locked accounts cannot enumerate profiles through direct REST calls.
drop policy if exists "profiles readable by authenticated" on public.profiles;
drop policy if exists "profiles readable by active authenticated" on public.profiles;
create policy "profiles readable by active authenticated"
  on public.profiles for select to authenticated
  using (not public.bc_user_has_active_sanction(auth.uid(),'account_lock'));

-- Server-side access rules. Client-provided user IDs and role labels are never trusted.
drop policy if exists "authenticated read general chat" on public.chat_messages;
drop policy if exists "authenticated send general chat" on public.chat_messages;
drop policy if exists "authenticated can read chat" on public.chat_messages;
drop policy if exists "players can send chat as themselves" on public.chat_messages;
drop policy if exists "bc_chat_read_allowed" on public.chat_messages;
drop policy if exists "bc_chat_insert_allowed" on public.chat_messages;
create policy "bc_chat_read_allowed" on public.chat_messages
  for select to authenticated
  using (not public.bc_user_has_active_sanction(auth.uid(),'account_lock'));
create policy "bc_chat_insert_allowed" on public.chat_messages
  for insert to authenticated
  with check (
    auth.uid()=user_id
    and room_id in ('general','squad','trade','recruit')
    and pg_catalog.char_length(content) between 1 and 1000
    and username=(select p.username from public.profiles p where p.id=auth.uid())
    and not public.bc_user_has_active_sanction(auth.uid(),'account_lock')
    and not public.bc_user_has_active_sanction(auth.uid(),'chat_mute')
    and created_at between pg_catalog.now()-interval '1 minute' and pg_catalog.now()+interval '1 minute'
  );

drop policy if exists "participants read direct messages" on public.direct_messages;
drop policy if exists "participants can read direct messages" on public.direct_messages;
drop policy if exists "send direct messages" on public.direct_messages;
drop policy if exists "senders can create direct messages" on public.direct_messages;
drop policy if exists "bc_dm_read_allowed" on public.direct_messages;
drop policy if exists "bc_dm_insert_allowed" on public.direct_messages;
create policy "bc_dm_read_allowed" on public.direct_messages
  for select to authenticated
  using (
    (auth.uid()=sender_id or auth.uid()=recipient_id)
    and not public.bc_user_has_active_sanction(auth.uid(),'account_lock')
    and not public.bc_users_have_block(sender_id,recipient_id)
  );
create policy "bc_dm_insert_allowed" on public.direct_messages
  for insert to authenticated
  with check (
    auth.uid()=sender_id
    and not public.bc_user_has_active_sanction(auth.uid(),'account_lock')
    and not public.bc_user_has_active_sanction(auth.uid(),'chat_mute')
    and not public.bc_users_have_block(sender_id,recipient_id)
    and pg_catalog.char_length(content) between 1 and 1000
    and created_at between pg_catalog.now()-interval '1 minute' and pg_catalog.now()+interval '1 minute'
  );

drop policy if exists "users create own blocks" on public.user_blocks;
drop policy if exists "users read own blocks" on public.user_blocks;
drop policy if exists "players can see block relationships involving them" on public.user_blocks;
drop policy if exists "players manage own blocks" on public.user_blocks;
drop policy if exists "bc_user_blocks_manage_own" on public.user_blocks;
create policy "bc_user_blocks_manage_own" on public.user_blocks
  for all to authenticated
  using (auth.uid()=blocker_id and not public.bc_user_has_active_sanction(auth.uid(),'account_lock'))
  with check (auth.uid()=blocker_id and blocker_id<>blocked_id
    and not public.bc_user_has_active_sanction(auth.uid(),'account_lock'));

drop policy if exists "users submit reports" on public.user_reports;
drop policy if exists "players can submit reports" on public.user_reports;
drop policy if exists "bc_reports_insert_own" on public.user_reports;
create policy "bc_reports_insert_own" on public.user_reports
  for insert to authenticated
  with check (auth.uid()=reporter_id and reporter_id<>reported_id
    and not public.bc_user_has_active_sanction(auth.uid(),'account_lock')
    and pg_catalog.char_length(reason) between 1 and 500);
drop policy if exists "users read own reports" on public.user_reports;
drop policy if exists "bc_reports_read_own" on public.user_reports;
create policy "bc_reports_read_own" on public.user_reports
  for select to authenticated using (auth.uid()=reporter_id);

-- Direct table writes cannot bypass the audited moderation RPCs.
revoke insert, update, delete on public.chat_messages from public, anon, authenticated;
grant select on public.chat_messages to authenticated;
grant insert(room_id,user_id,username,content) on public.chat_messages to authenticated;
revoke insert, update, delete on public.direct_messages from public, anon, authenticated;
grant select on public.direct_messages to authenticated;
grant insert(sender_id,recipient_id,content) on public.direct_messages to authenticated;
revoke insert, update, delete on public.user_reports from public, anon, authenticated;
grant select on public.user_reports to authenticated;
grant insert(reporter_id,reported_id,reason) on public.user_reports to authenticated;
grant usage, select on sequence public.user_reports_id_seq to authenticated;

-- The user may manage only their own read marker; all notification creation is privileged.
revoke insert, delete on public.bc_notifications from public, anon, authenticated;
revoke update on public.bc_notifications from public, anon, authenticated;
grant update(read_at) on public.bc_notifications to authenticated;

-- Do not allow direct access to private role, sanction or audit records.
revoke all on public.bc_admin_roles, public.bc_sanctions, public.bc_admin_audit from public, anon, authenticated;

-- XP must only be granted by trusted server-side reward flows.
revoke all on function public.bc_add_xp(integer) from public, anon, authenticated;
grant execute on function public.bc_add_xp(integer) to service_role;

-- Explicit RPC permissions; privileged checks run inside every admin function.
revoke all on function public.bc_user_has_active_sanction(uuid,text) from public, anon;
revoke all on function public.bc_users_have_block(uuid,uuid) from public, anon;
grant execute on function public.bc_users_have_block(uuid,uuid) to authenticated;
grant execute on function public.bc_user_has_active_sanction(uuid,text) to authenticated;
revoke all on function public.bc_my_active_sanction() from public, anon;
grant execute on function public.bc_my_active_sanction() to authenticated;
revoke all on function public.bc_current_admin_role() from public, anon;
grant execute on function public.bc_current_admin_role() to authenticated;
revoke all on function public.bc_require_admin(text) from public, anon, authenticated;
revoke all on function public.bc_require_active_account() from public, anon, authenticated;
revoke all on function public.bc_write_admin_audit(text,text,jsonb) from public, anon, authenticated;

revoke all on function public.bc_admin_list_players() from public, anon;
revoke all on function public.bc_admin_list_reports() from public, anon;
revoke all on function public.bc_admin_list_chat() from public, anon;
revoke all on function public.bc_admin_list_direct_messages() from public, anon;
revoke all on function public.bc_admin_list_sanctions() from public, anon;
revoke all on function public.bc_admin_list_audit() from public, anon;
revoke all on function public.bc_admin_set_role(uuid,text) from public, anon;
revoke all on function public.bc_admin_adjust_xp(uuid,bigint,text) from public, anon;
revoke all on function public.bc_admin_resolve_report(bigint) from public, anon;
revoke all on function public.bc_admin_delete_chat_message(bigint) from public, anon;
revoke all on function public.bc_admin_delete_direct_message(bigint) from public, anon;
revoke all on function public.bc_admin_set_sanction(uuid,text,text,integer) from public, anon;
revoke all on function public.bc_admin_revoke_sanction(uuid) from public, anon;
revoke all on function public.bc_admin_clear_chat() from public, anon;
revoke all on function public.bc_admin_clear_direct_messages() from public, anon;
revoke all on function public.bc_admin_send_notification(uuid,text,text,text) from public, anon;

grant execute on function public.bc_admin_list_players() to authenticated;
grant execute on function public.bc_admin_list_reports() to authenticated;
grant execute on function public.bc_admin_list_chat() to authenticated;
grant execute on function public.bc_admin_list_direct_messages() to authenticated;
grant execute on function public.bc_admin_list_sanctions() to authenticated;
grant execute on function public.bc_admin_list_audit() to authenticated;
grant execute on function public.bc_admin_set_role(uuid,text) to authenticated;
grant execute on function public.bc_admin_adjust_xp(uuid,bigint,text) to authenticated;
grant execute on function public.bc_admin_resolve_report(bigint) to authenticated;
grant execute on function public.bc_admin_delete_chat_message(bigint) to authenticated;
grant execute on function public.bc_admin_delete_direct_message(bigint) to authenticated;
grant execute on function public.bc_admin_set_sanction(uuid,text,text,integer) to authenticated;
grant execute on function public.bc_admin_revoke_sanction(uuid) to authenticated;
grant execute on function public.bc_admin_clear_chat() to authenticated;
grant execute on function public.bc_admin_clear_direct_messages() to authenticated;
grant execute on function public.bc_admin_send_notification(uuid,text,text,text) to authenticated;

-- Notifications are live-updated for their owner only (RLS remains authoritative).
do $$
begin
  alter publication supabase_realtime add table public.bc_notifications;
exception when duplicate_object then null;
when undefined_object then null;
end
$$;
