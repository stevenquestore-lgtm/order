-- One-time imports for legacy casino/garage saves plus a separate server-confirmed arcade ledger.
-- Client-provided legacy values are accepted only once, bounded, and only while the server account is pristine.

alter table public.bc_casino_accounts
  add column if not exists legacy_imported_at timestamptz;

create or replace function public.bc_casino_import_legacy(p_state jsonb)
returns jsonb language plpgsql security definer set search_path = ''
as $casino_legacy$
declare
  v_user uuid:=auth.uid();
  v_account public.bc_casino_accounts%rowtype;
  v_balance bigint;
  v_total_spins bigint;
  v_total_wheels bigint;
  v_total_cases bigint;
  v_total_blackjack bigint;
  v_blackjack_wins bigint;
  v_jackpots bigint;
  v_earned bigint;
  v_best_win bigint;
  v_wheel_spins integer;
  v_cases_opened integer;
  v_collection text[];
  v_collection_equipped text[];
  v_market_owned text[];
  v_market_equipped text[];
  v_achievements jsonb;
  v_last_achievement text;
begin
  if v_user is null then raise exception 'Нужно войти в аккаунт.' using errcode='42501'; end if;
  perform 1 from public.profiles p where p.id=v_user for update;
  if not found then raise exception 'Профиль командира не найден.'; end if;
  if public.bc_user_is_restricted('account_lock') then raise exception 'Аккаунт ограничен.' using errcode='42501'; end if;
  if p_state is null or jsonb_typeof(p_state)<>'object' or pg_column_size(p_state)>32768 then
    raise exception 'Некорректное или слишком большое старое сохранение казино.';
  end if;

  insert into public.bc_casino_accounts(user_id) values(v_user) on conflict(user_id) do nothing;
  select * into v_account from public.bc_casino_accounts where user_id=v_user for update;
  if v_account.legacy_imported_at is not null then return jsonb_build_object('imported',false,'reason','already_imported'); end if;
  if v_account.last_action_at is not null or v_account.balance<>100
     or v_account.total_spins<>0 or v_account.total_wheels<>0 or v_account.total_cases<>0
     or v_account.total_blackjack<>0 or v_account.blackjack_wins<>0 or v_account.jackpots<>0
     or v_account.earned<>0 or v_account.best_win<>0
     or cardinality(v_account.collection)>0 or cardinality(v_account.collection_equipped)>0
     or cardinality(v_account.market_owned)>0 or cardinality(v_account.market_equipped)>0
     or v_account.achievements<>'{}'::jsonb then
    return jsonb_build_object('imported',false,'reason','server_progress_exists');
  end if;

  v_balance:=least(10000::bigint,greatest(0,case when coalesce(p_state->>'balance','') ~ '^[0-9]{1,18}$' then (p_state->>'balance')::bigint else 100 end));
  v_total_spins:=least(1000000::bigint,greatest(0,case when coalesce(p_state->>'totalSpins',p_state->>'spins','') ~ '^[0-9]{1,18}$' then coalesce(p_state->>'totalSpins',p_state->>'spins')::bigint else 0 end));
  v_total_wheels:=least(1000000::bigint,greatest(0,case when coalesce(p_state->>'totalWheels','') ~ '^[0-9]{1,18}$' then (p_state->>'totalWheels')::bigint else 0 end));
  v_total_cases:=least(1000000::bigint,greatest(0,case when coalesce(p_state->>'totalCases','') ~ '^[0-9]{1,18}$' then (p_state->>'totalCases')::bigint else 0 end));
  v_total_blackjack:=least(1000000::bigint,greatest(0,case when coalesce(p_state->>'totalBlackjack','') ~ '^[0-9]{1,18}$' then (p_state->>'totalBlackjack')::bigint else 0 end));
  v_blackjack_wins:=least(v_total_blackjack,least(1000000::bigint,greatest(0,case when coalesce(p_state->>'blackjackWins','') ~ '^[0-9]{1,18}$' then (p_state->>'blackjackWins')::bigint else 0 end)));
  v_jackpots:=least(v_total_spins,least(1000000::bigint,greatest(0,case when coalesce(p_state->>'jackpots','') ~ '^[0-9]{1,18}$' then (p_state->>'jackpots')::bigint else 0 end)));
  v_earned:=least(1000000000::bigint,greatest(0,case when coalesce(p_state->>'earned','') ~ '^[0-9]{1,18}$' then (p_state->>'earned')::bigint else 0 end));
  v_best_win:=least(10000::bigint,greatest(0,case when coalesce(p_state->>'bestWin','') ~ '^[0-9]{1,18}$' then (p_state->>'bestWin')::bigint else 0 end));
  v_wheel_spins:=case when p_state->>'date'=to_char(current_date,'YYYY-MM-DD') then
    least(5,greatest(0,case when coalesce(p_state->>'wheelSpins','') ~ '^[0-9]{1,4}$' then (p_state->>'wheelSpins')::integer else case when p_state->>'wheelUsed'='true' then 1 else 0 end end))
    else 0 end;
  v_cases_opened:=case when p_state->>'date'=to_char(current_date,'YYYY-MM-DD') then
    least(3,greatest(0,case when coalesce(p_state->>'cases','') ~ '^[0-9]{1,4}$' then (p_state->>'cases')::integer else 0 end))
    else 0 end;

  v_collection:=case when jsonb_typeof(p_state->'collection')='array' then
    array(select distinct x from jsonb_array_elements_text(p_state->'collection') as e(x)
      where x in ('carbon','signal','frost','ember','royal','nova','phantom','bloodstar') order by x limit 8)
    else '{}'::text[] end;
  v_collection_equipped:=case when jsonb_typeof(p_state->'collectionEquipped')='array' then
    array(select distinct x from jsonb_array_elements_text(p_state->'collectionEquipped') as e(x)
      where x=any(v_collection) order by x limit 8)
    else '{}'::text[] end;
  v_market_owned:=case when jsonb_typeof(p_state->'marketOwned')='array' then
    array(select distinct x from jsonb_array_elements_text(p_state->'marketOwned') as e(x)
      where x in ('crimson_frame','inferno_aura','skull_companion','blood_tycoon') order by x limit 4)
    else '{}'::text[] end;
  v_market_equipped:=case when jsonb_typeof(p_state->'marketEquipped')='array' then
    array(select distinct x from jsonb_array_elements_text(p_state->'marketEquipped') as e(x)
      where x=any(v_market_owned) order by x limit 4)
    else '{}'::text[] end;

  select coalesce(jsonb_object_agg(k,true),'{}'::jsonb) into v_achievements
  from unnest(array['spin1','spin5','wheel1','case1','case3','jackpot','bj1','bj5','bjwin','rare','collector']::text[]) as keys(k)
  where p_state->'achievements'->>k='true';
  v_last_achievement:=left(coalesce(p_state->>'lastAchievement',''),120);

  update public.bc_casino_accounts set
    balance=v_balance,daily_date=current_date,wheel_spins=v_wheel_spins,cases_opened=v_cases_opened,
    total_spins=v_total_spins,total_wheels=v_total_wheels,total_cases=v_total_cases,
    total_blackjack=v_total_blackjack,blackjack_wins=v_blackjack_wins,jackpots=v_jackpots,
    earned=v_earned,best_win=v_best_win,collection=v_collection,collection_equipped=v_collection_equipped,
    market_owned=v_market_owned,market_equipped=v_market_equipped,achievements=v_achievements,
    last_achievement=v_last_achievement,
    blackjack='{"active":false,"done":true,"bet":0,"deck":[],"player":[],"dealer":[],"result":""}'::jsonb,
    legacy_imported_at=clock_timestamp(),updated_at=clock_timestamp()
  where user_id=v_user;
  return jsonb_build_object('imported',true,'reason','imported');
