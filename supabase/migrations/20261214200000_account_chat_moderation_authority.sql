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
  kind text not null default 'info' check (kind in ('info','reward','warning','update')),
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
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.bc_sanctions s
    where s.user_id = p_user_id
      and s.kind = p_kind
      and s.revoked_at is null
      and (s.expires_at is null or s.expires_at > pg_catalog.now())
  );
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

create or replace function public.bc_current_admin_role()
returns text
language sql stable security definer
set search_path = ''
as $$
  select r.role from public.bc_admin_roles r where r.user_id = auth.uid();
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
  if p_user_id is null or p_role not in ('player','moderator','admin') then
    raise exception 'Invalid role assignment';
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
     or p_mode not in ('add','subtract','set') then
    raise exception 'Invalid XP adjustment';
  end if;
  select p.xp::bigint into v_current from public.profiles p where p.id=p_user_id for update;
  if not found then raise exception 'Player not found'; end if;
  v_next := case p_mode
    when 'add' then pg_catalog.least(2147483647::bigint,v_current+p_amount)
    when 'subtract' then pg_catalog.greatest(0::bigint,v_current-p_amount)
    else pg_catalog.least(2147483647::bigint,p_amount)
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

create or replace function public.bc_admin_list_sanctions_placeholder()
returns void
language sql
security definer
set search_path = ''
as $$ select; $$;
