-- BLOODCHAOS OWNER ROLE SETUP
-- Run once in Supabase Dashboard -> SQL Editor -> New query.
-- This grants the owner role only to the supplied auth.users UUID.
-- Authorization is stored in a private-to-clients table; users cannot self-promote.

create table if not exists public.bc_admin_roles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null check (role in ('owner', 'admin', 'moderator')),
  created_at timestamptz not null default now()
);

alter table public.bc_admin_roles enable row level security;
revoke all on table public.bc_admin_roles from anon, authenticated;

-- Only the database owner/service role should manage role assignments.
-- No client-facing SELECT/INSERT/UPDATE/DELETE policies are created.

insert into public.bc_admin_roles (user_id, role)
values ('53de3136-09b4-4756-a42c-6d8184f74882'::uuid, 'owner')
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

-- Verification: run while signed in as the owner in the app session.
-- In SQL Editor auth.uid() is normally NULL, so verify assignment directly:
select user_id, role
from public.bc_admin_roles
where user_id = '53de3136-09b4-4756-a42c-6d8184f74882'::uuid;
