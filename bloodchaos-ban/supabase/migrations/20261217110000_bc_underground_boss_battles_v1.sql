
create table if not exists public.bc_underground_boss_battles (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references public.profiles(id) on delete cascade,
 boss_id text not null check(boss_id in ('guardian','warden','core')),
 difficulty text not null check(difficulty in ('normal','hard','nightmare')),
 player_hp integer not null check(player_hp between 0 and 100),
 boss_hp integer not null check(boss_hp>=0),
 energy integer not null check(energy between 0 and 5),
 turn_no integer not null default 0 check(turn_no>=0),
 state text not null default 'active' check(state in ('active','won','lost')),
 last_action text not null default '',
 started_at timestamptz not null default clock_timestamp(),
 updated_at timestamptz not null default clock_timestamp(),
 finished_at timestamptz
);
create index if not exists bc_underground_boss_user_history_idx
 on public.bc_underground_boss_battles(user_id,started_at desc);
create unique index if not exists bc_underground_boss_one_active_idx
 on public.bc_underground_boss_battles(user_id) where state='active';
alter table public.bc_underground_boss_battles enable row level security;
revoke all on public.bc_underground_boss_battles from public,anon,authenticated;

create table if not exists public.bc_underground_boss_rewards (
 user_id uuid not null references public.profiles(id) on delete cascade,
 boss_id text not null check(boss_id in ('guardian','warden','core')),
 difficulty text not null check(difficulty in ('normal','hard','nightmare')),
 battle_id uuid not null references public.bc_underground_boss_battles(id),
 reward_amount integer not null check(reward_amount>0),
 claimed_at timestamptz not null default clock_timestamp(),
 primary key(user_id,boss_id,difficulty)
);
alter table public.bc_underground_boss_rewards enable row level security;
revoke all on public.bc_underground_boss_rewards from public,anon,authenticated;

create or replace function public.bc_underground_boss_action(
 p_action text default 'load',
 p_boss_id text default null,
 p_battle_id uuid default null,
 p_player_action text default null
) returns jsonb
language plpgsql security definer set search_path=''
as $function$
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
begin
 if v_user is null then raise exception 'Войди в аккаунт, чтобы сражаться с боссами.' using errcode='42501'; end if;
 if v_action not in ('load','start','turn','claim') then raise exception 'Неизвестное действие босса.'; end if;
 perform 1 from public.profiles p where p.id=v_user for update;
 if not found then raise exception 'Профиль командира не найден.'; end if;
 if public.bc_user_is_restricted('account_lock') then raise exception 'Аккаунт ограничен.' using errcode='42501'; end if;
 insert into public.bc_underground_profiles(user_id) values(v_user) on conflict(user_id) do nothing;
 select difficulty into v_difficulty from public.bc_underground_profiles where user_id=v_user for update;

 if v_action='load' then
  select * into v_active from public.bc_underground_boss_battles
  where user_id=v_user and state='active' order by started_at desc limit 1;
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
$function$;
revoke all on function public.bc_underground_boss_action(text,text,uuid,text) from public,anon;
grant execute on function public.bc_underground_boss_action(text,text,uuid,text) to authenticated;

create or replace function public.bc_underground_action(p_action text default 'load',p_difficulty text default null,p_operation_id text default null)
returns jsonb language plpgsql security definer set search_path=''
as $function$
declare
 v_user uuid:=auth.uid(); v_action text:=lower(coalesce(p_action,'load'));
 v_difficulty text; v_start timestamptz; v_factor integer; v_reward_factor numeric;
 v_arcade integer:=0; v_range integer:=0; v_quiz integer:=0; v_steel integer:=0;
 v_kills integer:=0; v_wave integer:=0; v_bosses integer:=0; v_wins integer:=0;
 v_op record; v_progress integer; v_target integer; v_reward integer; v_claimed boolean;
 v_missions jsonb:='[]'::jsonb; v_account public.bc_coin_accounts%rowtype;
