create table public.bc_admin_diagnostics (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  event text not null check (char_length(event) between 1 and 80),
  details jsonb not null default '{}'::jsonb check (jsonb_typeof(details) = 'object'),
  created_at timestamptz not null default now()
);

create index bc_admin_diagnostics_user_created_idx
  on public.bc_admin_diagnostics (user_id, created_at desc);

alter table public.bc_admin_diagnostics enable row level security;

revoke all on table public.bc_admin_diagnostics from public, anon, authenticated;
grant select, insert on table public.bc_admin_diagnostics to authenticated;
grant usage, select on sequence public.bc_admin_diagnostics_id_seq to authenticated;

create policy "BLOODCHAOS owner can insert own diagnostics"
  on public.bc_admin_diagnostics
  for insert
  to authenticated
  with check (
    user_id = (select auth.uid())
    and user_id = '53de3136-09b4-4756-a42c-6d8184f74882'::uuid
    and public.bc_current_admin_role() = 'owner'
  );

create policy "BLOODCHAOS owner can read own diagnostics"
  on public.bc_admin_diagnostics
  for select
  to authenticated
  using (
    user_id = (select auth.uid())
    and user_id = '53de3136-09b4-4756-a42c-6d8184f74882'::uuid
    and public.bc_current_admin_role() = 'owner'
  );

comment on table public.bc_admin_diagnostics is
  'Owner-only BLOODCHAOS technical diagnostics. Never store credentials, passwords, message bodies, or form values.';
