-- BLOODCHAOS OWNER ROLE SETUP
-- Replace BOTH occurrences of YOUR_AUTH_USER_UUID with your auth.users UUID.
-- Run once in Supabase Dashboard -> SQL Editor -> New query.
-- Never store a user's UUID in a public source repository.

create table if not exists public.bc_admin_roles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null check (role in ('owner', 'admin', 'moderator')),
  created_at timestamptz not null default now()
);

alter table public.bc_admin_roles enable row level security;
revoke all on table public.bc_admin_roles from anon, authenticated;

-- No client-facing policies: users cannot read or modify role assignments.

insert into public.bc_admin_roles (user_id, role)
values ('YOUR_AUTH_USER_UUID'::uuid, 'owner')
on conflict (user_id) do update set role = 'owner';

create or replace function public.bc_current_admin_role()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select r.role
  from public.bc_admin_roles as r
  where r.user_id = (select auth.uid())
  limit 1;
$$;

revoke all on function public.bc_current_admin_role() from public;
revoke all on function public.bc_current_admin_role() from anon;
grant execute on function public.bc_current_admin_role() to authenticated;

create or replace function public.bc_is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select public.bc_current_admin_role()) in ('owner', 'admin'),
    false
  );
$$;

revoke all on function public.bc_is_admin() from public;
revoke all on function public.bc_is_admin() from anon;
grant execute on function public.bc_is_admin() to authenticated;

-- Verification: replace the placeholder here too, then run this SELECT:
select user_id, role
from public.bc_admin_roles
where user_id = 'YOUR_AUTH_USER_UUID'::uuid;
