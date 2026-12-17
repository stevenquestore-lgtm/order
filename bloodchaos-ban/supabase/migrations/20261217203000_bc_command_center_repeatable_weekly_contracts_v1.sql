-- COMMAND CENTER · repeatable weekly contract event tracking and exact archive gate
create table if not exists public.bc_command_center_department_operation_events(event_id bigint generated always as identity primary key,user_id uuid not null references auth.users(id) on delete cascade,operation_date date not null,operation_id text not null check(operation_id in ('intel','laboratory','arsenal','logistics','security')),created_at timestamptz not null default clock_timestamp(),unique(user_id,operation_date,operation_id));
alter table public.bc_command_center_department_operation_events enable row level security;
revoke all on public.bc_command_center_department_operation_events from public,anon,authenticated;
CREATE OR REPLACE FUNCTION public.bc_command_center_track_department_operation()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_id text;
begin
 if new.operation_date=old.operation_date then
  for v_id in select value from jsonb_array_elements_text(coalesce(new.claimed_operations,'[]'::jsonb)) as x(value)
   where not (coalesce(old.claimed_operations,'[]'::jsonb) ? value)
  loop
   insert into public.bc_command_center_department_operation_events(user_id,operation_date,operation_id)
   values(new.user_id,new.operation_date,v_id) on conflict(user_id,operation_date,operation_id) do nothing;
  end loop;
 end if;
 return new;
