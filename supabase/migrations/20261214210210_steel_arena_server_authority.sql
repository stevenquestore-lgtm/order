-- Server-owned Steel Arena garage, run ledger and bounded rewards.
-- Private per-user action throttling for the Steel Arena service.
create table if not exists public.bc_steel_rate_limits (
  user_id uuid not null references auth.users(id) on delete cascade,
  action text not null,
  window_started_at timestamptz not null default now(),
  request_count integer not null default 0 check (request_count>=0),
  primary key(user_id,action)
);
alter table public.bc_steel_rate_limits enable row level security;
revoke all on public.bc_steel_rate_limits from public,anon,authenticated;

create or replace function public.bc_steel_rate_limit(p_action text,p_max integer,p_window_seconds integer)
returns void
language plpgsql
security definer
set search_path = ''
as $rate$
declare v_user uuid:=auth.uid(); v_allowed uuid;
begin
  if v_user is null then raise exception 'Нужно войти в аккаунт.'; end if;
  if p_action is null or p_max is null or p_window_seconds is null or p_max<1 or p_window_seconds<1 then raise exception 'Некорректный лимит действий.'; end if;
  insert into public.bc_steel_rate_limits(user_id,action,window_started_at,request_count)
  values(v_user,p_action,clock_timestamp(),1)
  on conflict(user_id,action) do update set
    window_started_at=case
      when public.bc_steel_rate_limits.window_started_at<=clock_timestamp()-make_interval(secs=>p_window_seconds)
      then clock_timestamp() else public.bc_steel_rate_limits.window_started_at end,
    request_count=case
      when public.bc_steel_rate_limits.window_started_at<=clock_timestamp()-make_interval(secs=>p_window_seconds)
      then 1 else public.bc_steel_rate_limits.request_count+1 end
  where public.bc_steel_rate_limits.window_started_at<=clock_timestamp()-make_interval(secs=>p_window_seconds)
     or public.bc_steel_rate_limits.request_count<p_max
  returning user_id into v_allowed;
  if v_allowed is null then raise exception 'Слишком часто. Подожди перед следующим действием.' using errcode='P0001'; end if;
end
$rate$;
revoke all on function public.bc_steel_rate_limit(text,integer,integer) from public,anon,authenticated;

create table if not exists public.bc_steel_accounts (
  user_id uuid primary key references auth.users(id) on delete cascade,
  credits bigint not null default 0 check (credits >= 0),
  unlocked_classes jsonb not null default '{"medium":true,"scout":false,"heavy":false}'::jsonb
    check (jsonb_typeof(unlocked_classes)='object'),
  unlocked_paints jsonb not null default '{"olive":true,"desert":false,"arctic":false,"digital":false,"overlord":false,"wraith":false,"abyss":false,"toxin":false}'::jsonb
    check (jsonb_typeof(unlocked_paints)='object'),
  selected_class text not null default 'medium' check (selected_class in ('medium','scout','heavy')),
  selected_paint text not null default 'olive' check (selected_paint in ('olive','desert','arctic','digital','overlord','wraith','abyss','toxin')),
  best_kills integer not null default 0 check (best_kills >= 0),
  daily_date date not null default current_date,
  daily_credits bigint not null default 0 check (daily_credits >= 0),
  daily_xp bigint not null default 0 check (daily_xp >= 0),
  updated_at timestamptz not null default now()
);
alter table public.bc_steel_accounts enable row level security;
revoke all on public.bc_steel_accounts from public,anon,authenticated;

create table if not exists public.bc_steel_runs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  mode text not null check (mode in ('survival','capture','defense')),
  map text not null check (map in ('depot','canyon','arctic')),
  tank_class text not null check (tank_class in ('medium','scout','heavy')),
  status text not null default 'active' check (status in ('active','finished','abandoned')),
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  elapsed_seconds integer not null default 0 check (elapsed_seconds >= 0),
  claimed_kills integer not null default 0 check (claimed_kills >= 0),
  validated_kills integer not null default 0 check (validated_kills >= 0),
  claimed_wave integer not null default 1 check (claimed_wave >= 1),
  validated_wave integer not null default 1 check (validated_wave >= 1),
  claimed_bosses integer not null default 0 check (claimed_bosses >= 0),
  validated_bosses integer not null default 0 check (validated_bosses >= 0),
  won boolean not null default false,
  xp_awarded bigint not null default 0 check (xp_awarded >= 0),
  credits_awarded bigint not null default 0 check (credits_awarded >= 0)
);
create unique index if not exists bc_steel_one_active_run_idx on public.bc_steel_runs(user_id) where status='active';
create index if not exists bc_steel_runs_user_created_idx on public.bc_steel_runs(user_id,started_at desc);
alter table public.bc_steel_runs enable row level security;
revoke all on public.bc_steel_runs from public,anon,authenticated;

