-- Isolated PostgreSQL fixture for the Hikari Durak rules runtime test.
-- Test-only schema; never run against the production Supabase project.
create extension if not exists pgcrypto;
do $roles$
begin
  if not exists(select 1 from pg_roles where rolname='anon') then create role anon nologin; end if;
  if not exists(select 1 from pg_roles where rolname='authenticated') then create role authenticated nologin; end if;
  if not exists(select 1 from pg_roles where rolname='service_role') then create role service_role nologin; end if;
end
$roles$;
create schema auth;
create table auth.users(
  id uuid primary key,
  aud text,
  role text,
  email text,
  encrypted_password text,
  created_at timestamptz,
  updated_at timestamptz,
  is_sso_user boolean,
  is_anonymous boolean
);
create function auth.uid()
returns uuid language sql stable
as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
grant usage on schema auth to public;
grant execute on function auth.uid() to public;
grant usage on schema public to anon,authenticated,service_role;

create table public.profiles(
  id uuid primary key references auth.users(id) on delete cascade,
  username text not null check(username ~ '^[A-Za-z0-9_]{3,20}$')
);
create table public.bc_user_sanctions(
  id bigserial primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null,
  revoked_at timestamptz,
  expires_at timestamptz
);
create function public.bc_user_is_restricted(p_kind text)
returns boolean language sql stable security definer set search_path=''
as $$
  select exists(
    select 1 from public.bc_user_sanctions s
    where s.user_id=(select auth.uid()) and s.kind=p_kind
      and s.revoked_at is null and (s.expires_at is null or s.expires_at>now())
  )
$$;
revoke all on function public.bc_user_is_restricted(text) from public,anon;
grant execute on function public.bc_user_is_restricted(text) to authenticated;

create table public.bc_coin_accounts(
  user_id uuid primary key references auth.users(id) on delete cascade,
  balance bigint not null default 0 check(balance>=0),
  lifetime_earned bigint not null default 0 check(lifetime_earned>=0),
  lifetime_spent bigint not null default 0 check(lifetime_spent>=0),
  updated_at timestamptz not null default now()
);
create table public.bc_coin_ledger(
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  amount bigint not null,
  balance_after bigint not null,
  kind text not null,
  source text not null,
  source_key text not null,
  description text not null default '',
  created_at timestamptz not null default now(),
  unique(user_id,source_key)
);
