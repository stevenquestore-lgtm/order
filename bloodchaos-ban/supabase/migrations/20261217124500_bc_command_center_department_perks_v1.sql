create or replace function public.bc_command_center_action(p_action text default 'load',p_department text default null,p_mission_id text default null)
returns jsonb language plpgsql security definer set search_path='' as $function$
declare
 v_user uuid:=auth.uid(); v_action text:=lower(coalesce(p_action,'load')); v_department text:=lower(coalesce(p_department,'')); v_mission text:=lower(coalesce(p_mission_id,''));
 v_state public.bc_command_center_state%rowtype; v_levels jsonb; v_level integer; v_alloy_cost integer; v_data_cost integer; v_energy_cost integer; v_rewards jsonb; v_departments jsonb; v_base_level integer; v_bonus jsonb;
 v_intel integer; v_lab integer; v_arsenal integer; v_logistics integer; v_security integer;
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
 v_levels:=v_state.department_levels;
 v_intel:=coalesce((v_levels->>'intel')::integer,0); v_lab:=coalesce((v_levels->>'laboratory')::integer,0);
 v_arsenal:=coalesce((v_levels->>'arsenal')::integer,0); v_logistics:=coalesce((v_levels->>'logistics')::integer,0);
 v_security:=coalesce((v_levels->>'security')::integer,0);
 if v_action='claim_mission' then
  if v_mission not in ('supply','research','drill') then raise exception 'Неизвестная операция штаба.'; end if;
  if v_mission=any(array(select jsonb_array_elements_text(v_state.claimed_missions))) then raise exception 'Награда за эту операцию уже получена сегодня.'; end if;
  v_rewards:=case v_mission when 'supply' then jsonb_build_object('alloy',80+(v_logistics*10),'data',20,'energy',15)
   when 'research' then jsonb_build_object('alloy',25,'data',60+(v_intel*5),'energy',20)
   else jsonb_build_object('alloy',35,'data',25,'energy',55) end;
  update public.bc_command_center_state set alloy=alloy+(v_rewards->>'alloy')::integer,data_cores=data_cores+(v_rewards->>'data')::integer,energy_cells=energy_cells+(v_rewards->>'energy')::integer,claimed_missions=claimed_missions||jsonb_build_array(v_mission),updated_at=clock_timestamp() where user_id=v_user returning * into v_state;
 elsif v_action='upgrade' then
  if v_department not in ('intel','laboratory','arsenal','logistics','security') then raise exception 'Неизвестный отдел штаба.'; end if;
  v_level:=coalesce((v_state.department_levels->>v_department)::integer,0);
  if v_level>=10 then raise exception 'Этот отдел уже достиг максимального уровня.'; end if;
  v_alloy_cost:=greatest(10,35+v_level*20-v_arsenal*2); v_data_cost:=greatest(8,20+v_level*15-v_lab*2); v_energy_cost:=greatest(6,15+v_level*12-v_security*2);
  if v_state.alloy<v_alloy_cost or v_state.data_cores<v_data_cost or v_state.energy_cells<v_energy_cost then raise exception 'Недостаточно ресурсов. Собери ежедневные поставки штаба.'; end if;
  v_levels:=jsonb_set(v_state.department_levels,array[v_department],to_jsonb(v_level+1),true);
  update public.bc_command_center_state set department_levels=v_levels,alloy=alloy-v_alloy_cost,data_cores=data_cores-v_data_cost,energy_cells=energy_cells-v_energy_cost,total_upgrades=total_upgrades+1,updated_at=clock_timestamp() where user_id=v_user returning * into v_state;
 elsif v_action<>'load' then raise exception 'Неизвестное действие COMMAND CENTER.'; end if;
 v_levels:=v_state.department_levels;
 v_intel:=coalesce((v_levels->>'intel')::integer,0); v_lab:=coalesce((v_levels->>'laboratory')::integer,0);
 v_arsenal:=coalesce((v_levels->>'arsenal')::integer,0); v_logistics:=coalesce((v_levels->>'logistics')::integer,0);
 v_security:=coalesce((v_levels->>'security')::integer,0);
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
 return jsonb_build_object('baseLevel',v_base_level,'baseXp',v_state.total_upgrades,'baseXpNext',case when v_base_level>=50 then 50 else v_state.total_upgrades+1 end,
 'resources',jsonb_build_object('alloy',v_state.alloy,'data',v_state.data_cores,'energy',v_state.energy_cells),'departments',v_departments,
 'upgradeCosts',jsonb_build_object('alloy',greatest(10,35-v_arsenal*2),'data',greatest(8,20-v_lab*2),'energy',greatest(6,15-v_security*2)),
 'missions',jsonb_build_array(
  jsonb_build_object('id','supply','title','КАРАВАН СНАБЖЕНИЯ','description','Прими поставку материалов для строительства.','reward',jsonb_build_object('alloy',80+(v_logistics*10),'data',20,'energy',15),'claimed','supply'=any(array(select jsonb_array_elements_text(v_state.claimed_missions)))),
  jsonb_build_object('id','research','title','НАУЧНЫЙ ОТЧЁТ','description','Заверши анализ данных исследовательского отдела.','reward',jsonb_build_object('alloy',25,'data',60+(v_intel*5),'energy',20),'claimed','research'=any(array(select jsonb_array_elements_text(v_state.claimed_missions)))),
  jsonb_build_object('id','drill','title','ТРЕНИРОВКА ГАРНИЗОНА','description','Проведи плановую проверку систем безопасности.','reward',jsonb_build_object('alloy',35,'data',25,'energy',55),'claimed','drill'=any(array(select jsonb_array_elements_text(v_state.claimed_missions))))
 ),'claimedMissions',v_state.claimed_missions,'milestones',v_bonus->'milestones','totalUpgrades',v_state.total_upgrades,'updatedAt',v_state.updated_at);
end;$function$;
revoke all on function public.bc_command_center_action(text,text,text) from public,anon;
grant execute on function public.bc_command_center_action(text,text,text) to authenticated;