-- BLOODCHAOS BC ECONOMY 2.0
-- Preserve existing server garage credits, convert them once into BCoin, and retire the separate spendable balance.
alter table public.bc_steel_accounts
  add column if not exists legacy_credits bigint not null default 0 check (legacy_credits >= 0);

do $migration$
declare r record; v_balance bigint;
begin
  for r in select user_id,credits from public.bc_steel_accounts where credits>0 order by user_id loop
    insert into public.bc_coin_accounts(user_id) values(r.user_id) on conflict(user_id) do nothing;
    perform 1 from public.bc_coin_accounts where user_id=r.user_id for update;
    if not exists(select 1 from public.bc_coin_ledger where user_id=r.user_id and source_key='steel-credits-conversion:'||r.user_id::text) then
      update public.bc_coin_accounts set balance=balance+r.credits,lifetime_earned=lifetime_earned+r.credits,updated_at=clock_timestamp()
      where user_id=r.user_id returning balance into v_balance;
      insert into public.bc_coin_ledger(user_id,amount,balance_after,kind,source,source_key,description)
      values(r.user_id,r.credits,v_balance,'earn','steel_legacy_conversion','steel-credits-conversion:'||r.user_id::text,'Перенос исторического баланса ангара в BCoin');
    end if;
    update public.bc_steel_accounts set legacy_credits=legacy_credits+credits,credits=0,updated_at=clock_timestamp()
    where user_id=r.user_id;
  end loop;
end;
$migration$;

