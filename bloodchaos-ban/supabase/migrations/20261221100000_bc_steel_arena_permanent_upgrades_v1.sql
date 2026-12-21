-- STEEL ARENA 2.0: persistent, server-owned tank upgrades paid with BCoin.
create table if not exists public.bc_steel_upgrades (
  user_id uuid primary key references auth.users(id) on delete cascade,
  levels jsonb not null default '{"armor":0,"engine":0,"cannon":0,"reload":0,"special":0}'::jsonb
    check (jsonb_typeof(levels)='object'),
  updated_at timestamptz not null default clock_timestamp()
);
create table if not exists public.bc_steel_upgrade_requests (
  user_id uuid not null references auth.users(id) on delete cascade,
  request_id uuid not null,
  action text not null check (action in ('purchase')),
  response jsonb,
  created_at timestamptz not null default clock_timestamp(),
  primary key(user_id,request_id)
);
alter table public.bc_steel_upgrades enable row level security;
alter table public.bc_steel_upgrade_requests enable row level security;
revoke all on public.bc_steel_upgrades,public.bc_steel_upgrade_requests from public,anon,authenticated;

create or replace function public.bc_steel_upgrade_action(
  p_action text,
  p_upgrade text default null,
  p_request_id uuid default null
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $steel_upgrade$
declare
  v_user uuid:=auth.uid();
  v_coin record;
  v_upgrade public.bc_steel_upgrades%rowtype;
  v_request_action text;
  v_cached jsonb;
  v_level integer;
  v_base_cost bigint;
  v_cost bigint;
  v_response jsonb;
begin
  if v_user is null then raise exception 'Нужно войти в аккаунт.' using errcode='42501'; end if;
  perform 1 from public.profiles p where p.id=v_user for update;
  if not found then raise exception 'Профиль командира не найден.'; end if;
  if public.bc_user_is_restricted('account_lock') then
    raise exception 'Аккаунт ограничен.' using errcode='42501';
  end if;

  insert into public.bc_coin_accounts(user_id) values(v_user) on conflict(user_id) do nothing;
  select * into v_coin from public.bc_coin_accounts where user_id=v_user for update;
  insert into public.bc_steel_upgrades(user_id) values(v_user) on conflict(user_id) do nothing;
  select * into v_upgrade from public.bc_steel_upgrades where user_id=v_user for update;

  if p_action='load' then
    return jsonb_build_object('state',jsonb_build_object(
      'balance',v_coin.balance,'levels',v_upgrade.levels
    ));
  end if;
  if p_action<>'purchase' then raise exception 'Неизвестное действие мастерской Steel Arena.'; end if;
  if p_upgrade is null or p_upgrade not in ('armor','engine','cannon','reload','special') then
    raise exception 'Неизвестная ветка улучшения.';
  end if;
  if p_request_id is null then raise exception 'Не передан идентификатор покупки.'; end if;

  insert into public.bc_steel_upgrade_requests(user_id,request_id,action)
  values(v_user,p_request_id,p_action) on conflict(user_id,request_id) do nothing;
  select action,response into v_request_action,v_cached
  from public.bc_steel_upgrade_requests
  where user_id=v_user and request_id=p_request_id for update;
  if v_request_action<>p_action then
    raise exception 'Идентификатор уже использован для другого действия мастерской.';
  end if;
  if v_cached is not null then return v_cached; end if;

  v_level:=coalesce((v_upgrade.levels->>p_upgrade)::integer,0);
  if v_level<0 or v_level>=10 then raise exception 'Эта ветка уже улучшена до максимального уровня.'; end if;
  v_base_cost:=case p_upgrade
    when 'armor' then 140
    when 'engine' then 140
    when 'cannon' then 180
    when 'reload' then 180
    when 'special' then 220
  end;
  v_cost:=v_base_cost*(v_level+1);
  if v_coin.balance<v_cost then raise exception 'Недостаточно BCoin для этого улучшения.'; end if;
  perform public.bc_steel_rate_limit('steel_upgrade_purchase',20,3600);

  update public.bc_coin_accounts
  set balance=balance-v_cost,lifetime_spent=lifetime_spent+v_cost,updated_at=clock_timestamp()
  where user_id=v_user returning * into v_coin;
  insert into public.bc_coin_ledger(user_id,amount,balance_after,kind,source,source_key,description)
  values(
    v_user,-v_cost,v_coin.balance,'spend','steel_workshop',
    'steel-upgrade:'||p_request_id::text,
    'Постоянное улучшение Steel Arena: '||p_upgrade||' · уровень '||(v_level+1)
  );
  update public.bc_steel_upgrades
  set levels=jsonb_set(levels,array[p_upgrade],to_jsonb(v_level+1),true),
      updated_at=clock_timestamp()
  where user_id=v_user returning * into v_upgrade;

  v_response:=jsonb_build_object('purchased',true,'upgrade',p_upgrade,'level',v_level+1,
    'cost',v_cost,'state',jsonb_build_object('balance',v_coin.balance,'levels',v_upgrade.levels));
  update public.bc_steel_upgrade_requests set response=v_response
  where user_id=v_user and request_id=p_request_id;
  return v_response;
end;
$steel_upgrade$;

revoke all on function public.bc_steel_upgrade_action(text,text,uuid) from public,anon,authenticated;
grant execute on function public.bc_steel_upgrade_action(text,text,uuid) to authenticated;


-- Verified per-wave BCoin milestones. Client may request a wave, but the server
-- derives the maximum reachable wave from elapsed time on the active run.
create table if not exists public.bc_steel_wave_daily (
  user_id uuid primary key references auth.users(id) on delete cascade,
  daily_date date not null default current_date,
  rewarded bigint not null default 0 check (rewarded between 0 and 250),
  updated_at timestamptz not null default clock_timestamp()
);
create table if not exists public.bc_steel_wave_rewards (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  run_id uuid not null references public.bc_steel_runs(id) on delete cascade,
  wave integer not null check (wave between 1 and 1000),
  reward bigint not null check (reward between 0 and 60),
  created_at timestamptz not null default clock_timestamp(),
  unique(user_id,run_id,wave)
);
create table if not exists public.bc_steel_wave_requests (
  user_id uuid not null references auth.users(id) on delete cascade,
  request_id uuid not null,
  action text not null check (action='wave_reward'),
  response jsonb,
  created_at timestamptz not null default clock_timestamp(),
  primary key(user_id,request_id)
);
alter table public.bc_steel_wave_daily enable row level security;
alter table public.bc_steel_wave_rewards enable row level security;
alter table public.bc_steel_wave_requests enable row level security;
revoke all on public.bc_steel_wave_daily,public.bc_steel_wave_rewards,public.bc_steel_wave_requests from public,anon,authenticated;

create or replace function public.bc_steel_wave_reward_action(
  p_run_id uuid,
  p_wave integer,
  p_kills integer,
  p_request_id uuid
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $steel_wave_reward$
declare
  v_user uuid:=auth.uid();
  v_coin record;
  v_run public.bc_steel_runs%rowtype;
  v_daily public.bc_steel_wave_daily%rowtype;
  v_request_action text;
  v_cached jsonb;
  v_elapsed integer;
  v_elapsed_to_wave integer:=0;
  v_wave_duration integer;
  v_i integer;
  v_max_wave integer:=0;
  v_reward bigint;
  v_claimed_kills integer;
  v_valid_kills integer;
  v_required_kills integer;
  v_existing bigint;
  v_response jsonb;
begin
  if v_user is null then raise exception 'Нужно войти в аккаунт.' using errcode='42501'; end if;
  if p_run_id is null or p_request_id is null or p_wave is null or p_wave<1 or p_wave>1000 or p_kills is null then
    raise exception 'Некорректный запрос награды волны.';
  end if;
  perform 1 from public.profiles p where p.id=v_user for update;
  if not found then raise exception 'Профиль командира не найден.'; end if;
  if public.bc_user_is_restricted('account_lock') then
    raise exception 'Аккаунт ограничен.' using errcode='42501';
  end if;
  perform public.bc_steel_rate_limit('steel_wave_reward',100,3600);

  update public.bc_coin_accounts set daily_date=current_date,daily_earned=0,updated_at=clock_timestamp()
  where user_id=v_user and daily_date<>current_date;
  insert into public.bc_coin_accounts(user_id) values(v_user) on conflict(user_id) do nothing;
  select * into v_coin from public.bc_coin_accounts where user_id=v_user for update;

  insert into public.bc_steel_wave_daily(user_id) values(v_user) on conflict(user_id) do nothing;
  select * into v_daily from public.bc_steel_wave_daily where user_id=v_user for update;
  if v_daily.daily_date<>current_date then
    update public.bc_steel_wave_daily set daily_date=current_date,rewarded=0,updated_at=clock_timestamp()
    where user_id=v_user returning * into v_daily;
  end if;

  insert into public.bc_steel_wave_requests(user_id,request_id,action)
  values(v_user,p_request_id,'wave_reward') on conflict(user_id,request_id) do nothing;
  select action,response into v_request_action,v_cached
  from public.bc_steel_wave_requests
  where user_id=v_user and request_id=p_request_id for update;
  if v_request_action<>'wave_reward' then raise exception 'Идентификатор уже использован для другой операции.'; end if;
  if v_cached is not null then return v_cached; end if;

  select * into v_run from public.bc_steel_runs
  where id=p_run_id and user_id=v_user for update;
  if not found or v_run.status not in ('active','finished') or v_run.mode<>'survival' then
    raise exception 'Активная операция выживания не найдена.';
  end if;
  v_elapsed:=greatest(0,floor(extract(epoch from (clock_timestamp()-v_run.started_at)))::integer);
  for v_i in 1..50 loop
    v_wave_duration:=case when v_i=1 then 15 when v_i=2 then 20 when v_i=3 then 30 else 30+(v_i-3)*7 end;
    v_elapsed_to_wave:=v_elapsed_to_wave+v_wave_duration+5;
    if v_elapsed<v_elapsed_to_wave then exit; end if;
    v_max_wave:=v_i;
  end loop;
  if p_wave>v_max_wave then raise exception 'Эта волна ещё не подтверждена сервером.'; end if;
  v_claimed_kills:=greatest(0,least(10000,p_kills));
  v_valid_kills:=least(v_claimed_kills,greatest(0,floor(v_elapsed*0.35)::integer),500);
  v_required_kills:=4+p_wave*2;
  if v_valid_kills<v_required_kills then raise exception 'Недостаточно подтверждённых уничтожений для награды этой волны.'; end if;

  select reward into v_existing from public.bc_steel_wave_rewards
  where user_id=v_user and run_id=p_run_id and wave=p_wave;
  if found then
    v_response:=jsonb_build_object('confirmed',true,'already_claimed',true,'reward_bc',0,
      'validated_wave',p_wave,'validated_kills',v_valid_kills,'state',jsonb_build_object('balance',v_coin.balance));
    update public.bc_steel_wave_requests set response=v_response
    where user_id=v_user and request_id=p_request_id;
    return v_response;
  end if;

  v_reward:=case when p_wave%5=0 then 60 else 10 end;
  v_reward:=least(v_reward,greatest(0,250-v_daily.rewarded));
  if v_reward>0 then
    update public.bc_coin_accounts set balance=balance+v_reward,
      lifetime_earned=lifetime_earned+v_reward,daily_earned=daily_earned+v_reward,
      updated_at=clock_timestamp()
    where user_id=v_user returning * into v_coin;
    insert into public.bc_coin_ledger(user_id,amount,balance_after,kind,source,source_key,description)
    values(v_user,v_reward,v_coin.balance,'earn','steel_wave_milestone',
      'steel-wave:'||p_run_id::text||':'||p_wave::text,
      'Награда за подтверждённую волну Steel Arena №'||p_wave);
    update public.bc_steel_wave_daily set rewarded=rewarded+v_reward,updated_at=clock_timestamp()
    where user_id=v_user returning * into v_daily;
  end if;
  insert into public.bc_steel_wave_rewards(user_id,run_id,wave,reward)
  values(v_user,p_run_id,p_wave,v_reward);
  v_response:=jsonb_build_object('confirmed',true,'already_claimed',false,'reward_bc',v_reward,
    'validated_wave',p_wave,'validated_kills',v_valid_kills,'daily_rewarded',v_daily.rewarded,
    'state',jsonb_build_object('balance',v_coin.balance));
  update public.bc_steel_wave_requests set response=v_response
  where user_id=v_user and request_id=p_request_id;
  return v_response;
end;
$steel_wave_reward$;

revoke all on function public.bc_steel_wave_reward_action(uuid,integer,integer,uuid) from public,anon,authenticated;
grant execute on function public.bc_steel_wave_reward_action(uuid,integer,integer,uuid) to authenticated;
