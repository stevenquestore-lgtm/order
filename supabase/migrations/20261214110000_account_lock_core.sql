-- BLOODCHAOS account-lock primitive.
-- Installed before duel/casino/pet RPCs so their SECURITY DEFINER functions
-- can enforce account locks even when called directly through Supabase.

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
create index if not exists bc_user_sanctions_active_idx
  on public.bc_user_sanctions(user_id,kind,created_at desc)
  where revoked_at is null;
alter table public.bc_user_sanctions enable row level security;
revoke all on public.bc_user_sanctions from public,anon,authenticated;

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
revoke all on function public.bc_user_is_locked(uuid) from public,anon,authenticated;