CREATE OR REPLACE FUNCTION public.bc_steel_action(p_action text, p_payload jsonb DEFAULT '{}'::jsonb, p_request_id uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_user uuid:=auth.uid();
  v_account public.bc_steel_accounts%rowtype;
  v_coin_account public.bc_coin_accounts%rowtype;
  v_run public.bc_steel_runs%rowtype;
  v_request_action text;
  v_cached jsonb;
  v_response jsonb;
  v_state jsonb;
  v_run_id uuid;
  v_mode text;
  v_map text;
  v_class text;
  v_paint text;
  v_cost bigint;
  v_elapsed integer;
  v_min_reward_seconds integer;
  v_elapsed_to_wave integer;
  v_wave_duration integer;
  v_i integer;
  v_max_wave integer;
  v_claimed_kills integer;
  v_claimed_wave integer;
  v_claimed_bosses integer;
  v_valid_kills integer;
  v_valid_wave integer;
  v_valid_bosses integer;
  v_valid_won boolean;
  v_coin_reward bigint:=0;
begin
  if v_user is null then raise exception 'Нужно войти в аккаунт.'; end if;
  perform 1 from public.profiles p where p.id=v_user for update;
  if not found then raise exception 'Профиль командира не найден.'; end if;
  if public.bc_user_is_restricted('account_lock') then raise exception 'Аккаунт ограничен.' using errcode='42501'; end if;
  insert into public.bc_coin_accounts(user_id) values(v_user) on conflict(user_id) do nothing;
  select * into v_coin_account from public.bc_coin_accounts where user_id=v_user for update;
  delete from public.bc_steel_requests where user_id=v_user and created_at<clock_timestamp()-interval '7 days';

  insert into public.bc_steel_accounts(user_id) values(v_user)
  on conflict(user_id) do nothing;
  select * into v_account from public.bc_steel_accounts where user_id=v_user for update;

  if p_action='load' then
    perform public.bc_steel_rate_limit('steel_load',30,10);
    v_state:=jsonb_build_object(
      'balance',v_coin_account.balance,
      'unlocked',v_account.unlocked_classes,
      'selected',v_account.selected_class,
      'paint',v_account.selected_paint,
      'unlockedPaints',v_account.unlocked_paints,
      'bestKills',v_account.best_kills
    );
    return jsonb_build_object('state',v_state);
  end if;

  if p_action is null or p_action not in ('start','finish','abandon','buy_class','select_class','buy_paint','select_paint') then
    raise exception 'Неизвестное действие Steel Arena.';
  end if;
  if p_request_id is null then raise exception 'Не передан идентификатор запроса.'; end if;

  insert into public.bc_steel_requests(user_id,request_id,action)
  values(v_user,p_request_id,p_action)
  on conflict(user_id,request_id) do nothing;
  select action,response into v_request_action,v_cached
  from public.bc_steel_requests
  where user_id=v_user and request_id=p_request_id
  for update;
  if v_request_action<>p_action then raise exception 'Идентификатор уже использован для другого действия.'; end if;
  if v_cached is not null then return v_cached; end if;

  if p_action='start' then
    v_mode:=coalesce(p_payload->>'mode','survival');
    v_map:=coalesce(p_payload->>'map','depot');
    v_class:=coalesce(p_payload->>'class',v_account.selected_class);
    if v_mode not in ('survival','capture','defense') then raise exception 'Неизвестный режим операции.'; end if;
    if v_map not in ('depot','canyon','arctic') then raise exception 'Неизвестная карта.'; end if;
    if v_class<>v_account.selected_class or coalesce((v_account.unlocked_classes->>v_class)::boolean,false)=false then
      raise exception 'Выбранная боевая машина не подтверждена ангаром.';
    end if;
    perform public.bc_steel_rate_limit('steel_start',10,3600);
    update public.bc_steel_runs set status='abandoned',finished_at=now()
    where user_id=v_user and status='active';
    insert into public.bc_steel_runs(user_id,mode,map,tank_class,started_at)
    values(v_user,v_mode,v_map,v_account.selected_class,clock_timestamp())
    returning * into v_run;
    v_run_id:=v_run.id;
    v_state:=jsonb_build_object(
      'balance',v_coin_account.balance,
      'unlocked',v_account.unlocked_classes,
      'selected',v_account.selected_class,
      'paint',v_account.selected_paint,
      'unlockedPaints',v_account.unlocked_paints,
      'bestKills',v_account.best_kills
    );
    v_response:=jsonb_build_object('run_id',v_run_id,'started_at',v_run.started_at,'state',v_state);

  elsif p_action='finish' then
    v_run_id:=nullif(p_payload->>'run_id','')::uuid;
    if v_run_id is null then raise exception 'Не найден идентификатор операции.'; end if;
    select * into v_run from public.bc_steel_runs
    where id=v_run_id and user_id=v_user for update;
    if not found or v_run.status<>'active' then raise exception 'Операция уже закрыта или не принадлежит аккаунту.'; end if;

    v_elapsed:=greatest(0,floor(extract(epoch from (clock_timestamp()-v_run.started_at)))::integer);
    if v_elapsed>7200 then
      update public.bc_steel_runs set status='abandoned',finished_at=now(),elapsed_seconds=v_elapsed where id=v_run_id;
      v_state:=jsonb_build_object('balance',v_coin_account.balance,'unlocked',v_account.unlocked_classes,'selected',v_account.selected_class,'paint',v_account.selected_paint,'unlockedPaints',v_account.unlocked_paints,'bestKills',v_account.best_kills);
      v_response:=jsonb_build_object('state',v_state,'reward_bc',0,'validated_kills',0,'validated_wave',1,'validated_bosses',0,'elapsed_seconds',v_elapsed,'won',false,'abandoned',true);
      update public.bc_steel_requests set response=v_response where user_id=v_user and request_id=p_request_id;
      return v_response;
    end if;
    -- A run that overlaps any account lock is permanently ineligible for rewards,
    -- even if the sanction is later revoked or expires before the finish retry.
    if exists (
      select 1 from public.bc_user_sanctions s
      where s.user_id=v_user and s.kind='account_lock'
        and s.created_at>=v_run.started_at
    ) then
      update public.bc_steel_runs set status='abandoned',finished_at=now(),elapsed_seconds=v_elapsed where id=v_run_id;
      v_state:=jsonb_build_object('balance',v_coin_account.balance,'unlocked',v_account.unlocked_classes,'selected',v_account.selected_class,'paint',v_account.selected_paint,'unlockedPaints',v_account.unlocked_paints,'bestKills',v_account.best_kills);
      v_response:=jsonb_build_object('state',v_state,'reward_bc',0,'validated_kills',0,'validated_wave',1,'validated_bosses',0,'elapsed_seconds',v_elapsed,'won',false,'abandoned',true);
      update public.bc_steel_requests set response=v_response where user_id=v_user and request_id=p_request_id;
      return v_response;
    end if;
    v_claimed_kills:=greatest(0,least(10000,coalesce(nullif(p_payload->>'kills','')::integer,0)));
    v_claimed_wave:=greatest(1,least(1000,coalesce(nullif(p_payload->>'wave','')::integer,1)));
    v_claimed_bosses:=greatest(0,least(100,coalesce(nullif(p_payload->>'bosses','')::integer,0)));

    if v_run.mode='survival' then
      v_max_wave:=1;
      v_elapsed_to_wave:=0;
      for v_i in 1..50 loop
        if v_elapsed<v_elapsed_to_wave then exit; end if;
        v_max_wave:=v_i;
        v_wave_duration:=case when v_i=1 then 15 when v_i=2 then 20 when v_i=3 then 30 else 30+(v_i-3)*7 end;
        v_elapsed_to_wave:=v_elapsed_to_wave+v_wave_duration+5;
      end loop;
    else
      v_max_wave:=1;
    end if;
    v_valid_wave:=least(v_claimed_wave,v_max_wave);
    v_valid_kills:=least(v_claimed_kills,greatest(0,floor(v_elapsed*0.35)::integer),500);
    v_valid_bosses:=least(v_claimed_bosses,floor(v_valid_wave/5.0)::integer);
    -- Objective completion is currently evaluated only by the game client.
    -- Do not persist a client-claimed win as authoritative server statistics.
    -- Rewards remain time-based; wins stay false until objective progress is
    -- independently reported and validated by the server.
    v_valid_won:=false;

    v_min_reward_seconds:=case v_run.mode when 'capture' then 45 when 'defense' then 90 else 60 end;
    if v_elapsed<v_min_reward_seconds then
      v_valid_kills:=0;v_valid_wave:=1;v_valid_bosses:=0;v_valid_won:=false;
    end if;
    update public.bc_steel_accounts set daily_date=current_date,best_kills=greatest(best_kills,v_valid_kills),updated_at=now()
    where user_id=v_user returning * into v_account;
    update public.bc_steel_runs
    set status='finished',finished_at=now(),elapsed_seconds=v_elapsed,
        claimed_kills=v_claimed_kills,validated_kills=v_valid_kills,
        claimed_wave=v_claimed_wave,validated_wave=v_valid_wave,
        claimed_bosses=v_claimed_bosses,validated_bosses=v_valid_bosses,
        won=v_valid_won,xp_awarded=0,credits_awarded=0
    where id=v_run_id;
    insert into public.bc_steel_rewards(run_id,user_id,credits,xp,kills,wave,bosses,won)
    values(v_run_id,v_user,0,0,v_valid_kills,v_valid_wave,v_valid_bosses,v_valid_won);
    select coalesce(l.amount,0) into v_coin_reward from public.bc_coin_ledger l
    where l.user_id=v_user and l.source_key='steel-run:'||v_run_id::text;
    v_coin_reward:=coalesce(v_coin_reward,0);
    select * into v_coin_account from public.bc_coin_accounts where user_id=v_user;
    v_state:=jsonb_build_object('balance',v_coin_account.balance,'unlocked',v_account.unlocked_classes,
      'selected',v_account.selected_class,'paint',v_account.selected_paint,
      'unlockedPaints',v_account.unlocked_paints,'bestKills',v_account.best_kills);
    v_response:=jsonb_build_object('state',v_state,'reward_bc',v_coin_reward,
      'validated_kills',v_valid_kills,'validated_wave',v_valid_wave,
      'validated_bosses',v_valid_bosses,'elapsed_seconds',v_elapsed,'won',v_valid_won);
  elsif p_action='abandon' then
    perform public.bc_steel_rate_limit('steel_abandon',20,3600);
    v_run_id:=nullif(p_payload->>'run_id','')::uuid;
    update public.bc_steel_runs set status='abandoned',finished_at=now()
    where id=v_run_id and user_id=v_user and status='active';
    v_response:=jsonb_build_object('abandoned',found);

  elsif p_action='buy_class' or p_action='select_class' then
    v_class:=p_payload->>'class';
    if v_class is null or v_class not in ('medium','scout','heavy') then raise exception 'Неизвестный класс танка.'; end if;
    if p_action='buy_class' then
      if not coalesce((v_account.unlocked_classes->>v_class)::boolean,false) then
        v_cost:=case v_class when 'scout' then 350 when 'heavy' then 700 else 0 end;
        if v_coin_account.balance<v_cost then raise exception 'Недостаточно BCoin.'; end if;
        perform public.bc_steel_rate_limit('steel_garage',20,3600);
        if v_cost>0 then
          update public.bc_coin_accounts set balance=balance-v_cost,lifetime_spent=lifetime_spent+v_cost,updated_at=clock_timestamp()
          where user_id=v_user returning * into v_coin_account;
          insert into public.bc_coin_ledger(user_id,amount,balance_after,kind,source,source_key,description)
          values(v_user,-v_cost,v_coin_account.balance,'spend','steel_garage','steel-garage:'||p_request_id::text,'Покупка танка: '||v_class)
          on conflict(user_id,source_key) do nothing;
        end if;
        update public.bc_steel_accounts set unlocked_classes=jsonb_set(unlocked_classes,array[v_class],'true'::jsonb,true),
          selected_class=v_class,updated_at=now() where user_id=v_user returning * into v_account;
      else
        perform public.bc_steel_rate_limit('steel_garage_select',20,3600);
        update public.bc_steel_accounts set selected_class=v_class,updated_at=now()
        where user_id=v_user returning * into v_account;
      end if;
    else
      if not coalesce((v_account.unlocked_classes->>v_class)::boolean,false) then raise exception 'Этот танк ещё закрыт.'; end if;
      perform public.bc_steel_rate_limit('steel_garage_select',20,3600);
      update public.bc_steel_accounts set selected_class=v_class,updated_at=now()
      where user_id=v_user returning * into v_account;
    end if;
    v_state:=jsonb_build_object(
      'balance',v_coin_account.balance,'unlocked',v_account.unlocked_classes,
      'selected',v_account.selected_class,'paint',v_account.selected_paint,
      'unlockedPaints',v_account.unlocked_paints,'bestKills',v_account.best_kills
    );
    v_response:=jsonb_build_object('state',v_state);

  elsif p_action='buy_paint' or p_action='select_paint' then
    v_paint:=p_payload->>'paint';
    if v_paint is null or v_paint not in ('olive','desert','arctic','digital','overlord','wraith','abyss','toxin') then raise exception 'Неизвестный камуфляж.'; end if;
    if p_action='buy_paint' then
      if not coalesce((v_account.unlocked_paints->>v_paint)::boolean,false) then
        v_cost:=case v_paint when 'desert' then 250 when 'arctic' then 250 when 'digital' then 500 when 'overlord' then 650 when 'wraith' then 700 when 'abyss' then 800 when 'toxin' then 650 else 0 end;
        if v_coin_account.balance<v_cost then raise exception 'Недостаточно BCoin.'; end if;
        perform public.bc_steel_rate_limit('steel_garage',20,3600);
        if v_cost>0 then
          update public.bc_coin_accounts set balance=balance-v_cost,lifetime_spent=lifetime_spent+v_cost,updated_at=clock_timestamp()
          where user_id=v_user returning * into v_coin_account;
          insert into public.bc_coin_ledger(user_id,amount,balance_after,kind,source,source_key,description)
          values(v_user,-v_cost,v_coin_account.balance,'spend','steel_garage','steel-garage:'||p_request_id::text,'Покупка камуфляжа: '||v_paint)
          on conflict(user_id,source_key) do nothing;
        end if;
        update public.bc_steel_accounts set unlocked_paints=jsonb_set(unlocked_paints,array[v_paint],'true'::jsonb,true),
          selected_paint=v_paint,updated_at=now() where user_id=v_user returning * into v_account;
      else
        perform public.bc_steel_rate_limit('steel_garage_select',20,3600);
        update public.bc_steel_accounts set selected_paint=v_paint,updated_at=now()
        where user_id=v_user returning * into v_account;
      end if;
    else
      if not coalesce((v_account.unlocked_paints->>v_paint)::boolean,false) then raise exception 'Этот камуфляж ещё закрыт.'; end if;
      perform public.bc_steel_rate_limit('steel_garage_select',20,3600);
      update public.bc_steel_accounts set selected_paint=v_paint,updated_at=now()
      where user_id=v_user returning * into v_account;
    end if;
    v_state:=jsonb_build_object(
      'balance',v_coin_account.balance,'unlocked',v_account.unlocked_classes,
      'selected',v_account.selected_class,'paint',v_account.selected_paint,
      'unlockedPaints',v_account.unlocked_paints,'bestKills',v_account.best_kills
    );
    v_response:=jsonb_build_object('state',v_state);
  end if;

  update public.bc_steel_requests set response=v_response
  where user_id=v_user and request_id=p_request_id;
  return v_response;
end;
$function$



-- Client-provided legacy balances are archived, never minted into spendable BCoin.
CREATE OR REPLACE FUNCTION public.bc_steel_import_legacy(p_state jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_user uuid:=auth.uid();
  v_account public.bc_steel_accounts%rowtype;
  v_credits bigint;
  v_best_kills integer;
  v_unlocked_classes jsonb;
  v_unlocked_paints jsonb;
  v_selected_class text;
  v_selected_paint text;
begin
  if v_user is null then raise exception 'Нужно войти в аккаунт.' using errcode='42501'; end if;
  perform 1 from public.profiles p where p.id=v_user for update;
  if not found then raise exception 'Профиль командира не найден.'; end if;
  if public.bc_user_is_restricted('account_lock') then raise exception 'Аккаунт ограничен.' using errcode='42501'; end if;
  if p_state is null or jsonb_typeof(p_state)<>'object' or pg_column_size(p_state)>16384 then
    raise exception 'Некорректное или слишком большое старое сохранение ангара.';
  end if;

  insert into public.bc_steel_accounts(user_id) values(v_user) on conflict(user_id) do nothing;
  select * into v_account from public.bc_steel_accounts where user_id=v_user for update;
  if v_account.legacy_imported_at is not null then return jsonb_build_object('imported',false,'reason','already_imported'); end if;
  if v_account.credits<>0 or v_account.legacy_credits<>0 or v_account.unlocked_classes<>'{"medium":true,"scout":false,"heavy":false}'::jsonb
     or v_account.unlocked_paints<>'{"olive":true,"desert":false,"arctic":false,"digital":false,"overlord":false,"wraith":false,"abyss":false,"toxin":false}'::jsonb
     or v_account.selected_class<>'medium' or v_account.selected_paint<>'olive'
     or v_account.best_kills<>0 or v_account.daily_credits<>0 or v_account.daily_xp<>0
     or exists(select 1 from public.bc_steel_runs r where r.user_id=v_user)
     or exists(select 1 from public.bc_steel_requests q where q.user_id=v_user) then
    return jsonb_build_object('imported',false,'reason','server_progress_exists');
  end if;

  v_credits:=least(10000::bigint,greatest(0,case when coalesce(p_state->>'credits','') ~ '^[0-9]{1,18}$' then (p_state->>'credits')::bigint else 0 end));
  v_best_kills:=least(100000,greatest(0,case when coalesce(p_state->>'bestKills','') ~ '^[0-9]{1,9}$' then (p_state->>'bestKills')::integer else 0 end));
  v_unlocked_classes:=jsonb_build_object('medium',true,'scout',coalesce(p_state #>> '{unlocked,scout}','false')='true','heavy',coalesce(p_state #>> '{unlocked,heavy}','false')='true');
  v_unlocked_paints:=jsonb_build_object(
    'olive',true,'desert',coalesce(p_state #>> '{unlockedPaints,desert}','false')='true',
    'arctic',coalesce(p_state #>> '{unlockedPaints,arctic}','false')='true',
    'digital',coalesce(p_state #>> '{unlockedPaints,digital}','false')='true',
    'overlord',coalesce(p_state #>> '{unlockedPaints,overlord}','false')='true',
    'wraith',coalesce(p_state #>> '{unlockedPaints,wraith}','false')='true',
    'abyss',coalesce(p_state #>> '{unlockedPaints,abyss}','false')='true',
    'toxin',coalesce(p_state #>> '{unlockedPaints,toxin}','false')='true'
  );
  v_selected_class:=case when p_state->>'selected' in ('scout','heavy') and coalesce(v_unlocked_classes->>(p_state->>'selected'),'false')='true' then p_state->>'selected' else 'medium' end;
  v_selected_paint:=case when p_state->>'paint' in ('desert','arctic','digital','overlord','wraith','abyss','toxin') and coalesce(v_unlocked_paints->>(p_state->>'paint'),'false')='true' then p_state->>'paint' else 'olive' end;

  update public.bc_steel_accounts set credits=0,legacy_credits=legacy_credits+v_credits,unlocked_classes=v_unlocked_classes,unlocked_paints=v_unlocked_paints,
    selected_class=v_selected_class,selected_paint=v_selected_paint,best_kills=v_best_kills,
    legacy_imported_at=clock_timestamp(),updated_at=clock_timestamp()
  where user_id=v_user;
  return jsonb_build_object('imported',true,'reason','imported');
end;
$function$