create table if not exists public.bc_steel_rewards (
  run_id uuid primary key references public.bc_steel_runs(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  credits bigint not null default 0 check (credits >= 0),
  xp bigint not null default 0 check (xp >= 0),
  kills integer not null default 0 check (kills >= 0),
  wave integer not null default 1 check (wave >= 1),
  bosses integer not null default 0 check (bosses >= 0),
  won boolean not null default false,
  created_at timestamptz not null default now()
);
alter table public.bc_steel_rewards enable row level security;
revoke all on public.bc_steel_rewards from public,anon,authenticated;

create table if not exists public.bc_steel_requests (
  user_id uuid not null references auth.users(id) on delete cascade,
  request_id uuid not null,
  action text not null,
  response jsonb,
  created_at timestamptz not null default now(),
  primary key(user_id,request_id)
);
alter table public.bc_steel_requests enable row level security;
revoke all on public.bc_steel_requests from public,anon,authenticated;
create index if not exists bc_steel_requests_user_created_idx on public.bc_steel_requests(user_id,created_at);

create or replace function public.bc_steel_action(p_action text,p_payload jsonb default '{}'::jsonb,p_request_id uuid default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $steel$
declare
  v_user uuid:=auth.uid();
  v_account public.bc_steel_accounts%rowtype;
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
  v_xp_raw bigint;
  v_credits_raw bigint;
  v_xp_award bigint;
  v_credits_award bigint;
  v_daily_xp bigint;
  v_daily_credits bigint;
  v_profile_xp bigint;
begin
  if v_user is null then raise exception 'Нужно войти в аккаунт.'; end if;
  perform 1 from public.profiles p where p.id=v_user for update;
  if not found then raise exception 'Профиль командира не найден.'; end if;
  if public.bc_user_is_restricted('account_lock') then raise exception 'Аккаунт ограничен.' using errcode='42501'; end if;
  delete from public.bc_steel_requests where user_id=v_user and created_at<clock_timestamp()-interval '7 days';

  insert into public.bc_steel_accounts(user_id) values(v_user)
  on conflict(user_id) do nothing;
  select * into v_account from public.bc_steel_accounts where user_id=v_user for update;

  if p_action='load' then
    perform public.bc_steel_rate_limit('steel_load',30,10);
    v_state:=jsonb_build_object(
      'credits',v_account.credits,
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
      'credits',v_account.credits,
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
      v_state:=jsonb_build_object('credits',v_account.credits,'unlocked',v_account.unlocked_classes,'selected',v_account.selected_class,'paint',v_account.selected_paint,'unlockedPaints',v_account.unlocked_paints,'bestKills',v_account.best_kills);
      v_response:=jsonb_build_object('state',v_state,'xp_awarded',0,'credits_awarded',0,'validated_kills',0,'validated_wave',1,'validated_bosses',0,'elapsed_seconds',v_elapsed,'won',false,'abandoned',true);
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
      v_state:=jsonb_build_object('credits',v_account.credits,'unlocked',v_account.unlocked_classes,'selected',v_account.selected_class,'paint',v_account.selected_paint,'unlockedPaints',v_account.unlocked_paints,'bestKills',v_account.best_kills);
      v_response:=jsonb_build_object('state',v_state,'xp_awarded',0,'credits_awarded',0,'validated_kills',0,'validated_wave',1,'validated_bosses',0,'elapsed_seconds',v_elapsed,'won',false,'abandoned',true);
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
      v_xp_raw:=0;
      v_credits_raw:=0;
    else
      -- Rewards depend only on server-measured elapsed time, never on client-reported kills.
      v_xp_raw:=least(1000::bigint,greatest(50::bigint,(v_elapsed/60)::bigint*100));
      v_credits_raw:=least(500::bigint,greatest(25::bigint,(v_elapsed/60)::bigint*50));
    end if;

    v_daily_xp:=case when v_account.daily_date=current_date then v_account.daily_xp else 0 end;
    v_daily_credits:=case when v_account.daily_date=current_date then v_account.daily_credits else 0 end;
    select xp::bigint into v_profile_xp from public.profiles where id=v_user for update;
    if not found then raise exception 'Профиль командира не найден.'; end if;
    v_xp_award:=least(v_xp_raw,greatest(0,5000-v_daily_xp),greatest(0,2147483647-v_profile_xp));
    v_credits_award:=least(v_credits_raw,greatest(0,1500-v_daily_credits));

    update public.profiles set xp=(v_profile_xp+v_xp_award) where id=v_user;
    update public.bc_steel_accounts
    set credits=credits+v_credits_award,
        daily_date=current_date,
        daily_xp=v_daily_xp+v_xp_award,
        daily_credits=v_daily_credits+v_credits_award,
        best_kills=greatest(best_kills,v_valid_kills),
        updated_at=now()
    where user_id=v_user returning * into v_account;

    update public.bc_steel_runs
    set status='finished',finished_at=now(),elapsed_seconds=v_elapsed,
        claimed_kills=v_claimed_kills,validated_kills=v_valid_kills,
        claimed_wave=v_claimed_wave,validated_wave=v_valid_wave,
        claimed_bosses=v_claimed_bosses,validated_bosses=v_valid_bosses,
        won=v_valid_won,xp_awarded=v_xp_award,credits_awarded=v_credits_award
    where id=v_run_id;
    insert into public.bc_steel_rewards(run_id,user_id,credits,xp,kills,wave,bosses,won)
    values(v_run_id,v_user,v_credits_award,v_xp_award,v_valid_kills,v_valid_wave,v_valid_bosses,v_valid_won);

    v_state:=jsonb_build_object(
      'credits',v_account.credits,
      'unlocked',v_account.unlocked_classes,
      'selected',v_account.selected_class,
      'paint',v_account.selected_paint,
      'unlockedPaints',v_account.unlocked_paints,
      'bestKills',v_account.best_kills
    );
    v_response:=jsonb_build_object(
      'state',v_state,'xp_awarded',v_xp_award,'credits_awarded',v_credits_award,
      'validated_kills',v_valid_kills,'validated_wave',v_valid_wave,
      'validated_bosses',v_valid_bosses,'elapsed_seconds',v_elapsed,'won',v_valid_won
    );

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
        if v_account.credits<v_cost then raise exception 'Недостаточно кредитов в ангаре.'; end if;
        perform public.bc_steel_rate_limit('steel_garage',20,3600);
        update public.bc_steel_accounts
        set credits=credits-v_cost,
            unlocked_classes=jsonb_set(unlocked_classes,array[v_class],'true'::jsonb,true),
            selected_class=v_class,updated_at=now()
        where user_id=v_user returning * into v_account;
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
      'credits',v_account.credits,'unlocked',v_account.unlocked_classes,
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
        if v_account.credits<v_cost then raise exception 'Недостаточно кредитов в ангаре.'; end if;
        perform public.bc_steel_rate_limit('steel_garage',20,3600);
        update public.bc_steel_accounts
        set credits=credits-v_cost,
            unlocked_paints=jsonb_set(unlocked_paints,array[v_paint],'true'::jsonb,true),
            selected_paint=v_paint,updated_at=now()
        where user_id=v_user returning * into v_account;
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
      'credits',v_account.credits,'unlocked',v_account.unlocked_classes,
      'selected',v_account.selected_class,'paint',v_account.selected_paint,
      'unlockedPaints',v_account.unlocked_paints,'bestKills',v_account.best_kills
    );
    v_response:=jsonb_build_object('state',v_state);
  end if;

  update public.bc_steel_requests set response=v_response
  where user_id=v_user and request_id=p_request_id;
  return v_response;
end;
$steel$;
revoke all on function public.bc_steel_action(text,jsonb,uuid) from public,anon,authenticated;
grant execute on function public.bc_steel_action(text,jsonb,uuid) to authenticated;