end;
$casino_legacy$;

revoke all on function public.bc_casino_import_legacy(jsonb) from public,anon,authenticated;
grant execute on function public.bc_casino_import_legacy(jsonb) to authenticated;

alter table public.bc_steel_accounts add column if not exists legacy_imported_at timestamptz;

create or replace function public.bc_steel_import_legacy(p_state jsonb)
returns jsonb language plpgsql security definer set search_path = ''
as $steel_legacy$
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
  if v_account.credits<>0 or v_account.unlocked_classes<>'{"medium":true,"scout":false,"heavy":false}'::jsonb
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

  update public.bc_steel_accounts set credits=v_credits,unlocked_classes=v_unlocked_classes,unlocked_paints=v_unlocked_paints,
    selected_class=v_selected_class,selected_paint=v_selected_paint,best_kills=v_best_kills,
    legacy_imported_at=clock_timestamp(),updated_at=clock_timestamp()
  where user_id=v_user;
  return jsonb_build_object('imported',true,'reason','imported');
end;
$steel_legacy$;

revoke all on function public.bc_steel_import_legacy(jsonb) from public,anon,authenticated;
grant execute on function public.bc_steel_import_legacy(jsonb) to authenticated;

create table if not exists public.bc_arcade_accounts (
  user_id uuid primary key references auth.users(id) on delete cascade,
  verified_sessions bigint not null default 0 check (verified_sessions>=0),
  verified_xp bigint not null default 0 check (verified_xp>=0),
  daily_date date not null default current_date,
  daily_sessions integer not null default 0 check (daily_sessions between 0 and 10),
  daily_xp integer not null default 0 check (daily_xp between 0 and 100),
  updated_at timestamptz not null default clock_timestamp()
);
alter table public.bc_arcade_accounts enable row level security;
revoke all on public.bc_arcade_accounts from public,anon,authenticated;

