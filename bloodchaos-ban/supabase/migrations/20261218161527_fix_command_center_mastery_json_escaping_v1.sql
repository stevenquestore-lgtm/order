-- Fix PROJECT BLOOD mastery JSONB construction without escaped JSON string literals.
CREATE OR REPLACE FUNCTION public.bc_command_center_mastery_action(p_action text DEFAULT 'load'::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
 u uuid:=auth.uid(); a text:=lower(coalesce(p_action,'load')); s public.bc_command_center_state%rowtype;
 lv jsonb; all_max boolean; tech_count integer; blueprint_count integer; base_level integer; blueprints_complete boolean;
 project_ready boolean; seconds_left integer;
begin
 if u is null then raise exception 'Войди в аккаунт командира.' using errcode='42501'; end if;
 if a not in ('load','claim_mastery','start_project','complete_project') then raise exception 'Неизвестное действие PROJECT BLOOD.'; end if;
 perform 1 from public.profiles p where p.id=u for update;
 if not found then raise exception 'Профиль командира не найден.'; end if;
 if public.bc_user_is_restricted('account_lock') then raise exception 'Аккаунт ограничен.' using errcode='42501'; end if;
 insert into public.bc_command_center_state(user_id) values(u) on conflict(user_id) do nothing;
 select * into s from public.bc_command_center_state where user_id=u for update;
 lv:=s.department_levels;
 all_max:=coalesce((lv->>'intel')::integer,0)>=10 and coalesce((lv->>'laboratory')::integer,0)>=10 and coalesce((lv->>'arsenal')::integer,0)>=10 and coalesce((lv->>'logistics')::integer,0)>=10 and coalesce((lv->>'security')::integer,0)>=10;
 tech_count:=jsonb_array_length(coalesce(s.unlocked_technologies,'[]'::jsonb));
 blueprint_count:=jsonb_array_length(coalesce(s.blueprint_inventory,'[]'::jsonb));
 blueprints_complete:=coalesce(s.blueprint_inventory,'[]'::jsonb) @> jsonb_build_array('bp01','bp02','bp03','bp04','bp05','bp06','bp07','bp08','bp09','bp10')::jsonb;
 base_level:=least(50,1+s.total_upgrades);
 project_ready:=all_max and s.department_mastery_claimed and base_level>=50 and tech_count>=10 and blueprints_complete;
 if a='claim_mastery' then
  if not all_max then raise exception 'Сначала доведи все пять отделов до 10 уровня.'; end if;
  if s.department_mastery_claimed then raise exception 'Медаль полного развития уже получена.'; end if;
  update public.bc_command_center_state set department_mastery_claimed=true,alloy=alloy+500,data_cores=data_cores+250,energy_cells=energy_cells+250,blueprint_inventory=case when coalesce(blueprint_inventory,'[]'::jsonb) ? 'bp11' then coalesce(blueprint_inventory,'[]'::jsonb) else coalesce(blueprint_inventory,'[]'::jsonb)||jsonb_build_array('bp11')::jsonb end,updated_at=clock_timestamp() where user_id=u returning * into s;
  blueprint_count:=jsonb_array_length(coalesce(s.blueprint_inventory,'[]'::jsonb));
  blueprints_complete:=coalesce(s.blueprint_inventory,'[]'::jsonb) @> jsonb_build_array('bp01','bp02','bp03','bp04','bp05','bp06','bp07','bp08','bp09','bp10')::jsonb;
  project_ready:=base_level>=50 and tech_count>=10 and blueprints_complete;
 elsif a='start_project' then
  if not project_ready then raise exception 'PROJECT BLOOD закрыт: нужны пять отделов 10 уровня, 10 технологий, 10 чертежей и медаль мастерства.'; end if;
  if s.project_blood_started_at is not null then raise exception 'PROJECT BLOOD уже запущен.'; end if;
  update public.bc_command_center_state set project_blood_started_at=clock_timestamp(),updated_at=clock_timestamp() where user_id=u returning * into s;
 elsif a='complete_project' then
  if s.project_blood_started_at is null then raise exception 'Секретный проект ещё не запущен.'; end if;
  if s.project_blood_completed_at is not null then raise exception 'PROJECT BLOOD уже завершён.'; end if;
  if s.project_blood_started_at+interval '24 hours'>clock_timestamp() then raise exception 'Финальная сборка ещё продолжается.'; end if;
  update public.bc_command_center_state set project_blood_completed_at=clock_timestamp(),alloy=alloy+1500,data_cores=data_cores+1000,energy_cells=energy_cells+1000,updated_at=clock_timestamp() where user_id=u returning * into s;
 end if;
 seconds_left:=case when s.project_blood_started_at is null or s.project_blood_completed_at is not null then 0 else greatest(0,ceil(extract(epoch from (s.project_blood_started_at+interval '24 hours'-clock_timestamp())))::integer) end;
 return jsonb_build_object('departments',s.department_levels,'allDepartmentsMax',all_max,'masteryClaimed',s.department_mastery_claimed,
  'masteryAvailable',all_max and not s.department_mastery_claimed,'masteryReward',jsonb_build_object('alloy',500,'data',250,'energy',250),
  'medal',jsonb_build_object('id','fivefold_master','name','АРХИТЕКТОР ПЯТИ ОТДЕЛОВ','description','Все пять отделов COMMAND CENTER достигли 10 уровня.','unlocked',s.department_mastery_claimed),
  'baseLevel',base_level,'technologyCount',tech_count,'blueprintCount',blueprint_count,'blueprintsComplete',blueprints_complete,'projectUnlocked',project_ready,
  'projectStartedAt',s.project_blood_started_at,'projectCompletedAt',s.project_blood_completed_at,'projectSecondsLeft',seconds_left,
  'projectCanComplete',s.project_blood_started_at is not null and s.project_blood_completed_at is null and seconds_left=0,
  'projectReward',jsonb_build_object('alloy',1500,'data',1000,'energy',1000),'serverTime',clock_timestamp(),
  'actionResult',case when a in ('claim_mastery','start_project','complete_project') then a else null end);
end;
$function$
;
