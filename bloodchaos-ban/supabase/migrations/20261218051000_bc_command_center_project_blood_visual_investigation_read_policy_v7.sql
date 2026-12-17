drop policy if exists "Commander can read own visual investigation" on public.bc_command_center_project_blood_investigation;
create policy "Commander can read own visual investigation"
on public.bc_command_center_project_blood_investigation
for select
to authenticated
using ((select auth.uid()) = user_id);
grant select on table public.bc_command_center_project_blood_investigation to authenticated;
