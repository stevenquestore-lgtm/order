create table if not exists public.bc_underground_room_progress (
 user_id uuid not null references public.profiles(id) on delete cascade,
 difficulty text not null check(difficulty in ('normal','hard','nightmare')),
 room_id text not null check(room_id in ('room01','room02','room03')),
 found_items jsonb not null default '[]'::jsonb check(jsonb_typeof(found_items)='array'),
 reward_claimed boolean not null default false,
 updated_at timestamptz not null default clock_timestamp(),
 primary key(user_id,difficulty,room_id)
);
alter table public.bc_underground_room_progress enable row level security;
revoke all on public.bc_underground_room_progress from public,anon,authenticated;

create or replace function public.bc_underground_room_action(
 p_action text default 'load',
 p_room_id text default null,
 p_item_id text default null
) returns jsonb
language plpgsql security definer set search_path=''
as $function$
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
begin
 if v_user is null then raise exception 'Войди в аккаунт, чтобы исследовать комнаты.' using errcode='42501'; end if;
 if v_action not in ('load','search','claim') then raise exception 'Неизвестное действие комнаты.'; end if;
 if p_action is not null and p_action not in ('load','search','claim') then raise exception 'Неизвестное действие комнаты.'; end if;
 perform 1 from public.profiles p where p.id=v_user for update;
 if not found then raise exception 'Профиль командира не найден.'; end if;
 if public.bc_user_is_restricted('account_lock') then raise exception 'Аккаунт ограничен.' using errcode='42501'; end if;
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
revoke all on function public.bc_underground_room_action(text,text,text) from public,anon;
grant execute on function public.bc_underground_room_action(text,text,text) to authenticated;
