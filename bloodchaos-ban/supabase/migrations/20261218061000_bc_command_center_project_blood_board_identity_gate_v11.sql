create or replace function public.bc_project_blood_identity_board_gate()
returns trigger
language plpgsql
set search_path = ''
as $function$
begin
  if new.secret_identity_revealed and not old.secret_identity_revealed then
    if not exists (
      select 1
      from public.bc_command_center_project_blood_board b
      where b.user_id = new.user_id
        and b.completed_at is not null
    ) then
      raise exception 'Сначала собери и докажи три цепочки на доске расследования PROJECT BLOOD.';
    end if;
  end if;
  return new;
end;
$function$;

drop trigger if exists bc_project_blood_identity_board_gate
  on public.bc_command_center_project_blood_campaign;
create trigger bc_project_blood_identity_board_gate
before update of secret_identity_revealed
on public.bc_command_center_project_blood_campaign
for each row
execute function public.bc_project_blood_identity_board_gate();

revoke all on function public.bc_project_blood_identity_board_gate() from public, anon, authenticated;