begin
 if v_user is null then raise exception 'Войди в аккаунт, чтобы открыть UNDERGROUND.' using errcode='42501'; end if;
 if v_action not in ('load','difficulty','claim') then raise exception 'Неизвестное действие UNDERGROUND.'; end if;
 perform 1 from public.profiles p where p.id=v_user for update;
 if not found then raise exception 'Профиль командира не найден.'; end if;
 if public.bc_user_is_restricted('account_lock') then raise exception 'Аккаунт ограничен.' using errcode='42501'; end if;
 insert into public.bc_underground_profiles(user_id) values(v_user) on conflict(user_id) do nothing;
 select difficulty,started_at into v_difficulty,v_start from public.bc_underground_profiles where user_id=v_user for update;
 if v_action='difficulty' then
  if p_difficulty not in ('normal','hard','nightmare') then raise exception 'Выбери корректную сложность.'; end if;
  update public.bc_underground_profiles set difficulty=p_difficulty,updated_at=clock_timestamp()
  where user_id=v_user returning difficulty into v_difficulty;
 end if;
 if v_action='claim' and p_operation_id not in ('op01','op02','op03','op04','op05','op06','op07','op08','op09','op10') then
  raise exception 'Неизвестная операция.';
 end if;
 v_factor:=case v_difficulty when 'hard' then 2 when 'nightmare' then 3 else 1 end;
 v_reward_factor:=case v_difficulty when 'hard' then 1.5 when 'nightmare' then 2 else 1 end;
 select count(*)::integer into v_arcade from public.bc_arcade_sessions s
 where s.user_id=v_user and s.status='completed' and s.reward_xp>0 and s.finished_at>=v_start and s.finished_at is not null;
 select count(*)::integer into v_range from public.bc_arcade_sessions s
 where s.user_id=v_user and s.status='completed' and s.game='range' and s.reward_xp>0 and s.finished_at>=v_start and s.finished_at is not null;
 select count(*)::integer into v_quiz from public.bc_arcade_sessions s
 where s.user_id=v_user and s.status='completed' and s.game='quiz' and s.reward_xp>0 and s.finished_at>=v_start and s.finished_at is not null;
 select count(*)::integer,coalesce(sum(s.validated_kills),0)::integer,coalesce(max(s.validated_wave),0)::integer,
  coalesce(sum(s.validated_bosses),0)::integer,count(*) filter(where s.won)::integer
 into v_steel,v_kills,v_wave,v_bosses,v_wins
 from public.bc_steel_runs s
 where s.user_id=v_user and s.status='finished' and s.finished_at>=v_start
 and s.elapsed_seconds>=case s.mode when 'capture' then 45 when 'defense' then 90 else 60 end
 and exists(select 1 from public.bc_steel_rewards r where r.run_id=s.id and r.user_id=v_user);
 select count(*)::integer into v_bosses
 from public.bc_underground_boss_battles b
 where b.user_id=v_user and b.state='won' and b.started_at>=v_start;
 if v_action='claim' then
  v_progress:=case p_operation_id when 'op01' then v_arcade when 'op02' then v_range when 'op03' then v_quiz
   when 'op04' then v_steel when 'op05' then v_kills when 'op06' then v_wave when 'op07' then v_bosses
   when 'op08' then v_arcade when 'op09' then v_bosses when 'op10' then v_bosses end;
  v_target:=(case p_operation_id when 'op01' then 1 when 'op02' then 3 when 'op03' then 3
   when 'op04' then 1 when 'op05' then 20 when 'op06' then 5 when 'op07' then 1
   when 'op08' then 10 when 'op09' then 3 when 'op10' then 5 end)*v_factor;
  if p_operation_id='op10' and (v_wins<5*v_factor or v_arcade<20*v_factor) then
   raise exception 'Финальная операция ещё не пройдена: нужны победы Steel Arena и подтверждённые аркадные сессии.';
  end if;
  if v_progress<v_target then raise exception 'Операция ещё не пройдена. Заверши подтверждённые игровые испытания.'; end if;
  v_reward:=round((case p_operation_id when 'op01' then 5 when 'op02' then 5 when 'op03' then 5
   when 'op04' then 8 when 'op05' then 10 when 'op06' then 12 when 'op07' then 15
   when 'op08' then 15 when 'op09' then 20 when 'op10' then 40 end)*v_reward_factor)::integer;
  insert into public.bc_underground_claims(user_id,difficulty,operation_id,reward_amount)
  values(v_user,v_difficulty,p_operation_id,v_reward) on conflict(user_id,difficulty,operation_id) do nothing;
  if not found then return jsonb_build_object('claimed',false,'reason','already_claimed','difficulty',v_difficulty,'operationId',p_operation_id); end if;
  insert into public.bc_coin_accounts(user_id) values(v_user) on conflict(user_id) do nothing;
  select * into v_account from public.bc_coin_accounts where user_id=v_user for update;
  update public.bc_coin_accounts set balance=balance+v_reward,lifetime_earned=lifetime_earned+v_reward,updated_at=clock_timestamp()
  where user_id=v_user returning * into v_account;
  insert into public.bc_coin_ledger(user_id,amount,balance_after,kind,source,source_key,description)
  values(v_user,v_reward,v_account.balance,'earn','underground_reward','underground:'||v_difficulty||':'||p_operation_id,
   'BCOIN UNDERGROUND · '||p_operation_id||' · '||upper(v_difficulty))
  on conflict(user_id,source_key) do nothing;
  return jsonb_build_object('claimed',true,'operationId',p_operation_id,'difficulty',v_difficulty,'reward',v_reward,'balance',v_account.balance);
 end if;
 for v_op in
  select * from (values
   ('op01','ПЕРВЫЙ СИГНАЛ','Заверши одну подтверждённую аркадную сессию.','АРХИВ 01 · ВХОД В СИСТЕМУ','arcade',1,5,false),
   ('op02','ТИХИЙ ПОЛИГОН','Заверши 3 подтверждённые сессии боевого тира.','АРХИВ 02 · ПОЛИГОН','range',3,5,false),
   ('op03','КОД ДОСТУПА','Заверши 3 тактические викторины. Откроется первая секретная комната.','АРХИВ 03 · ШИФР','quiz',3,5,false),
   ('op04','СТАЛЬНОЙ КОРИДОР','Заверши подтверждённую операцию Steel Arena.','АРХИВ 04 · КОРИДОР','steel',1,8,false),
   ('op05','ЗАЧИСТКА','Набери 20 подтверждённых уничтожений в Steel Arena.','АРХИВ 05 · ПРОТОКОЛ ЗАЧИСТКИ','kills',20,10,false),
   ('op06','ВОСЬМАЯ ВОЛНА','Достигни 5-й подтверждённой волны. Откроется вторая секретная комната.','АРХИВ 06 · ВОЛНА','wave',5,12,false),
   ('op07','СТРАЖ ХРАНИЛИЩА','Победи первого подтверждённого босса Steel Arena.','АРХИВ 07 · СТРАЖ','bosses',1,15,true),
   ('op08','ЧЁРНОЕ ДОСЬЕ','Заверши 10 аркадных операций. Получишь доступ к архиву коллекционера.','АРХИВ 08 · ДОСЬЕ','arcade',10,15,false),
   ('op09','СЕРДЦЕ БУНКЕРА','Победи 3 подтверждённых босса. Откроется последняя секретная комната.','АРХИВ 09 · ЯДРО','bosses',3,20,true),
   ('op10','ПРОТОКОЛ BLOODCHAOS','Победи 5 боссов, одержи 5 побед Steel Arena и заверши 20 аркадных сессий.','АРХИВ 10 · ФИНАЛ','bosses',5,40,true)
  ) as m(id,title,description,dossier,metric,target,reward,boss)
 loop
  v_progress:=case v_op.metric when 'arcade' then v_arcade when 'range' then v_range when 'quiz' then v_quiz
   when 'steel' then v_steel when 'kills' then v_kills when 'wave' then v_wave when 'bosses' then v_bosses else 0 end;
  v_target:=v_op.target*v_factor;
  select exists(select 1 from public.bc_underground_claims c where c.user_id=v_user and c.difficulty=v_difficulty and c.operation_id=v_op.id) into v_claimed;
  v_reward:=round(v_op.reward*v_reward_factor)::integer;
  v_missions:=v_missions||jsonb_build_array(jsonb_build_object('id',v_op.id,'title',v_op.title,'description',v_op.description,
   'dossier',v_op.dossier,'metric',v_op.metric,'progress',least(v_progress,v_target),'rawProgress',v_progress,
   'target',v_target,'reward',v_reward,'claimed',v_claimed,'available',v_progress>=v_target and not v_claimed,
   'boss',v_op.boss,'secretRoom',v_op.id in ('op03','op06','op09')));
 end loop;
 return jsonb_build_object('difficulty',v_difficulty,'startedAt',v_start,
  'stats',jsonb_build_object('arcade',v_arcade,'range',v_range,'quiz',v_quiz,'steel',v_steel,'kills',v_kills,'wave',v_wave,'bosses',v_bosses,'wins',v_wins),
  'missions',v_missions,
  'rooms',jsonb_build_array(
   jsonb_build_object('id','room01','title','ШИФРОВАЯ КОМНАТА','unlocked',v_quiz>=3*v_factor,'requires','Операция 03'),
   jsonb_build_object('id','room02','title','ЗАПЕЧАТАННЫЙ АРХИВ','unlocked',v_wave>=5*v_factor,'requires','Операция 06'),
   jsonb_build_object('id','room03','title','ЯДРО БУНКЕРА','unlocked',v_bosses>=3*v_factor,'requires','Операция 09')),
  'dossier',jsonb_build_array(
   jsonb_build_object('id','file01','title','ПРОТОКОЛ ПРОБУЖДЕНИЯ','unlocked',v_arcade>=1*v_factor),
   jsonb_build_object('id','file02','title','КАРТА ПОЛИГОНА','unlocked',v_range>=3*v_factor),
   jsonb_build_object('id','file03','title','ШИФР СЕКТОРА 9','unlocked',v_quiz>=3*v_factor),
   jsonb_build_object('id','file04','title','СТАЛЬНОЙ КОРИДОР','unlocked',v_steel>=1*v_factor),
   jsonb_build_object('id','file05','title','СПИСОК ЦЕЛЕЙ','unlocked',v_kills>=20*v_factor),
   jsonb_build_object('id','file06','title','ЗАПИСИ ВОЛНЫ','unlocked',v_wave>=5*v_factor),
   jsonb_build_object('id','file07','title','ДОСЬЕ СТРАЖА','unlocked',v_bosses>=1*v_factor),
   jsonb_build_object('id','file08','title','ЧЁРНЫЙ АРХИВ','unlocked',v_arcade>=10*v_factor),
   jsonb_build_object('id','file09','title','СЕРДЦЕ БУНКЕРА','unlocked',v_bosses>=3*v_factor),
   jsonb_build_object('id','file10','title','ФИНАЛЬНЫЙ ПРОТОКОЛ','unlocked',v_bosses>=5*v_factor and v_wins>=5*v_factor and v_arcade>=20*v_factor)),
  'serverTime',clock_timestamp());
end;
$function$;