end;$function$
;
revoke all on function public.bc_command_center_track_department_operation() from public,anon,authenticated;
drop trigger if exists bc_cc_track_department_operation on public.bc_command_center_operations_state;
create trigger bc_cc_track_department_operation after update of claimed_operations on public.bc_command_center_operations_state for each row execute function public.bc_command_center_track_department_operation();
insert into public.bc_command_center_department_operation_events(user_id,operation_date,operation_id) select s.user_id,s.operation_date,x.value from public.bc_command_center_operations_state s cross join lateral jsonb_array_elements_text(coalesce(s.claimed_operations,'[]'::jsonb)) x(value) on conflict(user_id,operation_date,operation_id) do nothing;
CREATE OR REPLACE FUNCTION public.bc_command_center_weekly_action(p_action text DEFAULT 'load'::text, p_contract_id text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
 u uuid:=auth.uid(); a text:=lower(coalesce(p_action,'load')); cid text:=lower(coalesce(p_contract_id,''));
 w date:=date_trunc('week',current_date)::date; s public.bc_command_center_weekly_state%rowtype;
 ops public.bc_command_center_operations_state%rowtype; base public.bc_command_center_state%rowtype;
 intel integer; lab integer; arsenal integer; logistics integer; security_count integer;
 reward jsonb; old_points integer; new_points integer; bonus boolean:=false; v_contract_rows jsonb;
begin
 if u is null then raise exception 'Войди в аккаунт командира.' using errcode='42501'; end if;
 if a not in ('load','claim') then raise exception 'Неизвестное действие недельного контракта.'; end if;
 perform 1 from public.profiles p where p.id=u for update;
 if not found then raise exception 'Профиль командира не найден.'; end if;
 if public.bc_user_is_restricted('account_lock') then raise exception 'Аккаунт ограничен.' using errcode='42501'; end if;
 insert into public.bc_command_center_state(user_id) values(u) on conflict(user_id) do nothing;
 select * into base from public.bc_command_center_state where user_id=u for update;
 insert into public.bc_command_center_weekly_state(user_id) values(u) on conflict(user_id) do nothing;
 select * into s from public.bc_command_center_weekly_state where user_id=u for update;
 if s.week_start<>w then
  update public.bc_command_center_weekly_state set week_start=w,claimed_contracts='[]'::jsonb,updated_at=clock_timestamp() where user_id=u returning * into s;
 end if;
 intel:=(select count(*)::integer from public.bc_command_center_department_operation_events x where x.user_id=u and x.operation_id='intel' and x.operation_date>=w);
 lab:=(select count(*)::integer from public.bc_command_center_department_operation_events x where x.user_id=u and x.operation_id='laboratory' and x.operation_date>=w);
 arsenal:=(select count(*)::integer from public.bc_command_center_department_operation_events x where x.user_id=u and x.operation_id='arsenal' and x.operation_date>=w);
 logistics:=(select count(*)::integer from public.bc_command_center_department_operation_events x where x.user_id=u and x.operation_id='logistics' and x.operation_date>=w);
 security_count:=(select count(*)::integer from public.bc_command_center_department_operation_events x where x.user_id=u and x.operation_id='security' and x.operation_date>=w);
 if a='claim' then
  if cid not in ('intel','laboratory','arsenal','logistics','security') then raise exception 'Неизвестный недельный контракт.'; end if;
  if s.claimed_contracts ? cid then raise exception 'Этот недельный контракт уже закрыт.'; end if;
  if (case cid when 'intel' then intel<3 when 'laboratory' then lab<2 when 'arsenal' then arsenal<2 when 'logistics' then logistics<3 else coalesce(security_count,0)<1 end) then
   raise exception 'Условия контракта ещё не выполнены.';
  end if;
  reward:=case cid
   when 'intel' then jsonb_build_object('alloy',120,'data',100,'energy',40)
   when 'laboratory' then jsonb_build_object('alloy',80,'data',180,'energy',60)
   when 'arsenal' then jsonb_build_object('alloy',180,'data',70,'energy',70)
   when 'logistics' then jsonb_build_object('alloy',220,'data',60,'energy',60)
   else jsonb_build_object('alloy',80,'data',80,'energy',180) end;
  update public.bc_command_center_state set alloy=alloy+(reward->>'alloy')::integer,data_cores=data_cores+(reward->>'data')::integer,energy_cells=energy_cells+(reward->>'energy')::integer,updated_at=clock_timestamp() where user_id=u returning * into base;
  update public.bc_command_center_weekly_state set claimed_contracts=claimed_contracts||jsonb_build_array(cid),updated_at=clock_timestamp() where user_id=u returning * into s;
  insert into public.bc_command_center_operations_state(user_id) values(u) on conflict(user_id) do nothing;
  select * into ops from public.bc_command_center_operations_state where user_id=u for update;
  old_points:=ops.commendation_points; new_points:=old_points+2; bonus:=floor(new_points/5)>floor(old_points/5);
  if bonus then
   update public.bc_command_center_state set alloy=alloy+100,data_cores=data_cores+50,energy_cells=energy_cells+50,updated_at=clock_timestamp() where user_id=u returning * into base;
  end if;
  update public.bc_command_center_operations_state set commendation_points=new_points,updated_at=clock_timestamp() where user_id=u;
 end if;
 select coalesce(jsonb_agg(jsonb_build_object('id',x.id,'department',x.department,'title',x.title,'description',x.description,'progress',x.progress,'target',x.target,'claimed',s.claimed_contracts ? x.id,'reward',x.reward) order by x.sort),'[]'::jsonb)
 into v_contract_rows from (
  select 'intel'::text id,'РАЗВЕДКА'::text department,'ТРИ СЛЕДА'::text title,'Закрой 3 ежедневные операции отдела разведки за эту неделю.'::text description,intel progress,3 target,jsonb_build_object('alloy',120,'data',100,'energy',40) reward,1 sort
  union all select 'laboratory','ЛАБОРАТОРИЯ','НАУЧНЫЙ ПРОРЫВ','Закрой 2 ежедневные операции лаборатории за эту неделю.',lab,2,jsonb_build_object('alloy',80,'data',180,'energy',60),2
  union all select 'arsenal','АРСЕНАЛ','ОХОТА НА БОССОВ','Закрой 2 ежедневные операции арсенала за эту неделю.',arsenal,2,jsonb_build_object('alloy',180,'data',70,'energy',70),3
  union all select 'logistics','ЛОГИСТИКА','МАРШРУТЫ СНАБЖЕНИЯ','Закрой 3 ежедневные операции логистики за эту неделю.',logistics,3,jsonb_build_object('alloy',220,'data',60,'energy',60),4
  union all select 'security','БЕЗОПАСНОСТЬ','НЕДЕЛЯ БЕЗ ПРОБОИН','Закрой хотя бы 1 ежедневную операцию безопасности за эту неделю.',coalesce(security_count,0),1,jsonb_build_object('alloy',80,'data',80,'energy',180),5
 ) x;
 return jsonb_build_object('weekStart',s.week_start,'contracts',v_contract_rows,'claimed',s.claimed_contracts,
  'commendationPoints',coalesce((select commendation_points from public.bc_command_center_operations_state where user_id=u),0),
  'claimResult',case when a='claim' then jsonb_build_object('id',cid,'reward',reward,'commendationBonus',bonus,'bonusReward',case when bonus then jsonb_build_object('alloy',100,'data',50,'energy',50) else null end) else null end,
  'serverTime',clock_timestamp());
end;
$function$
;
revoke all on function public.bc_command_center_weekly_action(text,text) from public,anon;
grant execute on function public.bc_command_center_weekly_action(text,text) to authenticated;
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
 blueprints_complete:=coalesce(s.blueprint_inventory,'[]'::jsonb) @> '[\"bp01\",\"bp02\",\"bp03\",\"bp04\",\"bp05\",\"bp06\",\"bp07\",\"bp08\",\"bp09\",\"bp10\"]'::jsonb;
 base_level:=least(50,1+s.total_upgrades);
 project_ready:=all_max and s.department_mastery_claimed and base_level>=50 and tech_count>=10 and blueprints_complete;
 if a='claim_mastery' then
  if not all_max then raise exception 'Сначала доведи все пять отделов до 10 уровня.'; end if;
  if s.department_mastery_claimed then raise exception 'Медаль полного развития уже получена.'; end if;
  update public.bc_command_center_state set department_mastery_claimed=true,alloy=alloy+500,data_cores=data_cores+250,energy_cells=energy_cells+250,blueprint_inventory=case when coalesce(blueprint_inventory,'[]'::jsonb) ? 'bp11' then coalesce(blueprint_inventory,'[]'::jsonb) else coalesce(blueprint_inventory,'[]'::jsonb)||'[\"bp11\"]'::jsonb end,updated_at=clock_timestamp() where user_id=u returning * into s;
  blueprint_count:=jsonb_array_length(coalesce(s.blueprint_inventory,'[]'::jsonb));
  blueprints_complete:=coalesce(s.blueprint_inventory,'[]'::jsonb) @> '[\"bp01\",\"bp02\",\"bp03\",\"bp04\",\"bp05\",\"bp06\",\"bp07\",\"bp08\",\"bp09\",\"bp10\"]'::jsonb;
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
revoke all on function public.bc_command_center_mastery_action(text) from public,anon;
grant execute on function public.bc_command_center_mastery_action(text) to authenticated;
