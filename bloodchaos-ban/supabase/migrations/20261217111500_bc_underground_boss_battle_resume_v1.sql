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
