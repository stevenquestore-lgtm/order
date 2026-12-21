-- Steel Arena Reforged Stage 5: server-verified BCoin progression contracts.
-- This adds claim history only; existing wallets, runs, vehicles, modules and loadouts remain untouched.
begin;

create table if not exists public.bc_steel_contract_claims (
  user_id uuid not null references auth.users(id) on delete cascade,
  contract_date date not null,
  contract_id text not null check (contract_id in ('first_deployment','steel_hunter','wavebreaker','boss_breaker','veteran')),
  reward bigint not null check (reward between 1 and 100),
  claimed_at timestamptz not null default clock_timestamp(),
  primary key(user_id,contract_date,contract_id)
);
create table if not exists public.bc_steel_contract_requests (
  user_id uuid not null references auth.users(id) on delete cascade,
  request_id uuid not null,
  action text not null check (action='claim'),
  response jsonb,
  created_at timestamptz not null default clock_timestamp(),
  primary key(user_id,request_id)
);
alter table public.bc_steel_contract_claims enable row level security;
alter table public.bc_steel_contract_requests enable row level security;
revoke all on public.bc_steel_contract_claims,public.bc_steel_contract_requests from public,anon,authenticated;

create or replace function public.bc_steel_progression_action(
  p_action text,
  p_contract_id text default null,
  p_request_id uuid default null
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $steel_progression$
declare
  v_user uuid:=auth.uid();
  v_coin public.bc_coin_accounts%rowtype;
  v_request_action text;
  v_cached jsonb;
  v_contract text;
  v_reward bigint;
  v_runs integer:=0;
  v_kills integer:=0;
  v_wave integer:=0;
  v_bosses integer:=0;
  v_claimed boolean:=false;
  v_contracts jsonb;
  v_rank text;
  v_total_runs integer:=0;
  v_response jsonb;
begin
  if v_user is null then raise exception 'Нужно войти в аккаунт.' using errcode='42501'; end if;
  perform 1 from public.profiles p where p.id=v_user for update;
  if not found then raise exception 'Профиль командира не найден.'; end if;
  if public.bc_user_is_restricted('account_lock') then
    raise exception 'Аккаунт ограничен.' using errcode='42501';
  end if;
  if p_action not in ('load','claim') then raise exception 'Неизвестная операция прогрессии Steel Arena.'; end if;

  insert into public.bc_coin_accounts(user_id) values(v_user) on conflict(user_id) do nothing;
  select * into v_coin from public.bc_coin_accounts where user_id=v_user for update;

  -- Only completed runs with a server-created reward row count toward contracts.
  select count(*)::integer,
         coalesce(sum(greatest(0,w.kills)),0)::integer,
         coalesce(max(greatest(1,w.wave)),0)::integer,
         coalesce(sum(greatest(0,w.bosses)),0)::integer
    into v_runs,v_kills,v_wave,v_bosses
  from public.bc_steel_rewards w
  join public.bc_steel_runs r on r.id=w.run_id and r.user_id=w.user_id
  where w.user_id=v_user
    and r.status='finished'
    and r.finished_at >= current_date::timestamptz
    and r.elapsed_seconds >= case r.mode when 'capture' then 45 when 'defense' then 90 else 60 end;

  select count(*)::integer into v_total_runs
  from public.bc_steel_rewards w
  join public.bc_steel_runs r on r.id=w.run_id and r.user_id=w.user_id
  where w.user_id=v_user and r.status='finished'
    and r.elapsed_seconds >= case r.mode when 'capture' then 45 when 'defense' then 90 else 60 end;

  if p_action='load' then
    perform public.bc_steel_rate_limit('steel_progression_load',40,60);
    v_rank:=case
      when v_total_runs>=100 then 'ЛЕГЕНДА'
      when v_total_runs>=50 then 'ЭЛИТА'
      when v_total_runs>=20 then 'ВЕТЕРАН'
      when v_total_runs>=5 then 'ОПЫТНЫЙ'
      else 'НОВИЧОК' end;
    select coalesce(jsonb_agg(jsonb_build_object(
      'id',c.contract_id,'title',c.title,'description',c.description,
      'target',c.target,'progress',least(c.target,c.progress),
      'reward',c.reward,'claimed',exists(
        select 1 from public.bc_steel_contract_claims x
        where x.user_id=v_user and x.contract_date=current_date and x.contract_id=c.contract_id
      )
    ) order by c.sort_order),'[]'::jsonb)
    into v_contracts
    from (values
      ('first_deployment'::text,'ПЕРВОЕ РАЗВЁРТЫВАНИЕ'::text,'Заверши одну подтверждённую операцию сегодня.'::text,1::integer,v_runs,25::bigint,1),
      ('steel_hunter','СТАЛЬНОЙ ОХОТНИК','Набери 10 подтверждённых уничтожений за день.',10,v_kills,40,2),
      ('wavebreaker','ПРОРЫВ ВОЛН','Достигни 5-й подтверждённой волны.',5,v_wave,50,3),
      ('boss_breaker','ОХОТА НА БОССА','Победи одного подтверждённого босса.',1,v_bosses,60,4),
      ('veteran','ТРИ ВЫЛЕТА','Заверши три подтверждённые операции сегодня.',3,v_runs,75,5)
    ) as c(contract_id,title,description,target,progress,reward,sort_order);
    return jsonb_build_object('state',jsonb_build_object(
      'balance',v_coin.balance,'rank',v_rank,'verified_runs',v_total_runs,
      'today',jsonb_build_object('runs',v_runs,'kills',v_kills,'best_wave',v_wave,'bosses',v_bosses),
      'contracts',v_contracts
    ));
  end if;

  if p_request_id is null then raise exception 'Не передан идентификатор получения контракта.'; end if;
  if p_contract_id is null or p_contract_id not in ('first_deployment','steel_hunter','wavebreaker','boss_breaker','veteran') then
    raise exception 'Неизвестный контракт Steel Arena.';
  end if;
  insert into public.bc_steel_contract_requests(user_id,request_id,action)
  values(v_user,p_request_id,'claim') on conflict(user_id,request_id) do nothing;
  select action,response into v_request_action,v_cached
  from public.bc_steel_contract_requests
  where user_id=v_user and request_id=p_request_id for update;
  if v_request_action<>'claim' then raise exception 'Идентификатор уже использован для другой операции прогрессии.'; end if;
  if v_cached is not null then return v_cached; end if;

  v_contract:=p_contract_id;
  v_reward:=case v_contract when 'first_deployment' then 25 when 'steel_hunter' then 40
    when 'wavebreaker' then 50 when 'boss_breaker' then 60 when 'veteran' then 75 end;
  if exists(select 1 from public.bc_steel_contract_claims
    where user_id=v_user and contract_date=current_date and contract_id=v_contract) then
    raise exception 'Этот контракт уже получен сегодня.';
  end if;
  if (v_contract='first_deployment' and v_runs<1)
    or (v_contract='steel_hunter' and v_kills<10)
    or (v_contract='wavebreaker' and v_wave<5)
    or (v_contract='boss_breaker' and v_bosses<1)
    or (v_contract='veteran' and v_runs<3) then
    raise exception 'Условия контракта ещё не выполнены.';
  end if;

  perform public.bc_steel_rate_limit('steel_contract_claim',20,3600);
  update public.bc_coin_accounts
    set balance=balance+v_reward,lifetime_earned=lifetime_earned+v_reward,
        daily_earned=daily_earned+v_reward,updated_at=clock_timestamp()
    where user_id=v_user returning * into v_coin;
  insert into public.bc_coin_ledger(user_id,amount,balance_after,kind,source,source_key,description)
  values(v_user,v_reward,v_coin.balance,'earn','steel_contract',
    'steel-contract:'||current_date::text||':'||v_contract,
    'Контракт Steel Arena: '||v_contract)
  on conflict(user_id,source_key) do nothing;
  insert into public.bc_steel_contract_claims(user_id,contract_date,contract_id,reward)
  values(v_user,current_date,v_contract,v_reward);
  v_response:=jsonb_build_object('claimed',true,'contract_id',v_contract,'reward_bc',v_reward,
    'state',jsonb_build_object('balance',v_coin.balance));
  update public.bc_steel_contract_requests set response=v_response
  where user_id=v_user and request_id=p_request_id;
  return v_response;
end;
$steel_progression$;

revoke all on function public.bc_steel_progression_action(text,text,uuid) from public,anon,authenticated;
grant execute on function public.bc_steel_progression_action(text,text,uuid) to authenticated;
commit;
