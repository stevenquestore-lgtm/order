-- BLOODCHAOS pet progression: server-owned XP, rations, energy, cooldowns and daily rewards.
create extension if not exists pgcrypto;

create table if not exists public.bc_pet_accounts (
  user_id uuid primary key references auth.users(id) on delete cascade,
  level integer not null default 1 check (level between 1 and 50),
  xp integer not null default 0 check (xp between 0 and 99),
  rations integer not null default 25 check (rations between 0 and 9999),
  bond integer not null default 0 check (bond >= 0),
  happiness integer not null default 82 check (happiness between 0 and 100),
  energy integer not null default 100 check (energy between 0 and 100),
  energy_updated_at timestamptz not null default clock_timestamp(),
  plays bigint not null default 0 check (plays >= 0),
  feeds bigint not null default 0 check (feeds >= 0),
  dances bigint not null default 0 check (dances >= 0),
  tricks bigint not null default 0 check (tricks >= 0),
  skin text not null default 'standard' check (skin in ('standard','carbon','frost','inferno','royal')),
  accessory text not null default 'none' check (accessory in ('none','crown','glasses','armor','santa')),
  daily_gift_date date,
  play_at timestamptz,
  social_at timestamptz,
  secret_events bigint not null default 0 check (secret_events >= 0),
  secret_at timestamptz,
  patrol_at timestamptz,
  patrols bigint not null default 0 check (patrols >= 0),
  routine_date date not null default current_date,
  routine_actions text[] not null default '{}',
  routine_claimed boolean not null default false,
  training_date date not null default current_date,
  training_active boolean not null default false,
  training_round integer not null default 0 check (training_round between 0 and 3),
  training_hits integer not null default 0 check (training_hits between 0 and 3),
  training_target integer not null default -1 check (training_target between -1 and 2),
  training_claimed boolean not null default false,
  expedition_date date not null default current_date,
  expedition_active boolean not null default false,
  expedition_step integer not null default 0 check (expedition_step between 0 and 3),
  expedition_score integer not null default 0 check (expedition_score between 0 and 6),
  expedition_log jsonb not null default '[]'::jsonb check (jsonb_typeof(expedition_log)='array'),
  expedition_claimed boolean not null default false,
  achievements text[] not null default '{}',
  last_action_at timestamptz,
  last_load_at timestamptz,
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default clock_timestamp()
);
alter table public.bc_pet_accounts add column if not exists last_load_at timestamptz;
alter table public.bc_pet_accounts enable row level security;
revoke all on public.bc_pet_accounts from public, anon, authenticated;

create table if not exists public.bc_pet_requests (
  user_id uuid not null references auth.users(id) on delete cascade,
  request_id uuid not null,
  action text not null,
  response jsonb,
  created_at timestamptz not null default clock_timestamp(),
  primary key(user_id,request_id)
);
alter table public.bc_pet_requests enable row level security;
revoke all on public.bc_pet_requests from public, anon, authenticated;

create or replace function public.bc_pet_random()
returns double precision
language plpgsql
volatile
set search_path = ''
as $pet$
declare b bytea := extensions.gen_random_bytes(4);
begin
  return (
    get_byte(b,0)::numeric*16777216 +
    get_byte(b,1)::numeric*65536 +
    get_byte(b,2)::numeric*256 +
    get_byte(b,3)::numeric
  )::double precision / 4294967296.0;
end;
$pet$;
revoke all on function public.bc_pet_random() from public, anon, authenticated;

