-- BLOODCHAOS ACCOUNT CLOUD BACKUP
-- Run once in Supabase Dashboard -> SQL Editor -> New query.
-- Stores the signed-in user's local app progress/settings. Passwords and Supabase auth tokens are never uploaded.
create table if not exists public.user_backups (
  user_id uuid primary key references auth.users(id) on delete cascade,
  payload jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  constraint user_backups_payload_is_object check (jsonb_typeof(payload) = 'object'),
  constraint user_backups_payload_size check (pg_column_size(payload) <= 1048576)
);

alter table public.user_backups enable row level security;

drop policy if exists "users read own backup" on public.user_backups;
create policy "users read own backup"
  on public.user_backups for select to authenticated
  using (auth.uid() = user_id);

drop policy if exists "users create own backup" on public.user_backups;
create policy "users create own backup"
  on public.user_backups for insert to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "users update own backup" on public.user_backups;
create policy "users update own backup"
  on public.user_backups for update to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

grant select, insert, update on public.user_backups to authenticated;
revoke all on public.user_backups from anon;
