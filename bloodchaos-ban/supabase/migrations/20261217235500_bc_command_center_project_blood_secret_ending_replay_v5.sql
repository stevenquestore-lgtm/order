CREATE OR REPLACE FUNCTION public.bc_command_center_project_blood_campaign_action(p_action text DEFAULT 'load'::text, p_choice text DEFAULT NULL::text, p_combat_action text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
 v_user uuid:=auth.uid();
 v_action text:=lower(coalesce(p_action,'load'));
 v_choice text:=lower(coalesce(p_choice,''));
 v_combat text:=lower(coalesce(p_combat_action,''));
 v_state public.bc_command_center_project_blood_campaign%rowtype;
 v_base public.bc_command_center_state%rowtype;
 v_progress integer:=0;
 v_target integer:=1;
 v_objective boolean:=false;
 v_details jsonb:='[]'::jsonb;
 v_allowed text[];
 v_reward jsonb;
 v_damage integer:=0;
 v_enemy_damage integer:=0;
 v_project_done boolean:=false;
 v_bosses jsonb;
 v_departments jsonb;
 v_story text;
 v_title text;
 v_choice_label text;
 v_scene jsonb;
 v_energy_cost integer:=0;
 v_room_id text:=lower(coalesce(p_combat_action,''));
 v_clue_count integer:=0;
 v_clue_title text;
 v_clue_text text;
begin
 if v_user is null then raise exception 'Войди в аккаунт командира.' using errcode='42501'; end if;
 if v_action not in ('load','choose','advance','ack_scene','start_final','restart_final','combat','inspect_clue','reveal_identity') then
  raise exception 'Неизвестное действие секретной операции.';
 end if;
 perform 1 from public.profiles p where p.id=v_user for update;
 if not found then raise exception 'Профиль командира не найден.'; end if;
 if public.bc_user_is_restricted('account_lock') then raise exception 'Аккаунт ограничен.' using errcode='42501'; end if;
 insert into public.bc_command_center_state(user_id) values(v_user) on conflict(user_id) do nothing;
 select * into v_base from public.bc_command_center_state where user_id=v_user for update;
 insert into public.bc_command_center_project_blood_campaign(user_id) values(v_user) on conflict(user_id) do nothing;
 select * into v_state from public.bc_command_center_project_blood_campaign where user_id=v_user for update;

 v_project_done:=v_base.project_blood_completed_at is not null;
 if v_state.pending_scene is not null and v_action not in ('load','ack_scene') then
  raise exception 'Сначала прослушай и подтверди перехват противника.';
 end if;
 if v_action='ack_scene' then
  if v_state.pending_scene is null then raise exception 'Нет ожидающего перехвата.'; end if;
  update public.bc_command_center_project_blood_campaign set pending_scene=null,updated_at=clock_timestamp()
   where user_id=v_user returning * into v_state;
 elsif v_action='inspect_clue' then
  if v_room_id not in ('maintenance_bay','observation_vault','origin_chamber') then raise exception 'Неизвестная секретная комната.'; end if;
  if v_room_id='maintenance_bay' and v_state.current_phase<2 then raise exception 'Комната обслуживания откроется после первой фазы.'; end if;
  if v_room_id='observation_vault' and v_state.current_phase<3 then raise exception 'Наблюдательный архив откроется после второй фазы.'; end if;
  if v_room_id='origin_chamber' and (v_state.current_phase<5 or not v_project_done) then raise exception 'Камера истоков пока запечатана.'; end if;
  if v_room_id='maintenance_bay' then
   if v_choice='service_log' then v_clue_title:='ЖУРНАЛ ОБСЛУЖИВАНИЯ';v_clue_text:='В журнале указано, что команды противника получали приказы из внутреннего командного узла. Подпись автора удалена вручную.';
   elsif v_choice='voiceprint' then v_clue_title:='ФРАГМЕНТ ГОЛОСА';v_clue_text:='Спектр голоса совпадает с первым командиром комплекса. Запись датирована за годы до создания нынешней сети.';
   else raise exception 'Такой улики нет в комнате обслуживания.'; end if;
  elsif v_room_id='observation_vault' then
   if v_choice='founder_manifest' then v_clue_title:='МАНИФЕСТ ОСНОВАТЕЛЯ';v_clue_text:='Манифест подтверждает: первый командир не погиб при эвакуации. Его личность была перенесена в центральный протокол.';
   elsif v_choice='operator_badge' then v_clue_title:='ЖЕТОН ОПЕРАТОРА';v_clue_text:='Жетон принадлежал основателю BLOOD. Он открывает не внешний шлюз, а доступ к исходному ядру.';
   else raise exception 'Такой улики нет в наблюдательном архиве.'; end if;
  else
   if v_choice='identity_key' then v_clue_title:='КЛЮЧ ЛИЧНОСТИ';v_clue_text:='Ключ раскрывает имя: АРХИТЕКТОР НУЛЕВОГО ПРОТОКОЛА — ПЕРВЫЙ КОМАНДИР BLOOD, цифровая копия личности основателя.';
   elsif v_choice='origin_record' then v_clue_title:='ПЕРВАЯ ЗАПИСЬ';v_clue_text:='Противник не захватил систему. Он её создал. Все атаки были проверкой преемника, которому основатель пытался передать командование.';
   else raise exception 'Такой улики нет в камере истоков.'; end if;
  end if;
  if not (v_state.secret_clues ? v_choice) then
   update public.bc_command_center_project_blood_campaign
    set secret_clues=secret_clues||jsonb_build_array(v_choice),updated_at=clock_timestamp()
    where user_id=v_user returning * into v_state;
   v_scene:=jsonb_build_object('id','clue-'||v_choice,'kind','clue','phase',v_state.current_phase,
    'title','СЕКРЕТНАЯ УЛИКА · '||v_clue_title,'speaker','КРИПТОАНАЛИТИЧЕСКИЙ ОТЧЁТ',
    'transcript',v_clue_text,'impact','УЛИКА ДОБАВЛЕНА В ДОСЬЕ PROJECT BLOOD');
   update public.bc_command_center_project_blood_campaign
    set scene_archive=scene_archive||jsonb_build_array(v_scene),updated_at=clock_timestamp()
    where user_id=v_user returning * into v_state;
  end if;
 elsif v_action='reveal_identity' then
  select jsonb_array_length(v_state.secret_clues) into v_clue_count;
  if v_clue_count<6 then raise exception 'Недостаточно доказательств: собрано % / 6 улик.',v_clue_count; end if;
  if v_state.current_phase<5 or not v_project_done then raise exception 'Сначала доберись до последней фазы и заверши PROJECT BLOOD.'; end if;
  if not (v_state.choices ? '5') then raise exception 'Сначала выбери судьбу ядра.'; end if;
  if v_state.secret_identity_revealed then raise exception 'Личность противника уже раскрыта.'; end if;
  update public.bc_command_center_project_blood_campaign
   set secret_identity_revealed=true,secret_ending_unlocked=(choices->>'5'='contain_core'),updated_at=clock_timestamp()
   where user_id=v_user returning * into v_state;
  if v_state.battle_state='won' and v_state.secret_ending_unlocked then
   v_scene:=jsonb_build_object(
    'id','final-ending-secret-architect','kind','ending','phase',5,
    'title','СКРЫТАЯ КОНЦОВКА · ПЕРВЫЙ КОМАНДИР',
    'speaker','АРХИТЕКТОР НУЛЕВОГО ПРОТОКОЛА',
    'transcript','Личность подтверждена: Архитектор Нулевого Протокола — первый командир BLOOD. Он не управлял армией извне: он создал комплекс, сеть и все испытания. Ты запечатываешь ядро, но не уничтожаешь его память. На последнем экране появляется новый приказ: «ПЕРЕДАЧА КОМАНДОВАНИЯ ЗАВЕРШЕНА». Теперь BLOOD принадлежит тебе.',
    'impact','ТРЕТЬЯ КОНЦОВКА ОТКРЫТА ПОСЛЕ ЗАВЕРШЕНИЯ ОСНОВНОЙ ОПЕРАЦИИ');
   update public.bc_command_center_project_blood_campaign
    set pending_scene=v_scene,scene_archive=scene_archive||jsonb_build_array(v_scene),updated_at=clock_timestamp()
    where user_id=v_user returning * into v_state;
  end if;
 elsif v_action='choose' then
  v_allowed:=case v_state.current_phase
   when 1 then array['follow_signal','erase_trace']
   when 2 then array['copy_archive','purge_archive']
   when 3 then array['unify_departments','isolate_departments']
   when 4 then array['evacuate_squad','hold_position']
   else array['contain_core','destroy_core'] end;
  if not (v_choice=any(v_allowed)) then raise exception 'Неизвестное сюжетное решение.'; end if;
  if v_state.choices ? v_state.current_phase::text then raise exception 'Решение этой фазы уже зафиксировано.'; end if;
  v_scene:=jsonb_build_object(
   'id','choice-'||v_state.current_phase::text||'-'||v_choice,'kind','intercept','phase',v_state.current_phase,
   'title',case v_state.current_phase when 1 then 'ПЕРЕХВАТ · ЧАСТОТА 09' when 2 then 'ПЕРЕХВАТ · ЧЁРНЫЙ АРХИВ' when 3 then 'ПЕРЕХВАТ · ПЯТЬ КАНАЛОВ' when 4 then 'ПЕРЕХВАТ · ПЕРИМЕТР' else 'ПЕРЕХВАТ · ПОСЛЕДНИЙ ПРИКАЗ' end,
   'speaker',case when v_state.current_phase in (1,4) then 'НЕИЗВЕСТНЫЙ ОПЕРАТОР' when v_state.current_phase=2 then 'АРХИВАРИУС' when v_state.current_phase=3 then 'СЕТЬ ПРОТИВНИКА' else 'ГОЛОС ИЗ ЯДРА' end,
   'transcript',case v_state.current_phase
    when 1 then case v_choice when 'follow_signal' then 'Они идут по маяку. Пусть думают, что нашли настоящий вход. Перевести группу «Призрак» на резервный тоннель.' else 'Маяк погас. Они стёрли след, но не знают, что резервный канал уже активен. Начать зачистку.' end
    when 2 then case v_choice when 'copy_archive' then 'Копия архива ушла наружу. Повторяю: уничтожить оригинал и сменить ключи. Они не должны понять, что получили неполные данные.' else 'Архив уничтожен? Нет. Протокол восстановления уже запущен. Ядро получит резервную копию.' end
    when 3 then case v_choice when 'unify_departments' then 'Пять отделов синхронизировались. Их сеть стала быстрее. Перегрузить центральный канал, пока они не закончили.' else 'Они разделили контуры. Хорошо. Изолированные узлы легче отключать по одному. Начать атаку на логистику.' end
    when 4 then case v_choice when 'evacuate_squad' then 'Группа отходит. Периметр открыт, но командир сохранил людей. Запустить преследование.' else 'Они держат позицию. Потери не имеют значения. Поднять мощность защитного ядра.' end
    else case v_choice when 'contain_core' then 'Командир пытается запечатать нас. Контур удержания не выдержит полной нагрузки. Перенаправить питание в реактор.' else 'Он выбрал уничтожение. Значит, пусть увидит, что именно собирается стереть. Открыть шлюз.' end
   end,
   'voice',case v_state.current_phase when 2 then 'АРХИВАРИУС' when 3 then 'СЕТЬ ПРОТИВНИКА' else 'НЕИЗВЕСТНЫЙ ОПЕРАТОР' end,
   'impact',case v_state.current_phase
    when 1 then case v_choice when 'follow_signal' then 'ПРЕИМУЩЕСТВО: разведка вычисляет уязвимость ядра. Прочность босса в финале будет ниже.' else 'ПРЕИМУЩЕСТВО: скрытый след затруднит контратаку противника.' end
    when 2 then case v_choice when 'copy_archive' then 'ПРЕИМУЩЕСТВО: скопированные схемы усиливают боевые удары.' else 'ПРЕИМУЩЕСТВО: уничтоженный архив ослабляет входящий урон.' end
    when 3 then case v_choice when 'unify_departments' then 'ПРЕИМУЩЕСТВО: общая сеть снижает расход энергии приказов.' else 'ПРЕИМУЩЕСТВО: изоляция контуров снижает урон контратаки.' end
    when 4 then case v_choice when 'evacuate_squad' then 'ПРЕИМУЩЕСТВО: спасённая группа прикрывает командира.' else 'ПРЕИМУЩЕСТВО: удержанный периметр усиливает атаки, но повышает риск.' end
    else case v_choice when 'contain_core' then 'ПРЕИМУЩЕСТВО: запечатывание ослабляет контратаку ядра.' else 'ПРЕИМУЩЕСТВО: разрушительный протокол наносит ядру дополнительный стартовый урон, но усиливает его ответ.' end
   end
  );
  update public.bc_command_center_project_blood_campaign
   set choices=jsonb_set(choices,array[v_state.current_phase::text],to_jsonb(v_choice),true),
    pending_scene=v_scene,scene_archive=scene_archive||jsonb_build_array(v_scene),updated_at=clock_timestamp()
   where user_id=v_user returning * into v_state;
 elsif v_action='advance' then
  if v_state.current_phase=5 then raise exception 'Последняя фаза завершается в финальном бою.'; end if;
  if not (v_state.choices ? v_state.current_phase::text) then raise exception 'Сначала зафиксируй решение командира.'; end if;
  if v_state.current_phase=1 then
   select count(distinct collectible_id)::integer into v_progress from public.bc_underground_collection where user_id=v_user;
   v_target:=3;
  elsif v_state.current_phase=2 then
   select count(distinct technology_id)::integer into v_progress from public.bc_command_center_research_events where user_id=v_user;
   v_target:=3;
  elsif v_state.current_phase=3 then
   select count(distinct operation_id)::integer into v_progress from public.bc_command_center_department_operation_events where user_id=v_user;
   v_target:=5;
  else
   select count(distinct boss_id)::integer into v_progress from public.bc_underground_boss_battles
    where user_id=v_user and state='won' and boss_id in ('guardian','warden','core');
   v_target:=3;
  end if;
  if coalesce(v_progress,0)<v_target then raise exception 'Испытание ещё не завершено. Прогресс: % / %.',coalesce(v_progress,0),v_target; end if;
  v_reward:=case v_state.current_phase
   when 1 then jsonb_build_object('alloy',150,'data',100,'energy',50)
   when 2 then jsonb_build_object('alloy',200,'data',150,'energy',75)
   when 3 then jsonb_build_object('alloy',250,'data',150,'energy',100)
   else jsonb_build_object('alloy',300,'data',200,'energy',150) end;
  update public.bc_command_center_state set
   alloy=alloy+(v_reward->>'alloy')::integer,
   data_cores=data_cores+(v_reward->>'data')::integer,
   energy_cells=energy_cells+(v_reward->>'energy')::integer,
   updated_at=clock_timestamp()
   where user_id=v_user returning * into v_base;
  v_scene:=jsonb_build_object(
   'id','interlude-'||v_state.current_phase::text,'kind','interlude','phase',v_state.current_phase,
   'title',case v_state.current_phase when 1 then 'СЕКРЕТНАЯ СЦЕНА · ПУСТОЙ ТОННЕЛЬ' when 2 then 'СЕКРЕТНАЯ СЦЕНА · КОМНАТА НУЛЯ' when 3 then 'СЕКРЕТНАЯ СЦЕНА · ПЯТЬ ДВЕРЕЙ' else 'СЕКРЕТНАЯ СЦЕНА · ПОСЛЕДНИЙ ЭВАКУАЦИОННЫЙ КОРИДОР' end,
   'speaker','ОПЕРАТИВНЫЙ ЖУРНАЛ BLOOD',
   'transcript',case v_state.current_phase
    when 1 then 'Координаты совпали. За стеной тоннеля обнаружена дверь без маркировки. На внутренней стороне свежая царапина: «НЕ ОТКРЫВАТЬ, ЕСЛИ СИГНАЛ ОТВЕЧАЕТ».'
    when 2 then 'В комнате ноль нет серверов. Только пять терминалов, каждый показывает прямую трансляцию из одного отдела COMMAND CENTER. Кто-то наблюдает за всеми нашими решениями в реальном времени.'
    when 3 then 'Пять ключей собрались в один протокол. На экране появляется запись командира, сделанная до начала операции. Он произносит код, которого ещё не мог знать.'
    else 'За последним шлюзом обнаружен пустой командный пункт. На столе лежит жетон эвакуированной группы. Если приказ был удерживать позицию, на стене остаётся только отметка о последнем рубеже.'
   end,
   'voice','СИСТЕМНЫЙ ЖУРНАЛ',
   'impact','СЦЕНА ЗАПИСАНА В НЕИЗМЕНЯЕМЫЙ АРХИВ ПРОХОЖДЕНИЯ'
  );
  update public.bc_command_center_project_blood_campaign
   set current_phase=current_phase+1,pending_scene=v_scene,scene_archive=scene_archive||jsonb_build_array(v_scene),updated_at=clock_timestamp()
   where user_id=v_user returning * into v_state;
 elsif v_action in ('start_final','restart_final') then
  if v_state.current_phase<>5 then raise exception 'Сначала заверши четыре предыдущие фазы.'; end if;
  if not v_project_done then raise exception 'Сначала заверши 24-часовую сборку PROJECT BLOOD.'; end if;
  if not (v_state.choices ? '5') then raise exception 'Сначала выбери судьбу ядра.'; end if;
  if v_action='start_final' and v_state.battle_state not in ('locked','lost') then raise exception 'Финальная операция уже начата или завершена.'; end if;
  if v_action='restart_final' and v_state.battle_state<>'lost' then raise exception 'Повторный запуск доступен только после поражения.'; end if;
  update public.bc_command_center_project_blood_campaign
   set battle_state='active',
    final_boss_hp=greatest(700,1100
     -case when choices->>'1'='follow_signal' then 150 else 0 end
     -case when choices->>'5'='destroy_core' then 100 else 0 end),
    commander_hp=700,combat_energy=100,combat_turn=0,updated_at=clock_timestamp()
   where user_id=v_user returning * into v_state;
 elsif v_action='combat' then
  if v_state.battle_state<>'active' then raise exception 'Финальный бой сейчас не активен.'; end if;
  if v_combat not in ('strike','heavy','guard') then raise exception 'Неизвестный боевой приказ.'; end if;
  if v_combat='strike' then v_damage:=125; v_energy_cost:=10;
  elsif v_combat='heavy' then v_damage:=230; v_energy_cost:=35;
  else v_damage:=55; v_energy_cost:=5; end if;
  if v_state.choices->>'2'='copy_archive' then v_damage:=v_damage+35; end if;
  if v_state.choices->>'4'='hold_position' then v_damage:=v_damage+30; end if;
  if v_state.choices->>'3'='unify_departments' then v_energy_cost:=greatest(0,v_energy_cost-5); end if;
  if v_combat='strike' and v_state.combat_energy<v_energy_cost then raise exception 'Недостаточно энергии для точного удара.'; end if;
  if v_combat='heavy' and v_state.combat_energy<v_energy_cost then raise exception 'Недостаточно энергии для тяжёлого удара.'; end if;
  if v_combat='guard' and v_state.combat_energy<v_energy_cost then raise exception 'Недостаточно энергии для защиты.'; end if;
  v_state.final_boss_hp:=greatest(0,v_state.final_boss_hp-v_damage);
  if v_state.final_boss_hp=0 then
   update public.bc_command_center_state set
    alloy=alloy+3000,data_cores=data_cores+2000,energy_cells=energy_cells+2000,
    blueprint_inventory=case when coalesce(blueprint_inventory,'[]'::jsonb) ? 'bp12'
     then coalesce(blueprint_inventory,'[]'::jsonb)
     else coalesce(blueprint_inventory,'[]'::jsonb)||'["bp12"]'::jsonb end,
    updated_at=clock_timestamp()
    where user_id=v_user returning * into v_base;
   v_scene:=jsonb_build_object(
    'id','final-ending-'||coalesce(v_state.choices->>'5','unknown'),'kind','ending','phase',5,
    'title',case when v_state.secret_ending_unlocked and v_state.secret_identity_revealed then 'СКРЫТАЯ КОНЦОВКА · ПЕРВЫЙ КОМАНДИР'
     when v_state.choices->>'5'='contain_core' then 'КОНЦОВКА · ТИХОЕ ЯДРО' else 'КОНЦОВКА · ПОСЛЕДНИЙ ВЗРЫВ' end,
    'speaker','ПОСЛЕДНЯЯ ЗАПИСЬ КОМАНДИРА',
    'transcript',case when v_state.secret_ending_unlocked and v_state.secret_identity_revealed then 'Личность подтверждена: Архитектор Нулевого Протокола — первый командир BLOOD. Он не управлял армией извне: он создал комплекс, сеть и все испытания. Ты запечатываешь ядро, но не уничтожаешь его память. На последнем экране появляется новый приказ: «ПЕРЕДАЧА КОМАНДОВАНИЯ ЗАВЕРШЕНА». Теперь BLOOD принадлежит тебе.'
     when v_state.choices->>'5'='contain_core' then 'Ядро запечатано. Внутри шлюза ещё слышен слабый сигнал, но теперь он принадлежит только нам. Операция BLOOD завершена. Не открывать этот объект снова.'
     else 'Ядро уничтожено. Сигнал оборвался вместе с комплексом. На секунду все каналы замолчали. Затем из пустоты пришёл один короткий ответ: «ПРИНЯТО».'
    end,
    'voice','КОМАНДИР',
    'impact','PROJECT BLOOD ЗАВЕРШЁН · BP12 BLOOD CORE RELIC ПЕРЕДАН В АРСЕНАЛ'
   );
   update public.bc_command_center_project_blood_campaign set
    battle_state='won',final_boss_hp=0,combat_energy=greatest(0,combat_energy-v_energy_cost),
    combat_turn=combat_turn+1,completed_at=clock_timestamp(),reward_claimed=true,
    pending_scene=v_scene,scene_archive=scene_archive||jsonb_build_array(v_scene),updated_at=clock_timestamp()
    where user_id=v_user returning * into v_state;
  else
   v_enemy_damage:=75+floor(random()*31)::integer;
   if v_state.final_boss_hp<=550 then v_enemy_damage:=v_enemy_damage+20; end if;
   if v_state.choices->>'1'='erase_trace' then v_enemy_damage:=v_enemy_damage-10; end if;
   if v_state.choices->>'2'='purge_archive' then v_enemy_damage:=v_enemy_damage-15; end if;
   if v_state.choices->>'3'='isolate_departments' then v_enemy_damage:=v_enemy_damage-20; end if;
   if v_state.choices->>'4'='evacuate_squad' then v_enemy_damage:=v_enemy_damage-20; end if;
   if v_state.choices->>'4'='hold_position' then v_enemy_damage:=v_enemy_damage+15; end if;
   if v_state.choices->>'5'='contain_core' then v_enemy_damage:=v_enemy_damage-20; end if;
   if v_state.choices->>'5'='destroy_core' then v_enemy_damage:=v_enemy_damage+15; end if;
   v_enemy_damage:=greatest(10,v_enemy_damage);
   if v_combat='guard' then v_enemy_damage:=greatest(15,round(v_enemy_damage*0.30)::integer); end if;
   v_state.commander_hp:=greatest(0,v_state.commander_hp-v_enemy_damage);
   if v_state.commander_hp=0 then
    update public.bc_command_center_project_blood_campaign set
     battle_state='lost',final_boss_hp=v_state.final_boss_hp,commander_hp=0,
     combat_energy=least(100,greatest(0,combat_energy-v_energy_cost+15)),
     combat_turn=combat_turn+1,updated_at=clock_timestamp()
     where user_id=v_user returning * into v_state;
   else
    update public.bc_command_center_project_blood_campaign set
     final_boss_hp=v_state.final_boss_hp,commander_hp=v_state.commander_hp,
     combat_energy=least(100,greatest(0,combat_energy-v_energy_cost+15)),
     combat_turn=combat_turn+1,updated_at=clock_timestamp()
     where user_id=v_user returning * into v_state;
   end if;
  end if;
 end if;

 -- Derive the current phase's objective exclusively from authoritative game records.
 if v_state.current_phase=1 then
  select count(distinct collectible_id)::integer into v_progress from public.bc_underground_collection where user_id=v_user;
  v_target:=3; v_title:='МЁРТВЫЙ СИГНАЛ';
  v_story:='На мёртвой частоте оживает позывной BLOOD. Три фрагмента сигнала спрятаны в секторах UNDERGROUND. Каждый найденный фрагмент раскрывает часть координат объекта, которого нет ни на одной карте.';
 elsif v_state.current_phase=2 then
  select count(distinct technology_id)::integer into v_progress from public.bc_command_center_research_events where user_id=v_user;
  v_target:=3; v_title:='ЧЁРНЫЙ АРХИВ';
  v_story:='Чёрный архив содержит зашифрованное досье на объект BLOOD. Его страницы повреждены, а ключи разбросаны по научным протоколам. Заверши три исследования COMMAND CENTER, чтобы восстановить цепочку.';
 elsif v_state.current_phase=3 then
  select count(distinct operation_id)::integer into v_progress from public.bc_command_center_department_operation_events where user_id=v_user;
  v_target:=5; v_title:='ПРОТОКОЛ ПЯТИ';
  v_story:='Сигнал активировал пять независимых контуров защиты. Разведка, лаборатория, арсенал, логистика и безопасность должны синхронизироваться. Выполни и забери по одной операции каждого отдела.';
  select coalesce(jsonb_agg(jsonb_build_object('id',d.id,'name',d.name,'complete',exists(
   select 1 from public.bc_command_center_department_operation_events e where e.user_id=v_user and e.operation_id=d.id
  )) order by d.sort),'[]'::jsonb) into v_details
  from (values('intel','РАЗВЕДКА',1),('laboratory','ЛАБОРАТОРИЯ',2),('arsenal','АРСЕНАЛ',3),('logistics','ЛОГИСТИКА',4),('security','БЕЗОПАСНОСТЬ',5)) d(id,name,sort);
 elsif v_state.current_phase=4 then
  select count(distinct boss_id)::integer into v_progress from public.bc_underground_boss_battles
   where user_id=v_user and state='won' and boss_id in ('guardian','warden','core');
  v_target:=3; v_title:='ПОСЛЕДНИЙ РУБЕЖ';
  v_story:='Вход в комплекс перекрыт тремя автономными хранителями. Страж архива охраняет внешний шлюз, Сборщик управляет системами комплекса, а Ядро бункера держит последний рубеж. Победи всех троих.';
  select coalesce(jsonb_agg(jsonb_build_object('id',b.id,'name',b.name,'defeated',exists(
   select 1 from public.bc_underground_boss_battles x where x.user_id=v_user and x.boss_id=b.id and x.state='won'
  )) order by b.sort),'[]'::jsonb) into v_details
  from (values('guardian','СТРАЖ АРХИВА',1),('warden','СБОРЩИК',2),('core','ЯДРО БУНКЕРА',3)) b(id,name,sort);
 else
  v_progress:=case when v_project_done then 1 else 0 end; v_target:=1; v_title:='КРОВЬ И СТАЛЬ';
  v_story:='Сборка PROJECT BLOOD завершена. За дверью — источник сигнала и последний командный протокол. Выбери судьбу ядра, подготовься к контратаке и заверши операцию.';
  v_details:='[]'::jsonb;
 end if;
 v_objective:=coalesce(v_progress,0)>=v_target;
 v_choice_label:=case v_state.choices->>v_state.current_phase::text
  when 'follow_signal' then 'ПРОСЛЕДИТЬ СИГНАЛ' when 'erase_trace' then 'СТЕРЕТЬ СЛЕД'
  when 'copy_archive' then 'СКОПИРОВАТЬ АРХИВ' when 'purge_archive' then 'УНИЧТОЖИТЬ АРХИВ'
  when 'unify_departments' then 'ОБЪЕДИНИТЬ ОТДЕЛЫ' when 'isolate_departments' then 'ИЗОЛИРОВАТЬ ОТДЕЛЫ'
  when 'evacuate_squad' then 'ЭВАКУИРОВАТЬ ГРУППУ' when 'hold_position' then 'УДЕРЖАТЬ ПОЗИЦИЮ'
  when 'contain_core' then 'ЗАПЕЧАТАТЬ ЯДРО' when 'destroy_core' then 'УНИЧТОЖИТЬ ЯДРО'
  else null end;
 select coalesce(jsonb_agg(jsonb_build_object('id',b.id,'name',b.name,'defeated',exists(
  select 1 from public.bc_underground_boss_battles x where x.user_id=v_user and x.boss_id=b.id and x.state='won'
 )) order by b.sort),'[]'::jsonb) into v_bosses
 from (values('guardian','СТРАЖ АРХИВА',1),('warden','СБОРЩИК',2),('core','ЯДРО БУНКЕРА',3)) b(id,name,sort);
 return jsonb_build_object(
  'phase',v_state.current_phase,'phaseTitle',v_title,'story',v_story,
  'progress',coalesce(v_progress,0),'target',v_target,'objectiveComplete',v_objective,'details',v_details,
  'choices',v_state.choices,'pendingScene',v_state.pending_scene,'sceneArchive',v_state.scene_archive,'selectedChoice',v_state.choices->>v_state.current_phase::text,'selectedChoiceLabel',v_choice_label,
  'choiceRequired',not (v_state.choices ? v_state.current_phase::text),
  'canAdvance',v_state.current_phase<5 and v_objective and (v_state.choices ? v_state.current_phase::text) and v_state.pending_scene is null,
  'bosses',v_bosses,'projectCompleted',v_project_done,
  'battle',jsonb_build_object('state',v_state.battle_state,'bossHp',v_state.final_boss_hp,'bossMaxHp',1100,
   'commanderHp',v_state.commander_hp,'commanderMaxHp',700,'energy',v_state.combat_energy,'turn',v_state.combat_turn),
  'campaignCompleted',v_state.completed_at is not null,'completedAt',v_state.completed_at,
  'rewardClaimed',v_state.reward_claimed,
  'phaseReward',case v_state.current_phase when 1 then jsonb_build_object('alloy',150,'data',100,'energy',50)
   when 2 then jsonb_build_object('alloy',200,'data',150,'energy',75)
   when 3 then jsonb_build_object('alloy',250,'data',150,'energy',100)
   when 4 then jsonb_build_object('alloy',300,'data',200,'energy',150) else null end,
  'finalReward',jsonb_build_object('alloy',3000,'data',2000,'energy',2000,'blueprint','bp12'),
  'secretClues',v_state.secret_clues,
  'secretIdentityRevealed',v_state.secret_identity_revealed,
  'secretEndingUnlocked',v_state.secret_ending_unlocked,
  'canRevealIdentity',jsonb_array_length(v_state.secret_clues)>=6 and v_state.current_phase=5 and v_project_done and (v_state.choices ? '5') and not v_state.secret_identity_revealed,
  'secretRooms',jsonb_build_array(
   jsonb_build_object('id','maintenance_bay','title','ТЕХНИЧЕСКИЙ ОТСЕК','description','Служебный журнал и фрагмент неизвестного голоса.','unlocked',v_state.current_phase>=2,'items',jsonb_build_array(
    jsonb_build_object('id','service_log','title','ЖУРНАЛ ОБСЛУЖИВАНИЯ','found',v_state.secret_clues ? 'service_log'),
    jsonb_build_object('id','voiceprint','title','ФРАГМЕНТ ГОЛОСА','found',v_state.secret_clues ? 'voiceprint'))),
   jsonb_build_object('id','observation_vault','title','АРХИВ НАБЛЮДЕНИЯ','description','Манифест и жетон первого оператора.','unlocked',v_state.current_phase>=3,'items',jsonb_build_array(
    jsonb_build_object('id','founder_manifest','title','МАНИФЕСТ ОСНОВАТЕЛЯ','found',v_state.secret_clues ? 'founder_manifest'),
    jsonb_build_object('id','operator_badge','title','ЖЕТОН ОПЕРАТОРА','found',v_state.secret_clues ? 'operator_badge'))),
   jsonb_build_object('id','origin_chamber','title','КАМЕРА ИСТОКОВ','description','Два последних доказательства личности противника.','unlocked',v_state.current_phase>=5 and v_project_done,'items',jsonb_build_array(
    jsonb_build_object('id','identity_key','title','КЛЮЧ ЛИЧНОСТИ','found',v_state.secret_clues ? 'identity_key'),
    jsonb_build_object('id','origin_record','title','ПЕРВАЯ ЗАПИСЬ','found',v_state.secret_clues ? 'origin_record')))),
  'actionResult',case when v_action in ('choose','advance','start_final','restart_final','combat','inspect_clue','reveal_identity') then v_action else null end
 );
end;
$function$;

revoke all on function public.bc_command_center_project_blood_campaign_action(text,text,text) from public,anon;
grant execute on function public.bc_command_center_project_blood_campaign_action(text,text,text) to authenticated;