create or replace function public.bc_pet_action(
  p_action text,
  p_payload jsonb default '{}'::jsonb,
  p_request_id uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $pet$
declare
  v_user uuid := auth.uid();
  v_now timestamptz := clock_timestamp();
  v_action text := lower(trim(coalesce(p_action,'')));
  v_account public.bc_pet_accounts;
  v_cached jsonb;
  v_cached_action text;
  v_regen_points integer;
  v_energy integer;
  v_energy_updated_at timestamptz;
  v_level integer;
  v_xp integer;
  v_rations integer;
  v_bond integer;
  v_happiness integer;
  v_plays bigint;
  v_feeds bigint;
  v_dances bigint;
  v_tricks bigint;
  v_skin text;
  v_accessory text;
  v_daily_gift_date date;
  v_play_at timestamptz;
  v_social_at timestamptz;
  v_secret_events bigint;
  v_secret_at timestamptz;
  v_patrol_at timestamptz;
  v_patrols bigint;
  v_routine_date date;
  v_routine_actions text[];
  v_routine_claimed boolean;
  v_training_date date;
  v_training_active boolean;
  v_training_round integer;
  v_training_hits integer;
  v_training_target integer;
  v_training_claimed boolean;
  v_training_hit boolean;
  v_expedition_date date;
  v_expedition_active boolean;
  v_expedition_step integer;
  v_expedition_score integer;
  v_expedition_log jsonb;
  v_expedition_claimed boolean;
  v_achievements text[];
  v_result jsonb := '{}'::jsonb;
  v_response jsonb;
  v_roll double precision;
  v_amount integer;
  v_choice text;
  v_target integer;
  v_action_key text;
  v_xp_gain integer := 0;
  v_ration_gain integer := 0;
  v_bond_gain integer := 0;
  v_happiness_gain integer := 0;
  v_energy_gain integer := 0;
  v_routine_reward boolean := false;
  v_state jsonb;
begin
  if v_user is null then raise exception 'Нужно войти в аккаунт.'; end if;
  perform 1 from public.profiles p where p.id=v_user for update;
  if not found then raise exception 'Профиль пользователя не найден.'; end if;
  v_now:=clock_timestamp();
  if public.bc_user_is_restricted('account_lock') then raise exception 'Аккаунт ограничен.' using errcode='42501'; end if;
  if p_request_id is null then raise exception 'Missing pet request id'; end if;
  if p_payload is null or jsonb_typeof(p_payload)<>'object' then raise exception 'Invalid pet payload'; end if;
  if v_action not in ('load','feed','play','dance','sing','trick','gift','secret_event','patrol',
                      'training_start','training_shoot','expedition_start','expedition_choose','cosmetic_update') then
    raise exception 'Unknown pet action';
  end if;

  insert into public.bc_pet_accounts(user_id) values(v_user)
  on conflict(user_id) do nothing;
  select * into v_account from public.bc_pet_accounts where user_id=v_user for update;

  if v_action<>'load' then
    select action,response into v_cached_action,v_cached from public.bc_pet_requests
    where user_id=v_user and request_id=p_request_id;
    if found then
      if v_cached_action<>v_action then raise exception 'Этот идентификатор уже использован для другого действия.'; end if;
      if v_cached is null then raise exception 'Этот запрос уже обработан. Обнови состояние питомца.'; end if;
      return v_cached;
    end if;
  end if;

  v_level:=v_account.level; v_xp:=v_account.xp; v_rations:=v_account.rations;
  v_bond:=v_account.bond; v_happiness:=v_account.happiness;
  v_energy:=v_account.energy; v_energy_updated_at:=v_account.energy_updated_at;
  v_plays:=v_account.plays; v_feeds:=v_account.feeds; v_dances:=v_account.dances; v_tricks:=v_account.tricks;
  v_skin:=v_account.skin; v_accessory:=v_account.accessory; v_daily_gift_date:=v_account.daily_gift_date;
  v_play_at:=v_account.play_at; v_social_at:=v_account.social_at; v_secret_events:=v_account.secret_events; v_secret_at:=v_account.secret_at;
  v_patrol_at:=v_account.patrol_at; v_patrols:=v_account.patrols;
  v_routine_date:=v_account.routine_date; v_routine_actions:=v_account.routine_actions;
  v_routine_claimed:=v_account.routine_claimed;
  v_training_date:=v_account.training_date; v_training_active:=v_account.training_active;
  v_training_round:=v_account.training_round; v_training_hits:=v_account.training_hits;
  v_training_target:=v_account.training_target; v_training_claimed:=v_account.training_claimed;
  v_expedition_date:=v_account.expedition_date; v_expedition_active:=v_account.expedition_active;
  v_expedition_step:=v_account.expedition_step; v_expedition_score:=v_account.expedition_score;
  v_expedition_log:=v_account.expedition_log; v_expedition_claimed:=v_account.expedition_claimed;
  v_achievements:=v_account.achievements;

  -- Energy regenerates only from server time: one point every five minutes.
  v_regen_points:=greatest(0,floor(extract(epoch from (v_now-v_energy_updated_at))/300)::integer);
  if v_regen_points>0 then
    v_energy:=least(100,v_energy+v_regen_points);
    v_energy_updated_at:=v_energy_updated_at+make_interval(secs=>v_regen_points*300);
    if v_energy=100 then v_energy_updated_at:=v_now; end if;
  end if;

  if v_routine_date<>current_date then
    v_routine_date:=current_date; v_routine_actions:='{}'; v_routine_claimed:=false;
  end if;
  if v_training_date<>current_date then
    v_training_date:=current_date; v_training_active:=false; v_training_round:=0;
    v_training_hits:=0; v_training_target:=-1; v_training_claimed:=false;
  end if;
  if v_expedition_date<>current_date then
    v_expedition_date:=current_date; v_expedition_active:=false; v_expedition_step:=0;
    v_expedition_score:=0; v_expedition_log:='[]'::jsonb; v_expedition_claimed:=false;
  end if;

  if v_action='load' and v_account.last_load_at is not null
     and v_now-v_account.last_load_at<interval '250 milliseconds' then
    raise exception 'Слишком частые запросы. Подожди немного.';
  end if;

  if v_action<>'load' then
    if v_account.last_action_at is not null and v_now-v_account.last_action_at<interval '100 milliseconds' then
      raise exception 'Слишком частые действия. Подожди немного.';
    end if;

    if v_action in ('dance','sing','trick') then
      if v_social_at is not null and v_now-v_social_at<interval '3 seconds' then raise exception 'Небольшая пауза между действиями питомца.'; end if;
      v_social_at:=v_now;
    end if;

    if v_action='feed' then
      if v_rations<10 then raise exception 'Недостаточно пайков.'; end if;
      v_rations:=v_rations-10; v_feeds:=v_feeds+1; v_xp_gain:=20; v_happiness_gain:=16; v_energy_gain:=5; v_bond_gain:=2;
      v_achievements:=array(select distinct x from unnest(v_achievements||array['first','friend']) x);
      v_action_key:='feed';
    elsif v_action='play' then
      if v_energy<10 then raise exception 'Недостаточно энергии.'; end if;
      if v_play_at is not null and v_now-v_play_at<interval '45 seconds' then raise exception 'Нужно немного передохнуть перед следующей игрой.'; end if;
      v_energy:=v_energy-10; v_energy_updated_at:=v_now; v_plays:=v_plays+1;
      v_happiness_gain:=8; v_bond_gain:=4; v_xp_gain:=12; v_play_at:=v_now; v_action_key:='play';
      if v_plays>=10 then v_achievements:=array(select distinct x from unnest(v_achievements||array['plays10']) x); end if;
    elsif v_action='dance' then
      v_dances:=v_dances+1; v_happiness_gain:=4; v_bond_gain:=1; v_action_key:='dance';
    elsif v_action='sing' then
      v_dances:=v_dances+1; v_happiness_gain:=3; v_action_key:='sing';
    elsif v_action='trick' then
      v_tricks:=v_tricks+1; v_bond_gain:=2; v_happiness_gain:=5; v_action_key:='trick';
    elsif v_action='gift' then
      if v_daily_gift_date=current_date then raise exception 'Сегодня подарок уже получен.'; end if;
      v_daily_gift_date:=current_date; v_ration_gain:=12; v_happiness_gain:=5; v_action_key:='gift';
    elsif v_action='secret_event' then
      if v_secret_at is not null and v_now-v_secret_at<interval '10 minutes' then raise exception 'Секретное событие скоро восстановится. Загляни позже.'; end if;
      v_secret_at:=v_now; v_secret_events:=v_secret_events+1; v_roll:=public.bc_pet_random();
      if v_roll<0.20 then v_ration_gain:=8;
      elsif v_roll<0.40 then v_happiness_gain:=12;
      elsif v_roll<0.60 then v_xp_gain:=10;
      elsif v_roll<0.80 then v_bond_gain:=3;
      end if;
      v_action_key:='secret';
      if v_secret_events>=5 then v_achievements:=array(select distinct x from unnest(v_achievements||array['secret5']) x); end if;
    elsif v_action='patrol' then
      if v_patrol_at is not null and v_now-v_patrol_at<interval '2 hours' then raise exception 'Патруль ещё не вернулся.'; end if;
      v_patrol_at:=v_now; v_patrols:=v_patrols+1; v_roll:=public.bc_pet_random();
      if v_roll<0.25 then v_ration_gain:=5+floor(public.bc_pet_random()*6)::integer;
      elsif v_roll<0.50 then v_xp_gain:=12+floor(public.bc_pet_random()*9)::integer;
      elsif v_roll<0.75 then v_bond_gain:=2+floor(public.bc_pet_random()*3)::integer; v_happiness_gain:=8;
      else v_ration_gain:=4+floor(public.bc_pet_random()*5)::integer; v_happiness_gain:=5;
      end if;
      v_action_key:='patrol';
      if v_patrols>=10 then v_achievements:=array(select distinct x from unnest(v_achievements||array['patrol10']) x); end if;
    elsif v_action='training_start' then
      if v_training_claimed or v_training_active then raise exception 'Сегодняшняя тренировка уже начата или завершена.'; end if;
      v_training_active:=true; v_training_round:=0; v_training_hits:=0;
      v_training_target:=floor(public.bc_pet_random()*3)::integer; v_action_key:=null;
    elsif v_action='training_shoot' then
      if not v_training_active or v_training_round>=3 then raise exception 'Сначала начни тренировку.'; end if;
      v_target:=coalesce((p_payload->>'target')::integer,-1);
      if v_target<0 or v_target>2 then raise exception 'Некорректная мишень.'; end if;
      v_training_hit:=v_target=v_training_target;
      if v_training_hit then v_training_hits:=v_training_hits+1; end if;
      v_training_round:=v_training_round+1;
      if v_training_round>=3 then
        v_training_active:=false; v_training_claimed:=true;
        v_xp_gain:=v_training_hits*8+case when v_training_hits=3 then 15 else 0 end;
        v_ration_gain:=v_training_hits*4+case when v_training_hits=3 then 10 else 0 end;
        v_bond_gain:=v_training_hits*2;
        if v_training_hits=3 then v_achievements:=array(select distinct x from unnest(v_achievements||array['marksman']) x); end if;
      else
        v_training_target:=floor(public.bc_pet_random()*3)::integer;
        while v_training_target=v_target loop v_training_target:=(v_training_target+1+floor(public.bc_pet_random()*2)::integer)%3; end loop;
      end if;
      v_action_key:=null;
    elsif v_action='expedition_start' then
      if v_expedition_claimed or v_expedition_active then raise exception 'Операция на сегодня уже начата или завершена.'; end if;
      if v_energy<12 then raise exception 'Недостаточно энергии.'; end if;
      v_energy:=v_energy-12; v_energy_updated_at:=v_now; v_expedition_active:=true;
      v_expedition_step:=0; v_expedition_score:=0; v_expedition_log:='[]'::jsonb; v_action_key:=null;
    elsif v_action='expedition_choose' then
      if not v_expedition_active or v_expedition_step>=3 then raise exception 'Сначала начни операцию.'; end if;
      v_choice:=coalesce(p_payload->>'choice','');
      if v_choice not in ('stealth','scout','rush') then raise exception 'Некорректная тактика.'; end if;
      v_roll:=public.bc_pet_random();
      if v_expedition_step=0 then
        v_amount:=case v_choice when 'stealth' then 82 when 'scout' then 66 else 48 end;
      elsif v_expedition_step=1 then
        v_amount:=case v_choice when 'stealth' then 57 when 'scout' then 84 else 55 end;
      else
        v_amount:=case v_choice when 'stealth' then 58 when 'scout' then 68 else 78 end;
      end if;
      if v_roll<v_amount/100.0 then v_target:=2;
      elsif v_roll<(v_amount+13)/100.0 then v_target:=1;
      else v_target:=0;
      end if;
      v_expedition_score:=v_expedition_score+v_target;
      v_expedition_log:=v_expedition_log||jsonb_build_array(jsonb_build_object('step',v_expedition_step+1,'choice',v_choice,'points',v_target));
      v_expedition_step:=v_expedition_step+1;
      if v_expedition_step>=3 then
        v_expedition_active:=false; v_expedition_claimed:=true;
        v_xp_gain:=18+v_expedition_score*7; v_ration_gain:=8+v_expedition_score*3;
        v_bond_gain:=1+v_expedition_score; v_happiness_gain:=4;
        v_achievements:=array(select distinct x from unnest(v_achievements||array['expedition1']) x);
      end if;
      v_action_key:=null;
    elsif v_action='cosmetic_update' then
      v_choice:=coalesce(p_payload->>'skin',v_skin);
      if v_choice not in ('standard','carbon','frost','inferno','royal') then raise exception 'Некорректный камуфляж.'; end if;
      if v_level < (case v_choice when 'standard' then 1 when 'carbon' then 5 when 'frost' then 12 when 'inferno' then 20 else 30 end) then raise exception 'Этот камуфляж ещё закрыт.'; end if;
      v_skin:=v_choice;
      v_choice:=coalesce(p_payload->>'accessory',v_accessory);
      if v_choice not in ('none','crown','glasses','armor','santa') then raise exception 'Некорректный аксессуар.'; end if;
      if v_level < (case v_choice when 'none' then 1 when 'crown' then 6 when 'glasses' then 11 when 'armor' then 21 else 1 end) then raise exception 'Этот аксессуар ещё закрыт.'; end if;
      v_accessory:=v_choice; v_action_key:=null;
    end if;

    v_xp:=v_xp+v_xp_gain;
    while v_xp>=100 and v_level<50 loop v_xp:=v_xp-100; v_level:=v_level+1; v_happiness:=least(100,v_happiness+5); end loop;
    if v_level>=50 then v_xp:=least(99,v_xp); end if;
    if v_level>=5 then v_achievements:=array(select distinct x from unnest(v_achievements||array['level5']) x); end if;
    if v_level>=12 then v_achievements:=array(select distinct x from unnest(v_achievements||array['level12']) x); end if;
    if v_level>=20 then v_achievements:=array(select distinct x from unnest(v_achievements||array['level20']) x); end if;
    if v_level>=36 then v_achievements:=array(select distinct x from unnest(v_achievements||array['level36']) x); end if;
    v_rations:=least(9999,v_rations+v_ration_gain);
    v_bond:=v_bond+v_bond_gain;
    v_happiness:=least(100,greatest(0,v_happiness+v_happiness_gain));
    v_energy:=least(100,greatest(0,v_energy+v_energy_gain));

    if v_action_key is not null then
      if v_routine_actions is null then v_routine_actions:='{}'; end if;
      if not (v_action_key=any(v_routine_actions)) then v_routine_actions:=array_append(v_routine_actions,v_action_key); end if;
      if cardinality(v_routine_actions)>=3 and not v_routine_claimed then
        v_routine_claimed:=true; v_routine_reward:=true;
        v_xp:=v_xp+25;
        while v_xp>=100 and v_level<50 loop v_xp:=v_xp-100; v_level:=v_level+1; v_happiness:=least(100,v_happiness+5); end loop;
        if v_level>=50 then v_xp:=least(99,v_xp); end if;
        if v_level>=5 then v_achievements:=array(select distinct x from unnest(v_achievements||array['level5']) x); end if;
        if v_level>=12 then v_achievements:=array(select distinct x from unnest(v_achievements||array['level12']) x); end if;
        if v_level>=20 then v_achievements:=array(select distinct x from unnest(v_achievements||array['level20']) x); end if;
        if v_level>=36 then v_achievements:=array(select distinct x from unnest(v_achievements||array['level36']) x); end if;
        v_rations:=least(9999,v_rations+10); v_bond:=v_bond+3;
        v_achievements:=array(select distinct x from unnest(v_achievements||array['routine3']) x);
      end if;
    end if;
  end if;

  update public.bc_pet_accounts set
    level=v_level,xp=v_xp,rations=v_rations,bond=v_bond,happiness=v_happiness,
    energy=v_energy,energy_updated_at=v_energy_updated_at,plays=v_plays,feeds=v_feeds,dances=v_dances,tricks=v_tricks,
    skin=v_skin,accessory=v_accessory,daily_gift_date=v_daily_gift_date,play_at=v_play_at,social_at=v_social_at,
    secret_events=v_secret_events,secret_at=v_secret_at,patrol_at=v_patrol_at,patrols=v_patrols,
    routine_date=v_routine_date,routine_actions=v_routine_actions,routine_claimed=v_routine_claimed,
    training_date=v_training_date,training_active=v_training_active,training_round=v_training_round,
    training_hits=v_training_hits,training_target=v_training_target,training_claimed=v_training_claimed,
    expedition_date=v_expedition_date,expedition_active=v_expedition_active,expedition_step=v_expedition_step,
    expedition_score=v_expedition_score,expedition_log=v_expedition_log,expedition_claimed=v_expedition_claimed,
    achievements=v_achievements,
    last_action_at=case when v_action='load' then v_account.last_action_at else v_now end,
    last_load_at=case when v_action='load' then v_now else v_account.last_load_at end,
    updated_at=v_now
  where user_id=v_user;

  v_state:=jsonb_build_object(
    'level',v_level,'xp',v_xp,'rations',v_rations,'bond',v_bond,'happiness',v_happiness,
    'energy',v_energy,'energyAt',extract(epoch from v_energy_updated_at)*1000,
    'plays',v_plays,'feeds',v_feeds,'dances',v_dances,'tricks',v_tricks,
    'skin',v_skin,'accessory',v_accessory,'dailyGift',case when v_daily_gift_date=current_date then to_char(current_date,'YYYY-MM-DD') else '' end,
    'missionDate',to_char(current_date,'YYYY-MM-DD'),'missionPlays',0,
    'secretEvents',v_secret_events,'secretAt',coalesce(extract(epoch from v_secret_at)*1000,0),'patrolAt',coalesce(extract(epoch from v_patrol_at)*1000,0),'patrols',v_patrols,
    'routineDate',to_char(v_routine_date,'YYYY-MM-DD'),'routineActions',to_jsonb(v_routine_actions),'routineClaimed',v_routine_claimed,
    'trainingDate',to_char(v_training_date,'YYYY-MM-DD'),'trainingActive',v_training_active,
    'trainingRound',v_training_round,'trainingHits',v_training_hits,'trainingTarget',-1,'trainingClaimed',v_training_claimed,
    'expeditionDate',to_char(v_expedition_date,'YYYY-MM-DD'),'expeditionActive',v_expedition_active,
    'expeditionStep',v_expedition_step,'expeditionScore',v_expedition_score,'expeditionLog',v_expedition_log,'expeditionClaimed',v_expedition_claimed,
    'achievements',to_jsonb(v_achievements)
  );
  v_result:=jsonb_build_object('routineReward',v_routine_reward,'xpGain',v_xp_gain,'rationsGain',v_ration_gain,
    'bondGain',v_bond_gain,'happinessGain',v_happiness_gain,'energyGain',v_energy_gain,
    'trainingHit',case when v_action='training_shoot' then v_training_hit else null end,
    'trainingFinished',v_action='training_shoot' and v_training_claimed,
    'expeditionFinished',v_action='expedition_choose' and v_expedition_claimed);
  v_response:=jsonb_build_object('state',v_state,'result',v_result);
  if v_action<>'load' then
    insert into public.bc_pet_requests(user_id,request_id,action,response) values(v_user,p_request_id,v_action,v_response);
    update public.bc_pet_requests set response=null
    where user_id=v_user and created_at<clock_timestamp()-interval '7 days' and response is not null;
  end if;
  return v_response;
end;
$pet$;

revoke all on function public.bc_pet_action(text,jsonb,uuid) from public, anon, authenticated;
grant execute on function public.bc_pet_action(text,jsonb,uuid) to authenticated;