create table if not exists public.bc_arcade_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  game text not null check (game in ('range','quiz')),
  status text not null default 'active' check (status in ('active','completed','rejected','expired','abandoned')),
  started_at timestamptz not null default clock_timestamp(),
  finished_at timestamptz,
  elapsed_seconds integer not null default 0 check (elapsed_seconds>=0),
  reward_xp integer not null default 0 check (reward_xp between 0 and 15)
);
create index if not exists bc_arcade_sessions_user_started_idx on public.bc_arcade_sessions(user_id,started_at desc);
create unique index if not exists bc_arcade_one_active_session_idx on public.bc_arcade_sessions(user_id) where status='active';
alter table public.bc_arcade_sessions enable row level security;
revoke all on public.bc_arcade_sessions from public,anon,authenticated;

create table if not exists public.bc_arcade_requests (
  user_id uuid not null references auth.users(id) on delete cascade,
  request_id uuid not null,
  action text not null,
  response jsonb,
  created_at timestamptz not null default clock_timestamp(),
  primary key(user_id,request_id)
);
alter table public.bc_arcade_requests enable row level security;
revoke all on public.bc_arcade_requests from public,anon,authenticated;

create or replace function public.bc_arcade_action(p_action text,p_payload jsonb default '{}'::jsonb,p_request_id uuid default null)
returns jsonb language plpgsql security definer set search_path = ''
as $arcade$
declare
  v_user uuid:=auth.uid();
  v_account public.bc_arcade_accounts%rowtype;
  v_session public.bc_arcade_sessions%rowtype;
  v_request_action text;
  v_cached jsonb;
  v_response jsonb;
  v_state jsonb;
  v_session_id uuid;
  v_game text;
  v_elapsed integer;
  v_min_elapsed integer;
  v_reward integer;
  v_created_today integer;
