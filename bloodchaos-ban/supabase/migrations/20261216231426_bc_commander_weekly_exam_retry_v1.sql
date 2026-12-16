CREATE OR REPLACE FUNCTION public.bc_commander_weekly_exam_retry()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_user uuid:=auth.uid(); v_week date:=date_trunc('week',current_date)::date; v_state public.bc_commander_weekly_exam_state%rowtype;
begin
 if v_user is null then raise exception 'Войди в аккаунт командира.' using errcode='42501'; end if;
 if public.bc_user_is_restricted('account_lock') then raise exception 'Аккаунт ограничен.' using errcode='42501'; end if;
 select * into v_state from public.bc_commander_weekly_exam_state where user_id=v_user and week_start=v_week for update;
 if not found or not v_state.completed or v_state.passed or v_state.attempt>=2 then
   raise exception 'Повторная попытка сейчас недоступна.';
 end if;
 update public.bc_commander_weekly_exam_state
 set attempt=attempt+1,question_index=0,answers='[]'::jsonb,completed=false,updated_at=clock_timestamp()
 where user_id=v_user;
 return public.bc_commander_weekly_exam_action('load',null);
end;
$function$

revoke all on function public.bc_commander_weekly_exam_retry() from public,anon;
grant execute on function public.bc_commander_weekly_exam_retry() to authenticated;
