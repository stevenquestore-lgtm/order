-- Keep diagnostics restricted to the authenticated owner and the owner's own rows.
drop policy if exists "BLOODCHAOS owner can insert own diagnostics" on public.bc_admin_diagnostics;
drop policy if exists "BLOODCHAOS owner can read own diagnostics" on public.bc_admin_diagnostics;

create policy "BLOODCHAOS owner can insert own diagnostics"
  on public.bc_admin_diagnostics
  for insert
  to authenticated
  with check (
    user_id = (select auth.uid())
    and public.bc_current_admin_role() = 'owner'
  );

create policy "BLOODCHAOS owner can read own diagnostics"
  on public.bc_admin_diagnostics
  for select
  to authenticated
  using (
    user_id = (select auth.uid())
    and public.bc_current_admin_role() = 'owner'
  );