begin
  if v_user is null then raise exception 'Нужно войти в аккаунт.' using errcode='42501'; end if;
  perform 1 from public.profiles p where p.id=v_user for update;
  if not found then raise exception 'Профиль командира не найден.'; end if;
  if public.bc_user_is_restricted('account_lock') then raise exception 'Аккаунт ограничен.' using errcode='42501'; end if;
  if p_payload is null or jsonb_typeof(p_payload)<>'object' then raise exception 'Некорректные данные аркады.'; end if;
  if p_action is null or p_action not in ('load','start','finish','abandon') then raise exception 'Неизвестное действие аркады.'; end if;

  insert into public.bc_arcade_accounts(user_id) values(v_user) on conflict(user_id) do nothing;
  select * into v_account from public.bc_arcade_accounts where user_id=v_user for update;
  if v_account.daily_date<>current_date then
    update public.bc_arcade_accounts set daily_date=current_date,daily_sessions=0,daily_xp=0,updated_at=clock_timestamp()
    where user_id=v_user returning * into v_account;
  end if;

  if p_action='load' then
    v_state:=jsonb_build_object('verifiedSessions',v_account.verified_sessions,'verifiedXp',v_account.verified_xp,
      'dailySessions',v_account.daily_sessions,'dailyXp',v_account.daily_xp);
    return jsonb_build_object('state',v_state);
  end if;

  if p_request_id is null then raise exception 'Не передан идентификатор запроса аркады.'; end if;
  insert into public.bc_arcade_requests(user_id,request_id,action) values(v_user,p_request_id,p_action)
  on conflict(user_id,request_id) do nothing;
  select action,response into v_request_action,v_cached from public.bc_arcade_requests
  where user_id=v_user and request_id=p_request_id for update;
  if v_request_action<>p_action then raise exception 'Идентификатор уже использован для другого действия аркады.'; end if;
  if v_cached is not null then return v_cached; end if;

  if p_action='start' then
    v_game:=p_payload->>'game';
    if v_game is null or v_game not in ('range','quiz') then raise exception 'Неизвестный режим аркады.'; end if;
    if v_account.daily_sessions>=10 then raise exception 'Дневной лимит подтверждённых аркадных сессий исчерпан.'; end if;
    update public.bc_arcade_sessions set status='expired',finished_at=clock_timestamp()
    where user_id=v_user and status='active' and started_at<clock_timestamp()-interval '30 minutes';
    if exists(select 1 from public.bc_arcade_sessions s where s.user_id=v_user and s.status='active') then
      raise exception 'Сначала заверши или закрой предыдущую аркадную сессию.';
    end if;
    select count(*) into v_created_today from public.bc_arcade_sessions s where s.user_id=v_user and s.started_at>=current_date;
    if v_created_today>=20 then raise exception 'Слишком много запусков аркады за сегодня.'; end if;
    insert into public.bc_arcade_sessions(user_id,game) values(v_user,v_game) returning * into v_session;
    v_state:=jsonb_build_object('verifiedSessions',v_account.verified_sessions,'verifiedXp',v_account.verified_xp,
      'dailySessions',v_account.daily_sessions,'dailyXp',v_account.daily_xp);
    v_response:=jsonb_build_object('session_id',v_session.id,'state',v_state);
  elsif p_action='finish' or p_action='abandon' then
    begin v_session_id:=nullif(p_payload->>'session_id','')::uuid;
    exception when others then raise exception 'Некорректный идентификатор аркадной сессии.'; end;
    if v_session_id is null then raise exception 'Не передан идентификатор аркадной сессии.'; end if;
    select * into v_session from public.bc_arcade_sessions s where s.id=v_session_id and s.user_id=v_user for update;
    if not found then raise exception 'Аркадная сессия не найдена.'; end if;

    if p_action='abandon' then
      if v_session.status='active' then
        update public.bc_arcade_sessions set status='abandoned',finished_at=clock_timestamp() where id=v_session.id;
      end if;
      v_response:=jsonb_build_object('confirmed',false,'reason','abandoned','state',jsonb_build_object(
        'verifiedSessions',v_account.verified_sessions,'verifiedXp',v_account.verified_xp,
        'dailySessions',v_account.daily_sessions,'dailyXp',v_account.daily_xp));
    elsif v_session.status<>'active' then
      v_response:=jsonb_build_object('confirmed',v_session.status='completed','reason',v_session.status,
        'reward_xp',v_session.reward_xp,'state',jsonb_build_object(
        'verifiedSessions',v_account.verified_sessions,'verifiedXp',v_account.verified_xp,
        'dailySessions',v_account.daily_sessions,'dailyXp',v_account.daily_xp));
    else
      v_elapsed:=greatest(0,floor(extract(epoch from (clock_timestamp()-v_session.started_at)))::integer);
      v_min_elapsed:=case v_session.game when 'range' then 10 else 8 end;
      if v_elapsed<v_min_elapsed then
        update public.bc_arcade_sessions set status='rejected',finished_at=clock_timestamp(),elapsed_seconds=v_elapsed,reward_xp=0 where id=v_session.id;
        v_response:=jsonb_build_object('confirmed',false,'reason','too_short','elapsed_seconds',v_elapsed,'reward_xp',0);
      elsif v_elapsed>1800 then
        update public.bc_arcade_sessions set status='expired',finished_at=clock_timestamp(),elapsed_seconds=v_elapsed,reward_xp=0 where id=v_session.id;
        v_response:=jsonb_build_object('confirmed',false,'reason','expired','elapsed_seconds',v_elapsed,'reward_xp',0);
      else
        v_reward:=case v_session.game when 'range' then 10 else 15 end;
        v_reward:=least(v_reward,greatest(0,100-v_account.daily_xp));
        update public.bc_arcade_accounts set verified_sessions=verified_sessions+1,verified_xp=verified_xp+v_reward,
          daily_sessions=daily_sessions+1,daily_xp=daily_xp+v_reward,updated_at=clock_timestamp()
        where user_id=v_user returning * into v_account;
        update public.bc_arcade_sessions set status='completed',finished_at=clock_timestamp(),elapsed_seconds=v_elapsed,reward_xp=v_reward
        where id=v_session.id;
        v_response:=jsonb_build_object('confirmed',true,'reason','completed','elapsed_seconds',v_elapsed,'reward_xp',v_reward);
      end if;
      v_response:=jsonb_set(v_response,'{state}',jsonb_build_object('verifiedSessions',v_account.verified_sessions,
        'verifiedXp',v_account.verified_xp,'dailySessions',v_account.daily_sessions,'dailyXp',v_account.daily_xp),true);
    end if;
  end if;

  update public.bc_arcade_requests set response=v_response where user_id=v_user and request_id=p_request_id;
  return v_response;
end;
$arcade$;

revoke all on function public.bc_arcade_action(text,jsonb,uuid) from public,anon,authenticated;
grant execute on function public.bc_arcade_action(text,jsonb,uuid) to authenticated;
