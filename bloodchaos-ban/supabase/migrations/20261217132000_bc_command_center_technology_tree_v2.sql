-- COMMAND CENTER technology tree expansion v2
alter table public.bc_command_center_state
  add column if not exists active_research jsonb not null default '{}'::jsonb,
  add column if not exists unlocked_technologies jsonb not null default '[]'::jsonb;

CREATE OR REPLACE FUNCTION public.bc_command_center_action(p_action text DEFAULT 'load'::text, p_department text DEFAULT NULL::text, p_mission_id text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
 v_user uuid:=auth.uid(); v_action text:=lower(coalesce(p_action,'load')); v_department text:=lower(coalesce(p_department,'')); v_mission text:=lower(coalesce(p_mission_id,'')); v_project_id text:=lower(coalesce(p_mission_id,''));
 v_state public.bc_command_center_state%rowtype; v_levels jsonb; v_level integer; v_alloy_cost integer; v_data_cost integer; v_energy_cost integer; v_rewards jsonb; v_departments jsonb; v_base_level integer; v_bonus jsonb;
 v_intel integer; v_lab integer; v_arsenal integer; v_logistics integer; v_security integer;
 v_catalog jsonb; v_project jsonb; v_active jsonb; v_tech jsonb; v_project_rows jsonb; v_finish timestamptz; v_status text;
begin
 if v_user is null then raise exception 'Войди в аккаунт командира.' using errcode='42501'; end if;
 perform 1 from public.profiles p where p.id=v_user for update;
 if not found then raise exception 'Профиль командира не найден.'; end if;
 if public.bc_user_is_restricted('account_lock') then raise exception 'Аккаунт ограничен.' using errcode='42501'; end if;
 insert into public.bc_command_center_state(user_id) values(v_user) on conflict(user_id) do nothing;
 select * into v_state from public.bc_command_center_state where user_id=v_user for update;
 if v_state.mission_date<>current_date then
  update public.bc_command_center_state set mission_date=current_date,claimed_missions='[]'::jsonb,updated_at=clock_timestamp() where user_id=v_user returning * into v_state;
 end if;
 v_levels:=v_state.department_levels; v_tech:=coalesce(v_state.unlocked_technologies,'[]'::jsonb); v_active:=coalesce(v_state.active_research,'{}'::jsonb);
 v_intel:=coalesce((v_levels->>'intel')::integer,0); v_lab:=coalesce((v_levels->>'laboratory')::integer,0);
 v_arsenal:=coalesce((v_levels->>'arsenal')::integer,0); v_logistics:=coalesce((v_levels->>'logistics')::integer,0); v_security:=coalesce((v_levels->>'security')::integer,0);
 v_catalog:=jsonb_build_array(
  jsonb_build_object('id','signal_analysis','department','intel','requiredLevel',1,'name','СИГНАЛЬНАЯ РАЗВЕДКА','subtitle','SIGNAL ANALYSIS','description','Усовершенствованный анализ перехваченных сигналов увеличивает выход научных отчётов.','durationSeconds',600,'cost',jsonb_build_object('alloy',60,'data',90,'energy',25),'effect','+15 данных к научному отчёту'),
  jsonb_build_object('id','lab_optimization','department','laboratory','requiredLevel',1,'name','ОПТИМИЗАЦИЯ ЛАБОРАТОРИИ','subtitle','LAB OPTIMIZATION','description','Новые методы синтеза сокращают расход данных на развитие штаба.','durationSeconds',1200,'cost',jsonb_build_object('alloy',90,'data',120,'energy',45),'effect','−5 данных к цене улучшения'),
  jsonb_build_object('id','arsenal_blueprint','department','arsenal','requiredLevel',1,'name','МОДУЛЬНЫЙ АРСЕНАЛ','subtitle','MODULAR ARMORY','description','Чертежи модульных узлов упрощают обслуживание и модернизацию базы.','durationSeconds',1800,'cost',jsonb_build_object('alloy',120,'data',100,'energy',55),'effect','−5 сплава к цене улучшения'),
  jsonb_build_object('id','logistics_network','department','logistics','requiredLevel',1,'name','СЕТЬ ПОСТАВОК','subtitle','SUPPLY NETWORK','description','Новые маршруты и склады повышают объём ежедневных поставок.','durationSeconds',2400,'cost',jsonb_build_object('alloy',100,'data',85,'energy',80),'effect','+25 сплава к поставке'),
  jsonb_build_object('id','reactor_efficiency','department','security','requiredLevel',1,'name','РЕЗЕРВНЫЙ РЕАКТОР','subtitle','AUXILIARY REACTOR','description','Резервный контур питания укрепляет энергетическую автономность гарнизона.','durationSeconds',3000,'cost',jsonb_build_object('alloy',140,'data',110,'energy',130),'effect','+15 энергии к тренировке снабжения'),
  jsonb_build_object('id','fortress_grid','department','security','requiredLevel',2,'name','СЕТКА КРЕПОСТИ','subtitle','FORTRESS GRID','description','Усиленная защитная сеть оптимизирует энергопотребление оборонных систем.','durationSeconds',3600,'cost',jsonb_build_object('alloy',180,'data',150,'energy',170),'effect','−5 энергии к цене улучшения'),
  jsonb_build_object('id','deep_scan','department','intel','requiredLevel',3,'name','ГЛУБОКОЕ СКАНИРОВАНИЕ','subtitle','DEEP SCAN','description','Многоуровневое сканирование расширяет массивы разведданных для аналитиков.','durationSeconds',2700,'cost',jsonb_build_object('alloy',190,'data',220,'energy',90),'effect','+25 данных к научному отчёту'),
  jsonb_build_object('id','strategic_reserve','department','logistics','requiredLevel',3,'name','СТРАТЕГИЧЕСКИЙ РЕЗЕРВ','subtitle','STRATEGIC RESERVE','description','Дополнительные склады и маршруты увеличивают объём ежедневных поставок.','durationSeconds',3600,'cost',jsonb_build_object('alloy',230,'data',170,'energy',120),'effect','+35 сплава к ежедневной поставке'),
  jsonb_build_object('id','recycling_matrix','department','laboratory','requiredLevel',3,'name','МАТРИЦА ПЕРЕРАБОТКИ','subtitle','RECYCLING MATRIX','description','Замкнутый цикл материалов сокращает потери при модернизации отделов.','durationSeconds',4500,'cost',jsonb_build_object('alloy',250,'data',260,'energy',150),'effect','−10 сплава к цене улучшения'),
  jsonb_build_object('id','thermal_regulator','department','security','requiredLevel',3,'name','ТЕРМОРЕГУЛЯТОР','subtitle','THERMAL REGULATOR','description','Умное распределение нагрузки снижает расход энергии оборонных систем.','durationSeconds',5400,'cost',jsonb_build_object('alloy',280,'data',240,'energy',260),'effect','−10 энергии к цене улучшения')
 );
 if v_action='claim_mission' then
  if v_mission not in ('supply','research','drill') then raise exception 'Неизвестная операция штаба.'; end if;
  if v_mission=any(array(select jsonb_array_elements_text(v_state.claimed_missions))) then raise exception 'Награда за эту операцию уже получена сегодня.'; end if;
  v_rewards:=case v_mission
   when 'supply' then jsonb_build_object('alloy',80+(v_logistics*10)+case when v_tech ? 'logistics_network' then 25 else 0 end+case when v_tech ? 'strategic_reserve' then 35 else 0 end,'data',20,'energy',15)
   when 'research' then jsonb_build_object('alloy',25,'data',60+(v_intel*5)+case when v_tech ? 'signal_analysis' then 15 else 0 end+case when v_tech ? 'deep_scan' then 25 else 0 end,'energy',20)
   else jsonb_build_object('alloy',35,'data',25,'energy',55+case when v_tech ? 'reactor_efficiency' then 15 else 0 end) end;
  update public.bc_command_center_state set alloy=alloy+(v_rewards->>'alloy')::integer,data_cores=data_cores+(v_rewards->>'data')::integer,energy_cells=energy_cells+(v_rewards->>'energy')::integer,claimed_missions=claimed_missions||jsonb_build_array(v_mission),updated_at=clock_timestamp() where user_id=v_user returning * into v_state;
 elsif v_action='upgrade' then
  if v_department not in ('intel','laboratory','arsenal','logistics','security') then raise exception 'Неизвестный отдел штаба.'; end if;
  v_level:=coalesce((v_state.department_levels->>v_department)::integer,0);
  if v_level>=10 then raise exception 'Этот отдел уже достиг максимального уровня.'; end if;
  v_alloy_cost:=greatest(10,35+v_level*20-v_arsenal*2-case when v_tech ? 'arsenal_blueprint' then 5 else 0 end-case when v_tech ? 'recycling_matrix' then 10 else 0 end);
  v_data_cost:=greatest(8,20+v_level*15-v_lab*2-case when v_tech ? 'lab_optimization' then 5 else 0 end);
  v_energy_cost:=greatest(6,15+v_level*12-v_security*2-case when v_tech ? 'fortress_grid' then 5 else 0 end-case when v_tech ? 'thermal_regulator' then 10 else 0 end);
  if v_state.alloy<v_alloy_cost or v_state.data_cores<v_data_cost or v_state.energy_cells<v_energy_cost then raise exception 'Недостаточно ресурсов. Собери ежедневные поставки штаба.'; end if;
  v_levels:=jsonb_set(v_state.department_levels,array[v_department],to_jsonb(v_level+1),true);
  update public.bc_command_center_state set department_levels=v_levels,alloy=alloy-v_alloy_cost,data_cores=data_cores-v_data_cost,energy_cells=energy_cells-v_energy_cost,total_upgrades=total_upgrades+1,updated_at=clock_timestamp() where user_id=v_user returning * into v_state;
 elsif v_action='start_research' then
  if v_active<>'{}'::jsonb then raise exception 'Уже идёт исследование. Заверши его перед запуском следующего проекта.'; end if;
  select value into v_project from jsonb_array_elements(v_catalog) where value->>'id'=v_project_id;
  if v_project is null then raise exception 'Неизвестный исследовательский проект.'; end if;
  if v_tech ? v_project_id then raise exception 'Этот проект уже исследован.'; end if;
  v_department:=v_project->>'department'; v_level:=coalesce((v_state.department_levels->>v_department)::integer,0);
  if v_level<(v_project->>'requiredLevel')::integer then raise exception 'Недостаточный уровень отдела для этого проекта.'; end if;
  v_alloy_cost:=(v_project->'cost'->>'alloy')::integer; v_data_cost:=(v_project->'cost'->>'data')::integer; v_energy_cost:=(v_project->'cost'->>'energy')::integer;
  if v_state.alloy<v_alloy_cost or v_state.data_cores<v_data_cost or v_state.energy_cells<v_energy_cost then raise exception 'Недостаточно ресурсов для запуска исследования.'; end if;
  v_finish:=clock_timestamp()+make_interval(secs=>(v_project->>'durationSeconds')::integer);
  v_active:=jsonb_build_object('id',v_project_id,'startedAt',clock_timestamp(),'finishAt',v_finish,'durationSeconds',(v_project->>'durationSeconds')::integer);
  update public.bc_command_center_state set alloy=alloy-v_alloy_cost,data_cores=data_cores-v_data_cost,energy_cells=energy_cells-v_energy_cost,active_research=v_active,updated_at=clock_timestamp() where user_id=v_user returning * into v_state;
 elsif v_action='claim_research' then
  if v_active='{}'::jsonb or v_active->>'id' is null then raise exception 'Нет завершённого исследовательского проекта.'; end if;
  v_project_id:=v_active->>'id'; v_finish:=(v_active->>'finishAt')::timestamptz;
  if clock_timestamp()<v_finish then raise exception 'Исследование ещё не завершено. Вернись после окончания таймера.'; end if;
  if v_tech ? v_project_id then raise exception 'Этот проект уже записан в архив.'; end if;
  update public.bc_command_center_state set unlocked_technologies=coalesce(unlocked_technologies,'[]'::jsonb)||jsonb_build_array(v_project_id),active_research='{}'::jsonb,updated_at=clock_timestamp() where user_id=v_user returning * into v_state;
 elsif v_action<>'load' then raise exception 'Неизвестное действие COMMAND CENTER.'; end if;
 v_levels:=v_state.department_levels; v_tech:=coalesce(v_state.unlocked_technologies,'[]'::jsonb); v_active:=coalesce(v_state.active_research,'{}'::jsonb);
 v_intel:=coalesce((v_levels->>'intel')::integer,0); v_lab:=coalesce((v_levels->>'laboratory')::integer,0);
 v_arsenal:=coalesce((v_levels->>'arsenal')::integer,0); v_logistics:=coalesce((v_levels->>'logistics')::integer,0); v_security:=coalesce((v_levels->>'security')::integer,0);
 v_base_level:=least(50,1+v_state.total_upgrades);
 v_departments:=jsonb_build_array(
  jsonb_build_object('id','intel','name','РАЗВЕДКА','subtitle','INTELLIGENCE','icon','⌖','level',v_intel,'description','Открывает новые разведывательные протоколы и дополнительные сведения об операциях.','bonus','Пассивно: +5 данных к ежедневному научному отчёту за уровень.','perk','+'||(v_intel*5)||' данных к отчёту'),
  jsonb_build_object('id','laboratory','name','ЛАБОРАТОРИЯ','subtitle','RESEARCH','icon','⌬','level',v_lab,'description','Исследование технологий и разработка улучшений штаба.','bonus','Пассивно: снижает стоимость улучшений по данным на 2 за уровень.','perk','−'||(v_lab*2)||' данных к цене улучшения'),
  jsonb_build_object('id','arsenal','name','АРСЕНАЛ','subtitle','ARMORY','icon','⚒','level',v_arsenal,'description','Мастерская экипировки, оружейные протоколы и комплекты снаряжения.','bonus','Пассивно: снижает стоимость улучшений по сплаву на 2 за уровень.','perk','−'||(v_arsenal*2)||' сплава к цене'),
  jsonb_build_object('id','logistics','name','ЛОГИСТИКА','subtitle','SUPPLY','icon','▤','level',v_logistics,'description','Склад материалов и управление поставками.','bonus','Пассивно: +10 сплава к ежедневной поставке за уровень.','perk','+'||(v_logistics*10)||' сплава к поставке'),
  jsonb_build_object('id','security','name','БЕЗОПАСНОСТЬ','subtitle','DEFENSE','icon','⬡','level',v_security,'description','Защита штаба, контроль доступа и оборонные системы.','bonus','Пассивно: снижает стоимость улучшений по энергии на 2 за уровень.','perk','−'||(v_security*2)||' энергии к цене')
 );
 v_bonus:=jsonb_build_object('nextMilestone',case when v_base_level<5 then 5 when v_base_level<10 then 10 when v_base_level<20 then 20 when v_base_level<30 then 30 when v_base_level<40 then 40 else 50 end,'milestones',jsonb_build_array(
  jsonb_build_object('level',5,'title','СЕКТОР УПРАВЛЕНИЯ','description','Открывается расширенная панель штаба.','unlocked',v_base_level>=5),
  jsonb_build_object('level',10,'title','СЕТЬ АГЕНТОВ','description','Доступ к будущим фракционным операциям.','unlocked',v_base_level>=10),
  jsonb_build_object('level',20,'title','ТЕХНОЛОГИЧЕСКИЙ УЗЕЛ','description','Открывается продвинутый уровень исследований.','unlocked',v_base_level>=20),
  jsonb_build_object('level',30,'title','ОБОРОННЫЙ ПЕРИМЕТР','description','Доступ к элитным оборонным протоколам.','unlocked',v_base_level>=30),
  jsonb_build_object('level',40,'title','КОМАНДНЫЙ КОМПЛЕКС','description','Открывается высший сектор базы.','unlocked',v_base_level>=40),
  jsonb_build_object('level',50,'title','PROJECT BLOOD','description','Секретная операция командования.','unlocked',v_base_level>=50)
 ));
 select jsonb_agg(item) into v_project_rows from (
  select jsonb_set(jsonb_set(jsonb_set(p.value,array['status'],to_jsonb(case when v_tech ? (p.value->>'id') then 'unlocked' when v_active->>'id'=p.value->>'id' then 'researching' when coalesce((v_levels->>(p.value->>'department'))::integer,0)>=(p.value->>'requiredLevel')::integer then 'available' else 'locked' end)),array['finishAt'],case when v_active->>'id'=p.value->>'id' then coalesce(v_active->'finishAt','null'::jsonb) else 'null'::jsonb end),array['remainingSeconds'],to_jsonb(case when v_active->>'id'=p.value->>'id' then greatest(0,ceil(extract(epoch from ((v_active->>'finishAt')::timestamptz-clock_timestamp())))::integer) else 0 end)) as item
  from jsonb_array_elements(v_catalog) p(value)
 ) q;
 return jsonb_build_object('baseLevel',v_base_level,'baseXp',v_state.total_upgrades,'baseXpNext',case when v_base_level>=50 then 50 else v_state.total_upgrades+1 end,
 'resources',jsonb_build_object('alloy',v_state.alloy,'data',v_state.data_cores,'energy',v_state.energy_cells),'departments',v_departments,
 'upgradeCosts',jsonb_build_object('alloy',greatest(10,35-v_arsenal*2-case when v_tech ? 'arsenal_blueprint' then 5 else 0 end-case when v_tech ? 'recycling_matrix' then 10 else 0 end),'data',greatest(8,20-v_lab*2-case when v_tech ? 'lab_optimization' then 5 else 0 end),'energy',greatest(6,15-v_security*2-case when v_tech ? 'fortress_grid' then 5 else 0 end-case when v_tech ? 'thermal_regulator' then 10 else 0 end)),
 'missions',jsonb_build_array(
  jsonb_build_object('id','supply','title','КАРАВАН СНАБЖЕНИЯ','description','Прими поставку материалов для строительства.','reward',jsonb_build_object('alloy',80+(v_logistics*10)+case when v_tech ? 'logistics_network' then 25 else 0 end+case when v_tech ? 'strategic_reserve' then 35 else 0 end,'data',20,'energy',15),'claimed','supply'=any(array(select jsonb_array_elements_text(v_state.claimed_missions)))),
  jsonb_build_object('id','research','title','НАУЧНЫЙ ОТЧЁТ','description','Заверши анализ данных исследовательского отдела.','reward',jsonb_build_object('alloy',25,'data',60+(v_intel*5)+case when v_tech ? 'signal_analysis' then 15 else 0 end+case when v_tech ? 'deep_scan' then 25 else 0 end,'energy',20),'claimed','research'=any(array(select jsonb_array_elements_text(v_state.claimed_missions)))),
  jsonb_build_object('id','drill','title','ТРЕНИРОВКА ГАРНИЗОНА','description','Проведи плановую проверку систем безопасности.','reward',jsonb_build_object('alloy',35,'data',25,'energy',55+case when v_tech ? 'reactor_efficiency' then 15 else 0 end),'claimed','drill'=any(array(select jsonb_array_elements_text(v_state.claimed_missions))))
 ),'claimedMissions',v_state.claimed_missions,'milestones',v_bonus->'milestones','totalUpgrades',v_state.total_upgrades,'researchProjects',coalesce(v_project_rows,'[]'::jsonb),'activeResearch',v_active,'unlockedTechnologies',v_tech,'updatedAt',v_state.updated_at);
end;$function$

revoke all on function public.bc_command_center_action(text,text,text) from public, anon;
grant execute on function public.bc_command_center_action(text,text,text) to authenticated;
