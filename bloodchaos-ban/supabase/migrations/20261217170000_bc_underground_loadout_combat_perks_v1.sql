CREATE OR REPLACE FUNCTION public.bc_underground_boss_action(p_action text DEFAULT 'load'::text, p_boss_id text DEFAULT NULL::text, p_battle_id uuid DEFAULT NULL::uuid, p_player_action text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
 v_user uuid:=auth.uid();
 v_action text:=lower(coalesce(p_action,'load'));
 v_boss text;
 v_difficulty text;
 v_battle public.bc_underground_boss_battles%rowtype;
 v_active public.bc_underground_boss_battles%rowtype;
 v_boss_hp integer;
 v_damage integer;
 v_enemy_damage integer;
 v_reward integer;
 v_claimed boolean;
 v_balance bigint;
 v_event text;
 v_bosses jsonb;
 v_kit text;
begin
 if v_user is null then raise exception 'Войди в аккаунт, чтобы сражаться с боссами.' using errcode='42501'; end if;
 if v_action not in ('load','start','turn','claim') then raise exception 'Неизвестное действие босса.'; end if;
 perform 1 from public.profiles p where p.id=v_user for update;
 if not found then raise exception 'Профиль командира не найден.'; end if;
 if public.bc_user_is_restricted('account_lock') then raise exception 'Аккаунт ограничен.' using errcode='42501'; end if;
 insert into public.bc_command_center_state(user_id) values(v_user) on conflict(user_id) do nothing;
 select equipped_kit into v_kit from public.bc_command_center_state where user_id=v_user;
 insert into public.bc_underground_profiles(user_id) values(v_user) on conflict(user_id) do nothing;
 select difficulty into v_difficulty from public.bc_underground_profiles where user_id=v_user for update;

 if v_action='load' then
  select * into v_active from public.bc_underground_boss_battles
  where user_id=v_user and state='active' order by started_at desc limit 1;
  if not found then
   select * into v_active from public.bc_underground_boss_battles
   where user_id=v_user and state in ('won','lost') order by started_at desc limit 1;
  end if;
  select jsonb_agg(jsonb_build_object(
   'id',b.boss_id,'title',case b.boss_id when 'guardian' then 'СТРАЖ АРХИВА' when 'warden' then 'СБОРЩИК' else 'ЯДРО БУНКЕРА' end,
   'description',case b.boss_id when 'guardian' then 'Тяжёлый охранник первого сектора. Чередует быстрые и усиленные атаки.'
    when 'warden' then 'Автономный командир комплекса. Его удары сильнее, а запас прочности выше.'
    else 'Финальная система защиты. Максимальная броня и тяжёлые контратаки.' end,
   'unlocked',case b.boss_id when 'guardian' then exists(select 1 from public.bc_underground_claims c where c.user_id=v_user and c.difficulty=v_difficulty and c.operation_id='op04')
    when 'warden' then exists(select 1 from public.bc_underground_boss_battles x where x.user_id=v_user and x.boss_id='guardian' and x.state='won')
    else exists(select 1 from public.bc_underground_boss_battles x where x.user_id=v_user and x.boss_id='warden' and x.state='won') end,
   'defeated',exists(select 1 from public.bc_underground_boss_battles x where x.user_id=v_user and x.boss_id=b.boss_id and x.state='won'),
   'rewardClaimed',exists(select 1 from public.bc_underground_boss_rewards r where r.user_id=v_user and r.boss_id=b.boss_id and r.difficulty=v_difficulty),
   'reward',case b.boss_id when 'guardian' then 20 when 'warden' then 35 else 60 end *
    case v_difficulty when 'hard' then 1.5 when 'nightmare' then 2 else 1 end
  )) into v_bosses
  from (values('guardian'),('warden'),('core')) as b(boss_id);
  return jsonb_build_object('difficulty',v_difficulty,'bosses',coalesce(v_bosses,'[]'::jsonb),
   'activeBattle',case when v_active.id is null then null else jsonb_build_object(
    'id',v_active.id,'bossId',v_active.boss_id,'playerHp',v_active.player_hp,'bossHp',v_active.boss_hp,
    'energy',v_active.energy,'turn',v_active.turn_no,'state',v_active.state,'lastAction',v_active.last_action,
    'difficulty',v_active.difficulty) end);
 end if;

 if v_action='start' then
  if p_boss_id not in ('guardian','warden','core') then raise exception 'Неизвестный босс.'; end if;
  select * into v_active from public.bc_underground_boss_battles
   where user_id=v_user and state='active' order by started_at desc limit 1;
  if v_active.id is not null then
   return jsonb_build_object('started',false,'reason','active_exists','battle',jsonb_build_object(
    'id',v_active.id,'bossId',v_active.boss_id,'playerHp',v_active.player_hp,'bossHp',v_active.boss_hp,
    'energy',v_active.energy,'turn',v_active.turn_no,'state',v_active.state,'lastAction',v_active.last_action));
  end if;
  if p_boss_id='guardian' and not exists(select 1 from public.bc_underground_claims c where c.user_id=v_user and c.difficulty=v_difficulty and c.operation_id='op04') then
   raise exception 'Сначала заверши операцию «Стальной коридор».';
  elsif p_boss_id='warden' and not exists(select 1 from public.bc_underground_boss_battles b where b.user_id=v_user and b.boss_id='guardian' and b.state='won') then
   raise exception 'Сначала победи Стража архива.';
  elsif p_boss_id='core' and not exists(select 1 from public.bc_underground_boss_battles b where b.user_id=v_user and b.boss_id='warden' and b.state='won') then
   raise exception 'Сначала победи Сборщика.';
  end if;
  v_boss_hp:=case p_boss_id when 'guardian' then 105 when 'warden' then 145 else 190 end
    *case v_difficulty when 'hard' then 1.35 when 'nightmare' then 1.75 else 1 end;
  insert into public.bc_underground_boss_battles(user_id,boss_id,difficulty,player_hp,boss_hp,energy)
  values(v_user,p_boss_id,v_difficulty,100,v_boss_hp,3) returning * into v_battle;
  return jsonb_build_object('started',true,'battle',jsonb_build_object(
   'id',v_battle.id,'bossId',v_battle.boss_id,'playerHp',v_battle.player_hp,'bossHp',v_battle.boss_hp,
   'energy',v_battle.energy,'turn',v_battle.turn_no,'state',v_battle.state,'lastAction','Бой начался. Выбери действие.'));
 end if;

 if v_action='turn' then
  if p_battle_id is null or p_player_action is null or p_player_action not in ('attack','guard','pulse') then raise exception 'Выбери действие для боя.'; end if;
  select * into v_battle from public.bc_underground_boss_battles
   where id=p_battle_id and user_id=v_user for update;
  if not found or v_battle.state<>'active' then raise exception 'Этот бой уже завершён или не найден.'; end if;
  if p_player_action='pulse' and v_battle.energy<2 then raise exception 'Недостаточно энергии для импульса.'; end if;
  v_damage:=case p_player_action when 'attack' then floor(random()*9)::integer+13
    when 'pulse' then floor(random()*13)::integer+24 else 0 end;
  v_damage:=case when v_kit='recon_kit' and v_battle.boss_id='guardian' then ceil(v_damage*1.15)::integer when v_kit='assault_kit' and v_battle.boss_id='warden' then ceil(v_damage*1.15)::integer when v_kit='warden_kit' and v_battle.boss_id='core' then ceil(v_damage*1.15)::integer else v_damage end;
  v_event:=case p_player_action when 'attack' then 'Ты нанёс удар: '||v_damage||' урона.'
    when 'pulse' then 'Энергетический импульс нанёс '||v_damage||' урона.'
    else 'Ты занял защитную стойку.' end;
  v_boss_hp:=greatest(0,v_battle.boss_hp-v_damage);
  v_boss_hp:=case when p_player_action='guard' then v_battle.boss_hp else v_boss_hp end;
  v_enemy_damage:=0;
  if v_boss_hp>0 then
   v_enemy_damage:=floor(random()*8)::integer+10
    +case when v_battle.boss_id='warden' then 3 when v_battle.boss_id='core' then 6 else 0 end
    +case when v_battle.turn_no%3=2 then 6 else 0 end;
   if v_battle.difficulty='hard' then v_enemy_damage:=ceil(v_enemy_damage*1.25)::integer;
   elsif v_battle.difficulty='nightmare' then v_enemy_damage:=ceil(v_enemy_damage*1.55)::integer; end if;
   if v_kit='warden_kit' then v_enemy_damage:=ceil(v_enemy_damage*0.85)::integer; end if;
   if p_player_action='guard' then v_enemy_damage:=ceil(v_enemy_damage*0.35)::integer; end if;
  end if;
  v_battle.player_hp:=greatest(0,v_battle.player_hp-v_enemy_damage);
  v_battle.boss_hp:=v_boss_hp;
  v_battle.energy:=least(5,case when p_player_action='pulse' then v_battle.energy-2 else v_battle.energy+1 end);
  v_battle.turn_no:=v_battle.turn_no+1;
  if v_boss_hp=0 then v_battle.state:='won';v_battle.finished_at:=clock_timestamp();v_event:=v_event||' Босс повержен!';
  elsif v_battle.player_hp=0 then v_battle.state:='lost';v_battle.finished_at:=clock_timestamp();v_event:=v_event||' Ты потерпел поражение. Попробуй другую тактику.';
  else v_event:=v_event||' Босс ответил на '||v_enemy_damage||' урона.'; end if;
  v_battle.last_action:=v_event;v_battle.updated_at:=clock_timestamp();
  update public.bc_underground_boss_battles set player_hp=v_battle.player_hp,boss_hp=v_battle.boss_hp,
   energy=v_battle.energy,turn_no=v_battle.turn_no,state=v_battle.state,last_action=v_battle.last_action,
   updated_at=v_battle.updated_at,finished_at=v_battle.finished_at where id=v_battle.id;
  return jsonb_build_object('battle',jsonb_build_object('id',v_battle.id,'bossId',v_battle.boss_id,
   'playerHp',v_battle.player_hp,'bossHp',v_battle.boss_hp,'energy',v_battle.energy,'turn',v_battle.turn_no,
   'state',v_battle.state,'lastAction',v_battle.last_action));
 end if;

 if v_action='claim' then
  if p_battle_id is null then raise exception 'Не найден завершённый бой.'; end if;
  select * into v_battle from public.bc_underground_boss_battles
   where id=p_battle_id and user_id=v_user for update;
  if not found or v_battle.state<>'won' then raise exception 'Победа над боссом не подтверждена.'; end if;
  v_reward:=case v_battle.boss_id when 'guardian' then 20 when 'warden' then 35 else 60 end
   *case v_battle.difficulty when 'hard' then 1.5 when 'nightmare' then 2 else 1 end;
  insert into public.bc_underground_boss_rewards(user_id,boss_id,difficulty,battle_id,reward_amount)
  values(v_user,v_battle.boss_id,v_battle.difficulty,v_battle.id,v_reward)
  on conflict(user_id,boss_id,difficulty) do nothing;
  if not found then return jsonb_build_object('claimed',false,'reason','already_claimed'); end if;
  insert into public.bc_coin_accounts(user_id) values(v_user) on conflict(user_id) do nothing;
  select balance into v_balance from public.bc_coin_accounts where user_id=v_user for update;
  update public.bc_coin_accounts set balance=balance+v_reward,lifetime_earned=lifetime_earned+v_reward,updated_at=clock_timestamp()
   where user_id=v_user returning balance into v_balance;
  insert into public.bc_coin_ledger(user_id,amount,balance_after,kind,source,source_key,description)
  values(v_user,v_reward,v_balance,'earn','underground_boss','underground-boss:'||v_battle.difficulty||':'||v_battle.boss_id,
   'BCOIN UNDERGROUND · BOSS · '||v_battle.boss_id||' · '||upper(v_battle.difficulty));
  return jsonb_build_object('claimed',true,'reward',v_reward,'balance',v_balance,'bossId',v_battle.boss_id);
 end if;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.bc_underground_room_action(p_action text DEFAULT 'load'::text, p_room_id text DEFAULT NULL::text, p_item_id text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
 v_user uuid:=auth.uid();
 v_action text:=lower(coalesce(p_action,'load'));
 v_difficulty text;
 v_start timestamptz;
 v_factor integer;
 v_reward_factor numeric;
 v_quiz integer:=0;
 v_wave integer:=0;
 v_bosses integer:=0;
 v_room text;
 v_title text;
 v_description text;
 v_requires text;
 v_unlocked boolean;
 v_items jsonb;
 v_found jsonb;
 v_item_title text;
 v_item_description text;
 v_reward integer;
 v_all_found boolean;
 v_claimed boolean;
 v_balance bigint;
 v_result jsonb:='[]'::jsonb;
 v_rooms jsonb;
 v_account public.bc_coin_accounts%rowtype;
 v_kit text;
begin
 if v_user is null then raise exception 'Войди в аккаунт, чтобы исследовать комнаты.' using errcode='42501'; end if;
 if v_action not in ('load','search','claim') then raise exception 'Неизвестное действие комнаты.'; end if;
 if p_action is not null and p_action not in ('load','search','claim') then raise exception 'Неизвестное действие комнаты.'; end if;
 perform 1 from public.profiles p where p.id=v_user for update;
 if not found then raise exception 'Профиль командира не найден.'; end if;
 if public.bc_user_is_restricted('account_lock') then raise exception 'Аккаунт ограничен.' using errcode='42501'; end if;
 insert into public.bc_command_center_state(user_id) values(v_user) on conflict(user_id) do nothing;
 select equipped_kit into v_kit from public.bc_command_center_state where user_id=v_user;
 insert into public.bc_underground_profiles(user_id) values(v_user) on conflict(user_id) do nothing;
 select difficulty,started_at into v_difficulty,v_start
 from public.bc_underground_profiles where user_id=v_user for update;
 v_factor:=case v_difficulty when 'hard' then 2 when 'nightmare' then 3 else 1 end;
 v_reward_factor:=case v_difficulty when 'hard' then 1.5 when 'nightmare' then 2 else 1 end;

 select count(*)::integer into v_quiz
 from public.bc_arcade_sessions s
 where s.user_id=v_user and s.status='completed' and s.game='quiz'
 and s.reward_xp>0 and s.finished_at>=v_start and s.finished_at is not null;
 select coalesce(max(s.validated_wave),0)::integer into v_wave
 from public.bc_steel_runs s
 where s.user_id=v_user and s.status='finished' and s.finished_at>=v_start
 and s.elapsed_seconds>=case s.mode when 'capture' then 45 when 'defense' then 90 else 60 end
 and exists(select 1 from public.bc_steel_rewards r where r.run_id=s.id and r.user_id=v_user);
 select count(*)::integer into v_bosses
 from public.bc_underground_boss_battles b
 where b.user_id=v_user and b.state='won' and b.started_at>=v_start;

 if v_action in ('search','claim') then
  if p_room_id not in ('room01','room02','room03') then raise exception 'Неизвестная комната.'; end if;
  v_unlocked:=case p_room_id
   when 'room01' then v_quiz>=3*v_factor
   when 'room02' then v_wave>=5*v_factor
   else v_bosses>=3*v_factor end;
  if not v_unlocked then raise exception 'Комната ещё запечатана. Выполни требование доступа.'; end if;
  insert into public.bc_underground_room_progress(user_id,difficulty,room_id)
  values(v_user,v_difficulty,p_room_id) on conflict(user_id,difficulty,room_id) do nothing;
  select found_items,reward_claimed into v_found,v_claimed
  from public.bc_underground_room_progress
  where user_id=v_user and difficulty=v_difficulty and room_id=p_room_id for update;

  if p_room_id='room01' then
   v_title:='ШИФРОВАЯ КОМНАТА';
   v_description:='Старый терминал мигает аварийным кодом. В стене спрятан резервный отсек.';
   v_requires:='3 подтверждённые тактические викторины';
   v_items:=jsonb_build_array(
    jsonb_build_object('id','terminal','title','ТЕРМИНАЛ','description','На экране остался фрагмент ключа доступа: сектор 9 не был эвакуирован.'),
    jsonb_build_object('id','wall_panel','title','СЪЁМНАЯ ПАНЕЛЬ','description','За панелью лежит металлическая пластина с координатами нижнего уровня.'),
    jsonb_build_object('id','drawer','title','ЗАПЕРТЫЙ ЯЩИК','description','В ящике найден жетон первого инженера комплекса.')
   );
   v_reward:=round(12*v_reward_factor)::integer;
  elsif p_room_id='room02' then
   v_title:='ЗАПЕЧАТАННЫЙ АРХИВ';
   v_description:='Пыльный архив пережил все волны обороны. Здесь спрятаны записи о первых командирах.';
   v_requires:='5-я подтверждённая волна Steel Arena';
   v_items:=jsonb_build_array(
    jsonb_build_object('id','archive_console','title','АРХИВНЫЙ КОНСОЛЬ','description','Восстановлен журнал испытаний: система обучалась на тактике первых игроков.'),
    jsonb_build_object('id','supply_crate','title','КОНТЕЙНЕР СНАБЖЕНИЯ','description','Внутри обнаружен комплект старых жетонов доступа.'),
    jsonb_build_object('id','vent','title','ВЕНТИЛЯЦИОННЫЙ ЛЮК','description','За решёткой спрятана карта обходного тоннеля.'),
    jsonb_build_object('id','locker','title','ШКАФ ОХРАНЫ','description','Найдено секретное сообщение от подразделения «Нулевой протокол».')
   );
   v_reward:=round(20*v_reward_factor)::integer;
  else
   v_title:='ЯДРО БУНКЕРА';
   v_description:='Защитная оболочка ядра повреждена. Три узла хранят последние фрагменты истории BLOODCHAOS.';
   v_requires:='3 подтверждённые победы над боссами UNDERGROUND';
   v_items:=jsonb_build_array(
    jsonb_build_object('id','core_memory','title','ПАМЯТЬ ЯДРА','description','Ядро подтверждает: комплекс был создан как испытание для одного командира.'),
    jsonb_build_object('id','control_node','title','УЗЕЛ УПРАВЛЕНИЯ','description','Найден полный контрольный ключ. Все сектора теперь отображаются на карте.'),
    jsonb_build_object('id','sealed_capsule','title','ЗАПЕЧАТАННАЯ КАПСУЛА','description','Внутри — последний приказ основателя проекта и координаты неизвестного объекта.')
   );
   v_reward:=round(35*v_reward_factor)::integer;
  end if;

  v_reward:=round(v_reward*case when v_kit='recon_kit' and p_room_id='room01' then 1.10 when v_kit='assault_kit' and p_room_id='room02' then 1.10 when v_kit='warden_kit' and p_room_id='room03' then 1.10 else 1 end)::integer;
  if v_action='search' then
   if p_item_id is null or not exists(
    select 1 from jsonb_array_elements(v_items) item where item->>'id'=p_item_id
   ) then raise exception 'Этот объект не найден в комнате.'; end if;
   if not (v_found ? p_item_id) then
    v_found:=v_found||jsonb_build_array(p_item_id);
    update public.bc_underground_room_progress set found_items=v_found,updated_at=clock_timestamp()
    where user_id=v_user and difficulty=v_difficulty and room_id=p_room_id;
   end if;
   select item->>'title',item->>'description' into v_item_title,v_item_description
   from jsonb_array_elements(v_items) item where item->>'id'=p_item_id;
   return jsonb_build_object('searched',true,'roomId',p_room_id,'itemId',p_item_id,
    'itemTitle',v_item_title,'message',v_item_description,'foundItems',v_found,
    'allFound',jsonb_array_length(v_found)>=jsonb_array_length(v_items));
  end if;

  v_all_found:=jsonb_array_length(v_found)>=jsonb_array_length(v_items);
  if not v_all_found then raise exception 'Сначала исследуй все объекты комнаты.'; end if;
  if v_claimed then return jsonb_build_object('claimed',false,'reason','already_claimed','roomId',p_room_id); end if;
  update public.bc_underground_room_progress set reward_claimed=true,updated_at=clock_timestamp()
  where user_id=v_user and difficulty=v_difficulty and room_id=p_room_id;
  insert into public.bc_coin_accounts(user_id) values(v_user) on conflict(user_id) do nothing;
  select balance into v_balance from public.bc_coin_accounts where user_id=v_user for update;
  update public.bc_coin_accounts set balance=balance+v_reward,lifetime_earned=lifetime_earned+v_reward,
   updated_at=clock_timestamp() where user_id=v_user returning balance into v_balance;
  insert into public.bc_coin_ledger(user_id,amount,balance_after,kind,source,source_key,description)
  values(v_user,v_reward,v_balance,'earn','underground_room',
   'underground-room:'||v_difficulty||':'||p_room_id,
   'BCOIN UNDERGROUND · SECRET ROOM · '||p_room_id||' · '||upper(v_difficulty))
  on conflict(user_id,source_key) do nothing;
  return jsonb_build_object('claimed',true,'roomId',p_room_id,'reward',v_reward,'balance',v_balance);
 end if;

 for v_room in select unnest(array['room01','room02','room03']) loop
  v_unlocked:=case v_room when 'room01' then v_quiz>=3*v_factor
   when 'room02' then v_wave>=5*v_factor else v_bosses>=3*v_factor end;
  if v_room='room01' then
   v_title:='ШИФРОВАЯ КОМНАТА';v_description:='Восстанови код сектора и найди скрытый жетон.';
   v_requires:='3 тактические викторины';v_reward:=round(12*v_reward_factor)::integer;
   v_items:=jsonb_build_array(
    jsonb_build_object('id','terminal','title','ТЕРМИНАЛ','description','Фрагмент ключа доступа к сектору 9.'),
    jsonb_build_object('id','wall_panel','title','СЪЁМНАЯ ПАНЕЛЬ','description','Координаты нижнего уровня.'),
    jsonb_build_object('id','drawer','title','ЗАПЕРТЫЙ ЯЩИК','description','Жетон первого инженера.')
   );
  elsif v_room='room02' then
   v_title:='ЗАПЕЧАТАННЫЙ АРХИВ';v_description:='Изучи старые записи и тайник охраны.';
   v_requires:='5-я волна Steel Arena';v_reward:=round(20*v_reward_factor)::integer;
   v_items:=jsonb_build_array(
    jsonb_build_object('id','archive_console','title','АРХИВНЫЙ КОНСОЛЬ','description','Журнал испытаний.'),
    jsonb_build_object('id','supply_crate','title','КОНТЕЙНЕР СНАБЖЕНИЯ','description','Старые жетоны доступа.'),
    jsonb_build_object('id','vent','title','ВЕНТИЛЯЦИОННЫЙ ЛЮК','description','Карта обходного тоннеля.'),
    jsonb_build_object('id','locker','title','ШКАФ ОХРАНЫ','description','Сообщение «Нулевого протокола».')
   );
  else
   v_title:='ЯДРО БУНКЕРА';v_description:='Найди три фрагмента финального протокола.';
   v_requires:='3 победы над боссами';v_reward:=round(35*v_reward_factor)::integer;
   v_items:=jsonb_build_array(
    jsonb_build_object('id','core_memory','title','ПАМЯТЬ ЯДРА','description','История создания комплекса.'),
    jsonb_build_object('id','control_node','title','УЗЕЛ УПРАВЛЕНИЯ','description','Полный контрольный ключ.'),
    jsonb_build_object('id','sealed_capsule','title','ЗАПЕЧАТАННАЯ КАПСУЛА','description','Последний приказ основателя.')
   );
  end if;
  v_reward:=round(v_reward*case when v_kit='recon_kit' and v_room='room01' then 1.10 when v_kit='assault_kit' and v_room='room02' then 1.10 when v_kit='warden_kit' and v_room='room03' then 1.10 else 1 end)::integer;
  insert into public.bc_underground_room_progress(user_id,difficulty,room_id)
  values(v_user,v_difficulty,v_room) on conflict(user_id,difficulty,room_id) do nothing;
  select found_items,reward_claimed into v_found,v_claimed
  from public.bc_underground_room_progress
  where user_id=v_user and difficulty=v_difficulty and room_id=v_room;
  v_result:=v_result||jsonb_build_array(jsonb_build_object(
   'id',v_room,'title',v_title,'description',v_description,'requires',v_requires,
   'unlocked',v_unlocked,'items',v_items,'foundItems',v_found,
   'allFound',jsonb_array_length(v_found)>=jsonb_array_length(v_items),
   'reward',v_reward,'rewardClaimed',v_claimed
  ));
 end loop;
 return jsonb_build_object('difficulty',v_difficulty,'rooms',v_result,'serverTime',clock_timestamp());
end;
$function$;

CREATE OR REPLACE FUNCTION public.bc_commander_training_action(p_action text DEFAULT 'load'::text, p_challenge_id text DEFAULT NULL::text, p_answer_id text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_user uuid := auth.uid();
  v_action text := lower(coalesce(p_action,'load'));
  v_id text := coalesce(p_challenge_id,'');
  v_answer text := coalesce(p_answer_id,'');
  v_day_index integer := ((current_date - date '2026-01-01') % 3)::integer + 1;
  v_bank jsonb;
  v_item jsonb;
  v_options jsonb;
  v_correct text;
  v_explanation text;
  v_attempts integer := 0;
  v_reward integer := 0;
  v_solved jsonb;
  v_attempt_map jsonb;
  v_state public.bc_commander_training_state%rowtype;
  v_account public.bc_coin_accounts%rowtype;
  v_bonus boolean := false;
  v_result jsonb;
  v_kit text;
begin
  if v_user is null then raise exception 'Войди в аккаунт командира.' using errcode='42501'; end if;
  perform 1 from public.profiles p where p.id=v_user for update;
  if not found then raise exception 'Профиль командира не найден.'; end if;
  if public.bc_user_is_restricted('account_lock') then raise exception 'Аккаунт ограничен.' using errcode='42501'; end if;
  insert into public.bc_command_center_state(user_id) values(v_user) on conflict(user_id) do nothing;
  select equipped_kit into v_kit from public.bc_command_center_state where user_id=v_user;

  insert into public.bc_coin_accounts(user_id) values(v_user) on conflict(user_id) do nothing;
  select * into v_account from public.bc_coin_accounts where user_id=v_user for update;

  insert into public.bc_commander_training_state(user_id,training_date)
  values(v_user,current_date)
  on conflict(user_id) do update set
    training_date=excluded.training_date,
    attempts='{}'::jsonb,
    solved='[]'::jsonb,
    bonus_claimed=false,
    updated_at=clock_timestamp()
  where public.bc_commander_training_state.training_date <> excluded.training_date;

  select * into v_state from public.bc_commander_training_state where user_id=v_user for update;

  v_bank := jsonb_build_object(
    'logic', case v_day_index
      when 1 then jsonb_build_object('title','ПОСЛЕДОВАТЕЛЬНОСТЬ','question','Продолжи ряд: 2 · 6 · 12 · 20 · 30 · ?','options',jsonb_build_array(jsonb_build_object('id','a','label','36'),jsonb_build_object('id','b','label','40'),jsonb_build_object('id','c','label','42')),'correct','c','explanation','Разница растёт на 2: +4, +6, +8, +10, затем +12. Ответ — 42.')
      when 2 then jsonb_build_object('title','ЛОГИКА СЕКТОРОВ','question','В трёх секторах по 4 терминала. Два терминала каждого сектора отключены. Сколько активных терминалов осталось?','options',jsonb_build_array(jsonb_build_object('id','a','label','4'),jsonb_build_object('id','b','label','6'),jsonb_build_object('id','c','label','8')),'correct','b','explanation','Всего 12 терминалов. Отключено 6, значит активны 6.')
      else jsonb_build_object('title','КОНТРОЛЬНАЯ СУММА','question','Код состоит из чисел 7, 11 и 13. Какое число должно идти следующим, если правило — простые числа по возрастанию?','options',jsonb_build_array(jsonb_build_object('id','a','label','15'),jsonb_build_object('id','b','label','17'),jsonb_build_object('id','c','label','19')),'correct','b','explanation','После 13 идёт простое число 17.')
    end,
    'cipher', case v_day_index
      when 1 then jsonb_build_object('title','ШИФР ЦЕЗАРЯ','question','Каждая буква сдвинута на одну вперёд по латинскому алфавиту. Расшифруй DBU.','options',jsonb_build_array(jsonb_build_object('id','a','label','CAT'),jsonb_build_object('id','b','label','CAR'),jsonb_build_object('id','c','label','BAT')),'correct','a','explanation','Сдвигаем каждую букву назад на одну: D→C, B→A, U→T. Получаем CAT.')
      when 2 then jsonb_build_object('title','ЦИФРОВОЙ КЛЮЧ','question','В системе A=1, B=2 и так далее. Какое слово образует код 3–15–4?','options',jsonb_build_array(jsonb_build_object('id','a','label','DOG'),jsonb_build_object('id','b','label','COD'),jsonb_build_object('id','c','label','DOC')),'correct','c','explanation','3=C, 15=O, 4=D. Получается COD.')
      else jsonb_build_object('title','ОБРАТНЫЙ СИГНАЛ','question','Сигнал записан наоборот: NOITACOL. Какое слово скрыто в нём?','options',jsonb_build_array(jsonb_build_object('id','a','label','LOCATION'),jsonb_build_object('id','b','label','ACTION'),jsonb_build_object('id','c','label','CONTROL')),'correct','a','explanation','Читаем последовательность справа налево: LOCATION.')
    end,
    'tactics', case v_day_index
      when 1 then jsonb_build_object('title','ТАКТИЧЕСКИЙ ВЫБОР','question','Система сообщает о перегреве ядра и просит выбрать безопасное действие. Что сделаешь первым?','options',jsonb_build_array(jsonb_build_object('id','a','label','Отключу аварийное охлаждение'),jsonb_build_object('id','b','label','Изолирую контур и запущу резервное охлаждение'),jsonb_build_object('id','c','label','Увеличу нагрузку на ядро')),'correct','b','explanation','Сначала изолируем опасный контур и переводим систему на резервное охлаждение.')
      when 2 then jsonb_build_object('title','ПРИОРИТЕТ КОМАНДИРА','question','Связь с отрядом пропала, но датчики показывают, что эвакуационный коридор открыт. Какой приоритет верный?','options',jsonb_build_array(jsonb_build_object('id','a','label','Проверить безопасный маршрут и восстановить связь'),jsonb_build_object('id','b','label','Игнорировать сигналы и продолжить маршрут'),jsonb_build_object('id','c','label','Закрыть все выходы комплекса')),'correct','a','explanation','Нужно подтвердить безопасность пути и восстановить координацию, не подвергая отряд риску.')
      else jsonb_build_object('title','ПРОТОКОЛ УГРОЗЫ','question','Обнаружен неизвестный файл в управляющей сети. Как поступить?','options',jsonb_build_array(jsonb_build_object('id','a','label','Открыть файл на основном сервере'),jsonb_build_object('id','b','label','Удалить все резервные копии'),jsonb_build_object('id','c','label','Изолировать файл в песочнице и проверить')),'correct','c','explanation','Неизвестный файл проверяют в изолированной среде, не затрагивая рабочую сеть.')
    end
  );

  if v_action='answer' then
    if v_id not in ('logic','cipher','tactics') then raise exception 'Неизвестное испытание.'; end if;
    v_item := v_bank -> v_id;
    v_options := v_item -> 'options';
    if not exists(select 1 from jsonb_array_elements(v_options) x where x->>'id'=v_answer) then
      raise exception 'Выбери один из предложенных вариантов.';
    end if;
    if v_id = any(array(select jsonb_array_elements_text(v_state.solved))) then
      return jsonb_build_object('accepted',false,'reason','already_solved','state',public.bc_commander_training_action('load',null,null));
    end if;
    v_attempts := coalesce((v_state.attempts->>v_id)::integer,0);
    if v_attempts >= (case when v_kit='recon_kit' then 3 else 2 end) then raise exception 'Попытки на сегодня закончились. Новые испытания появятся завтра.'; end if;
    v_attempts := v_attempts + 1;
    v_attempt_map := jsonb_set(v_state.attempts,array[v_id],to_jsonb(v_attempts),true);

    if v_answer = v_item->>'correct' then
      v_solved := v_state.solved || jsonb_build_array(v_id);
      v_reward := case v_id when 'logic' then 5 when 'cipher' then 7 else 8 end + case when v_kit='assault_kit' then 1 else 0 end;
      update public.bc_coin_accounts
      set balance=balance+v_reward,lifetime_earned=lifetime_earned+v_reward,updated_at=clock_timestamp()
      where user_id=v_user returning * into v_account;
      insert into public.bc_coin_ledger(user_id,amount,balance_after,kind,source,source_key,description)
      values(v_user,v_reward,v_account.balance,'earn','commander_training',
        'training:'||current_date::text||':'||v_id,
        case v_id when 'logic' then 'COMMANDER TRAINING: логика' when 'cipher' then 'COMMANDER TRAINING: криптография' else 'COMMANDER TRAINING: тактика' end)
      on conflict(user_id,source_key) do nothing;
      if jsonb_array_length(v_solved)=3 and not v_state.bonus_claimed then
        v_bonus:=true;
        update public.bc_coin_accounts
        set balance=balance+case when v_kit='warden_kit' then 12 else 10 end,lifetime_earned=lifetime_earned+case when v_kit='warden_kit' then 12 else 10 end,updated_at=clock_timestamp()
        where user_id=v_user returning * into v_account;
        insert into public.bc_coin_ledger(user_id,amount,balance_after,kind,source,source_key,description)
        values(v_user,case when v_kit='warden_kit' then 12 else 10 end,v_account.balance,'earn','commander_training',
          'training:'||current_date::text||':completion',
          'COMMANDER TRAINING: бонус за три ежедневных испытания')
        on conflict(user_id,source_key) do nothing;
      end if;
      update public.bc_commander_training_state
      set attempts=v_attempt_map,solved=v_solved,bonus_claimed=bonus_claimed or v_bonus,updated_at=clock_timestamp()
      where user_id=v_user returning * into v_state;
    else
      update public.bc_commander_training_state
      set attempts=v_attempt_map,updated_at=clock_timestamp()
      where user_id=v_user returning * into v_state;
    end if;
  elsif v_action <> 'load' then
    raise exception 'Неизвестное действие COMMANDER TRAINING.';
  end if;

  return jsonb_build_object(
    'date',v_state.training_date,
    'dayIndex',v_day_index,
    'solved',v_state.solved,
    'attempts',v_state.attempts,
    'bonusClaimed',v_state.bonus_claimed,
    'completed',jsonb_array_length(v_state.solved)=3,
    'balance',v_account.balance,
    'lastResult',case when v_action='answer' then jsonb_build_object(
      'correct',v_answer=(v_bank->v_id->>'correct'),
      'challengeId',v_id,
      'explanation',case when v_answer=(v_bank->v_id->>'correct') then v_bank->v_id->>'explanation' else 'Ответ неверный. Проверь логику и попробуй ещё раз.' end,
      'reward',v_reward,
      'bonus',case when v_bonus then case when v_kit='warden_kit' then 12 else 10 end else 0 end,
      'attemptsUsed',v_attempts
    ) else null end,
    'challenges',jsonb_build_array(
      jsonb_build_object('id','logic','category','ЛОГИКА','reward',5+case when v_kit='assault_kit' then 1 else 0 end,'title',v_bank->'logic'->>'title','question',v_bank->'logic'->>'question','options',v_bank->'logic'->'options','attempts',coalesce((v_state.attempts->>'logic')::integer,0),'solved','logic'=any(array(select jsonb_array_elements_text(v_state.solved)))),
      jsonb_build_object('id','cipher','category','КРИПТОГРАФИЯ','reward',7+case when v_kit='assault_kit' then 1 else 0 end,'title',v_bank->'cipher'->>'title','question',v_bank->'cipher'->>'question','options',v_bank->'cipher'->'options','attempts',coalesce((v_state.attempts->>'cipher')::integer,0),'solved','cipher'=any(array(select jsonb_array_elements_text(v_state.solved)))),
      jsonb_build_object('id','tactics','category','ТАКТИКА','reward',8+case when v_kit='assault_kit' then 1 else 0 end,'title',v_bank->'tactics'->>'title','question',v_bank->'tactics'->>'question','options',v_bank->'tactics'->'options','attempts',coalesce((v_state.attempts->>'tactics')::integer,0),'solved','tactics'=any(array(select jsonb_array_elements_text(v_state.solved))))
    )
  );
end;
$function$;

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
 jsonb_build_object('id','bp10','operationId','op10','name','ПРОТОКОЛ BLOOD','rarity','mythic','rarityLabel','МИФИЧЕСКИЙ','description','Финальный чертёж проекта BLOODCHAOS.'));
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
end;$function$;