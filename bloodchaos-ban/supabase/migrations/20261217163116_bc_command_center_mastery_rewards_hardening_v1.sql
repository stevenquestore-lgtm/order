-- COMMAND CENTER · mastery reward blueprint and durable weekly defense events
create table if not exists public.bc_command_center_defense_events(event_id bigint generated always as identity primary key,user_id uuid not null references auth.users(id) on delete cascade,alert_date date not null,success boolean not null,created_at timestamptz not null default clock_timestamp(),unique(user_id,alert_date));
alter table public.bc_command_center_defense_events enable row level security;
revoke all on public.bc_command_center_defense_events from public,anon,authenticated;
CREATE OR REPLACE FUNCTION public.bc_command_center_track_defense_event()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
 if new.last_alert_date is not null and (old.last_alert_date is distinct from new.last_alert_date or old.last_alert_result is distinct from new.last_alert_result) then
  insert into public.bc_command_center_defense_events(user_id,alert_date,success) values(new.user_id,new.last_alert_date,coalesce(new.last_alert_result->>'success','false')='true')
  on conflict(user_id,alert_date) do update set success=excluded.success,created_at=clock_timestamp();
 end if; return new;
end;$function$
;
revoke all on function public.bc_command_center_track_defense_event() from public,anon,authenticated;
drop trigger if exists bc_cc_track_defense_event on public.bc_command_center_defense_state;
create trigger bc_cc_track_defense_event after update of last_alert_date,last_alert_result on public.bc_command_center_defense_state for each row execute function public.bc_command_center_track_defense_event();
insert into public.bc_command_center_defense_events(user_id,alert_date,success) select user_id,last_alert_date,coalesce(last_alert_result->>'success','false')='true' from public.bc_command_center_defense_state where last_alert_date is not null on conflict(user_id,alert_date) do update set success=excluded.success;
CREATE OR REPLACE FUNCTION public.bc_armory_action(p_action text DEFAULT 'load'::text, p_kit_id text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
 u uuid:=auth.uid(); a text:=lower(coalesce(p_action,'load')); k text:=lower(coalesce(p_kit_id,'')); s public.bc_command_center_state%rowtype;
 catalog jsonb:=jsonb_build_array(
 jsonb_build_object('id','bp01','operationId','op01','name','ПЕРЕХВАТЧИК СИГНАЛА','rarity','common','rarityLabel','ОБЫЧНЫЙ','description','Схема компактного анализатора частот.'),
 jsonb_build_object('id','bp02','operationId','op02','name','ПОЛИГОННЫЙ ПРИЦЕЛ','rarity','rare','rarityLabel','РЕДКИЙ','description','Оптический модуль для точного наведения.'),
 jsonb_build_object('id','bp03','operationId','op03','name','ШИФРОВАЛЬНЫЙ КЛЮЧ','rarity','epic','rarityLabel','ЭПИЧЕСКИЙ','description','Ключ к закрытым разведывательным протоколам.'),
 jsonb_build_object('id','bp04','operationId','op04','name','УСИЛЕННЫЙ ЗАТВОР','rarity','common','rarityLabel','ОБЫЧНЫЙ','description','Чертёж усиленного оружейного механизма.'),
 jsonb_build_object('id','bp05','operationId','op05','name','БАЛЛИСТИЧЕСКИЙ КОМПЕНСАТОР','rarity','rare','rarityLabel','РЕДКИЙ','description','Стабилизатор тяжёлых боевых модулей.'),
 jsonb_build_object('id','bp06','operationId','op06','name','ТАКТИЧЕСКИЙ ЭНЕРГОБЛОК','rarity','epic','rarityLabel','ЭПИЧЕСКИЙ','description','Энергоузел штурмового комплекта.'),
 jsonb_build_object('id','bp07','operationId','op07','name','БРОНЕПАНЕЛЬ СТРАЖА','rarity','rare','rarityLabel','РЕДКИЙ','description','Сегмент композитной защиты босса-стража.'),
 jsonb_build_object('id','bp08','operationId','op08','name','ЯДРО АВТОНОМНОСТИ','rarity','epic','rarityLabel','ЭПИЧЕСКИЙ','description','Схема автономного питания экипировки.'),
 jsonb_build_object('id','bp09','operationId','op09','name','ПЕЧАТЬ БУНКЕРА','rarity','legendary','rarityLabel','ЛЕГЕНДАРНЫЙ','description','Редчайшая печать из глубинного хранилища.'),
 jsonb_build_object('id','bp10','operationId','op10','name','ПРОТОКОЛ BLOOD','rarity','mythic','rarityLabel','МИФИЧЕСКИЙ','description','Финальный чертёж проекта BLOODCHAOS.'),
 jsonb_build_object('id','bp11','operationId','mastery','name','АРХИТЕКТУРНЫЙ ЧЕРТЁЖ','rarity','mythic','rarityLabel','МИФИЧЕСКИЙ','description','Уникальная схема за полное развитие пяти отделов.'));
begin
 if u is null then raise exception 'Войди в аккаунт командира.' using errcode='42501'; end if;
 perform 1 from public.profiles p where p.id=u for update;
 if not found then raise exception 'Профиль командира не найден.'; end if;
 if public.bc_user_is_restricted('account_lock') then raise exception 'Аккаунт ограничен.' using errcode='42501'; end if;
 insert into public.bc_command_center_state(user_id) values(u) on conflict(user_id) do nothing;
 select * into s from public.bc_command_center_state where user_id=u for update;
 if a='equip' then
  if k not in ('recon_kit','assault_kit','warden_kit') then raise exception 'Неизвестный комплект.'; end if;
  if coalesce(s.unlocked_kits,'{}'::jsonb)->>k is distinct from 'true' then raise exception 'Сначала собери все чертежи комплекта.'; end if;
  update public.bc_command_center_state set equipped_kit=k,updated_at=clock_timestamp() where user_id=u returning * into s;
 elsif a='unequip' then
  update public.bc_command_center_state set equipped_kit=null,updated_at=clock_timestamp() where user_id=u returning * into s;
 elsif a<>'load' then raise exception 'Неизвестное действие архива.'; end if;
 return jsonb_build_object('blueprints',catalog,'inventory',coalesce(s.blueprint_inventory,'[]'::jsonb),'unlockedKits',coalesce(s.unlocked_kits,'{}'::jsonb),'equippedKit',s.equipped_kit,
 'kits',jsonb_build_array(
 jsonb_build_object('id','recon_kit','name','РАЗВЕДЧИК','subtitle','RECON KIT','description','+10% BCOIN за операции 01–03 · +15% урона Стражу архива · +10% награды Шифровой комнаты · +1 попытка в каждом ежедневном испытании.','requires',jsonb_build_array('bp01','bp02','bp03')),
 jsonb_build_object('id','assault_kit','name','ШТУРМОВИК','subtitle','ASSAULT KIT','description','+10% BCOIN за операции 04–06 · +15% урона Сборщику · +10% награды Запечатанного архива · +1 BC за верный ответ.','requires',jsonb_build_array('bp04','bp05','bp06')),
 jsonb_build_object('id','warden_kit','name','СТРАЖ','subtitle','WARDEN KIT','description','+10% BCOIN за операции 07–10 · +15% урона Ядру · −15% входящего урона в боях с боссами · +10% награды Ядра бункера · +2 BC к дневному бонусу.','requires',jsonb_build_array('bp07','bp08','bp09','bp10'))));
end;$function$
;
revoke all on function public.bc_armory_action(text,text) from public,anon;
grant execute on function public.bc_armory_action(text,text) to authenticated;
CREATE OR REPLACE FUNCTION public.bc_command_center_mastery_action(p_action text DEFAULT 'load'::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
 u uuid:=auth.uid(); a text:=lower(coalesce(p_action,'load')); s public.bc_command_center_state%rowtype;
 lv jsonb; all_max boolean; tech_count integer; blueprint_count integer; base_level integer;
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
 base_level:=least(50,1+s.total_upgrades);
 project_ready:=all_max and s.department_mastery_claimed and base_level>=50 and tech_count>=10 and blueprint_count>=10;
 if a='claim_mastery' then
  if not all_max then raise exception 'Сначала доведи все пять отделов до 10 уровня.'; end if;
  if s.department_mastery_claimed then raise exception 'Медаль полного развития уже получена.'; end if;
  update public.bc_command_center_state set department_mastery_claimed=true,alloy=alloy+500,data_cores=data_cores+250,energy_cells=energy_cells+250,blueprint_inventory=case when coalesce(blueprint_inventory,'[]'::jsonb) ? 'bp11' then coalesce(blueprint_inventory,'[]'::jsonb) else coalesce(blueprint_inventory,'[]'::jsonb)||'[\"bp11\"]'::jsonb end,updated_at=clock_timestamp() where user_id=u returning * into s;
  blueprint_count:=jsonb_array_length(coalesce(s.blueprint_inventory,'[]'::jsonb));
  project_ready:=base_level>=50 and tech_count>=10 and blueprint_count>=10;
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
  'baseLevel',base_level,'technologyCount',tech_count,'blueprintCount',blueprint_count,'projectUnlocked',project_ready,
  'projectStartedAt',s.project_blood_started_at,'projectCompletedAt',s.project_blood_completed_at,'projectSecondsLeft',seconds_left,
  'projectCanComplete',s.project_blood_started_at is not null and s.project_blood_completed_at is null and seconds_left=0,
  'projectReward',jsonb_build_object('alloy',1500,'data',1000,'energy',1000),'serverTime',clock_timestamp(),
  'actionResult',case when a in ('claim_mastery','start_project','complete_project') then a else null end);
end;
$function$
;
revoke all on function public.bc_command_center_mastery_action(text) from public,anon;
grant execute on function public.bc_command_center_mastery_action(text) to authenticated;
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
 intel:=(select count(*)::integer from public.bc_underground_collection x where x.user_id=u and x.found_at>=w::timestamptz);
 lab:=(select count(*)::integer from public.bc_command_center_research_events x where x.user_id=u and x.completed_at>=w::timestamptz);
 arsenal:=(select count(*)::integer from public.bc_underground_boss_battles x where x.user_id=u and x.state='won' and x.finished_at>=w::timestamptz);
 logistics:=(select count(*)::integer from public.bc_underground_claims x where x.user_id=u and x.claimed_at>=w::timestamptz);
 security_count:=(select count(*)::integer from public.bc_command_center_defense_events x where x.user_id=u and x.alert_date>=w and x.success);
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
  select 'intel'::text id,'РАЗВЕДКА'::text department,'ТРИ СЛЕДА'::text title,'Найди 3 секретных предмета в комнатах UNDERGROUND за эту неделю.'::text description,intel progress,3 target,jsonb_build_object('alloy',120,'data',100,'energy',40) reward,1 sort
  union all select 'laboratory','ЛАБОРАТОРИЯ','НАУЧНЫЙ ПРОРЫВ','Заверши 2 исследования COMMAND CENTER за неделю.',lab,2,jsonb_build_object('alloy',80,'data',180,'energy',60),2
  union all select 'arsenal','АРСЕНАЛ','ОХОТА НА БОССОВ','Победи 2 боссов UNDERGROUND за неделю.',arsenal,2,jsonb_build_object('alloy',180,'data',70,'energy',70),3
  union all select 'logistics','ЛОГИСТИКА','МАРШРУТЫ СНАБЖЕНИЯ','Забери награды за 3 операции UNDERGROUND за неделю.',logistics,3,jsonb_build_object('alloy',220,'data',60,'energy',60),4
  union all select 'security','БЕЗОПАСНОСТЬ','НЕДЕЛЯ БЕЗ ПРОБОИН','Успешно отрази хотя бы одну тревогу штаба на этой неделе.',coalesce(security_count,0),1,jsonb_build_object('alloy',80,'data',80,'energy',180),5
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
