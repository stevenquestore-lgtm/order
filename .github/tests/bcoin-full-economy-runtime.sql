\set ON_ERROR_STOP on

-- Recreate the canonical application schema in an isolated PostgreSQL 17 test DB.
create role anon nologin;
create role authenticated nologin;
create role service_role nologin;
create schema auth;
create schema extensions;
create extension if not exists pgcrypto with schema extensions;
create table auth.users(
  id uuid primary key,
  email text,
  raw_user_meta_data jsonb not null default '{}'::jsonb
);
create or replace function auth.uid()
returns uuid language sql stable
as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;

\i bloodchaos-ban/supabase/schema.sql

-- Production's already-applied compatibility migration widened this RPC to bigint.
-- Match that live signature before replaying the retirement migration.
drop function public.bc_add_xp(integer);
create function public.bc_add_xp(p_amount integer)
returns bigint language plpgsql security definer set search_path to ''
as $fn$ begin return 0; end $fn$;

-- The BCoin wallet/ledger are provisioned by the prior production migration history,
-- so define their canonical columns here before replaying this PR's migrations.
-- Duel tables are provisioned by a separate historical migration in production.
create table public.duel_rooms(
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  host_id uuid not null references auth.users(id) on delete cascade,
  guest_id uuid references auth.users(id) on delete set null,
  status text not null default 'waiting',
  winner_id uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  matchmaking boolean not null default false
);
create table public.duel_rewards(
  room_id uuid not null references public.duel_rooms(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  xp_awarded integer not null default 0,
  created_at timestamptz not null default clock_timestamp(),
  primary key(room_id,user_id)
);
create table public.bc_coin_accounts(
  user_id uuid primary key references auth.users(id) on delete cascade,
  balance bigint not null default 0 check(balance>=0),
  lifetime_earned bigint not null default 0 check(lifetime_earned>=0),
  lifetime_spent bigint not null default 0 check(lifetime_spent>=0),
  daily_date date not null default current_date,
  daily_earned integer not null default 0 check(daily_earned>=0),
  daily_claimed boolean not null default false,
  daily_mission_claimed boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table public.bc_coin_ledger(
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  amount bigint not null,
  balance_after bigint not null,
  kind text not null,
  source text not null,
  source_key text not null,
  description text not null default '',
  created_at timestamptz not null default now(),
  unique(user_id,source_key)
);
create table public.bc_coin_inventory(
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  item_id text not null,
  price_paid integer not null default 0,
  purchased_at timestamptz not null default now(),
  unique(user_id,item_id)
);
create table public.bc_coin_catalog(
  id text primary key,
  title text not null,
  description text not null default '',
  price integer not null default 0,
  category text not null default 'collectible',
  rarity text not null default 'common',
  reward_type text not null default 'collectible',
  active boolean not null default false,
  max_per_user integer not null default 1,
  sort_order integer not null default 100,
  created_at timestamptz not null default now()
);
create table public.bc_coin_game_events(
  user_id uuid not null references auth.users(id) on delete cascade,
  source text not null,
  source_key text not null,
  reward_requested integer not null,
  reward_awarded integer not null default 0,
  created_at timestamptz not null default clock_timestamp(),
  primary key(user_id,source_key)
);
create table public.bc_coin_season_accounts(
  user_id uuid primary key references auth.users(id) on delete cascade,
  season_key text not null default 'winter_2027',
  xp integer not null default 0,
  daily_xp integer not null default 0,
  daily_date date not null default current_date,
  unlocked_levels integer[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table public.bc_commander_weekly_exam_state(
  user_id uuid primary key references auth.users(id) on delete cascade,
  week_start date not null,
  attempt smallint not null default 1,
  question_index smallint not null default 0,
  answers jsonb not null default '[]'::jsonb,
  completed boolean not null default false,
  best_score smallint not null default 0,
  passed boolean not null default false,
  updated_at timestamptz not null default clock_timestamp()
);
alter table public.bc_pet_accounts add column if not exists legacy_imported_at timestamptz;

-- These three reward triggers predate this PR in production; schema.sql is an older
-- baseline and does not include them. Recreate their existing names/contracts here.
create or replace function public.bc_coin_award_arcade()
returns trigger language plpgsql security definer set search_path to ''
as $function$
declare
  v_reward integer;
  v_daily_sessions integer := 0;
  v_account public.bc_coin_accounts%rowtype;
  v_balance bigint;
begin
  if old.status is distinct from new.status and new.status='completed' then
    v_reward:=case new.game when 'range' then 5 when 'quiz' then 7 else 0 end;
    if v_reward>0 then
      perform public.bc_coin_award_verified_game(new.user_id,'mini_game',
        'arcade-session:'||new.id::text,v_reward,
        case new.game when 'range' then 'Завершение боевого тира' else 'Завершение тактической викторины' end);
    end if;
    select coalesce(a.daily_sessions,0) into v_daily_sessions
    from public.bc_arcade_accounts a where a.user_id=new.user_id and a.daily_date=current_date;
    insert into public.bc_coin_accounts(user_id) values(new.user_id) on conflict(user_id) do nothing;
    select * into v_account from public.bc_coin_accounts where user_id=new.user_id for update;
    if v_account.daily_date<>current_date then
      update public.bc_coin_accounts set daily_date=current_date,daily_earned=0,
        daily_claimed=false,daily_mission_claimed=false,updated_at=clock_timestamp()
      where user_id=new.user_id returning * into v_account;
    end if;
    if coalesce(v_daily_sessions,0)>=3 and not v_account.daily_mission_claimed then
      update public.bc_coin_accounts set balance=balance+15,lifetime_earned=lifetime_earned+15,
        daily_mission_claimed=true,updated_at=clock_timestamp()
      where user_id=new.user_id returning balance into v_balance;
      insert into public.bc_coin_ledger(user_id,amount,balance_after,kind,source,source_key,description)
      values(new.user_id,15,v_balance,'earn','daily_mission','mission:three-games:'||current_date::text,
        'Ежедневное задание: 3 мини-игры') on conflict(user_id,source_key) do nothing;
    end if;
  end if;
  return new;
end;
$function$;
create trigger bc_coin_arcade_reward
after update of status on public.bc_arcade_sessions
for each row when(old.status is distinct from new.status and new.status='completed')
execute function public.bc_coin_award_arcade();

create or replace function public.bc_coin_award_steel_arena()
returns trigger language plpgsql security definer set search_path to ''
as $function$
declare
  v_run public.bc_steel_runs%rowtype;
  v_min_seconds integer;
begin
  select * into v_run from public.bc_steel_runs
  where id=new.run_id and user_id=new.user_id;
  if not found or v_run.status<>'finished' then return new; end if;
  v_min_seconds:=case v_run.mode when 'capture' then 45 when 'defense' then 90 else 60 end;
  if v_run.elapsed_seconds>=v_min_seconds then
    perform public.bc_coin_award_verified_game(new.user_id,'steel_arena',
      'steel-run:'||new.run_id::text,5,'Завершение операции: Стальная арена');
  end if;
  return new;
end;
$function$;
create trigger bc_coin_steel_arena_reward
after insert on public.bc_steel_rewards
for each row execute function public.bc_coin_award_steel_arena();

-- The existing duel trigger is preserved by the PR migration; it will receive
-- the replaced trigger function once migration 20261220123000 is replayed.
create or replace function public.bc_coin_award_tank_duel()
returns trigger language plpgsql security definer set search_path to ''
as $function$ begin return new; end; $function$;
create trigger bc_coin_duel_reward
after insert on public.duel_rewards
for each row execute function public.bc_coin_award_tank_duel();

-- Seed one realistic server-owned account and one clean account for legacy-import tests.
insert into auth.users(id,email,raw_user_meta_data) values
 ('00000000-0000-0000-0000-000000000001','commander1@example.test','{"username":"Commander1"}'::jsonb),
 ('00000000-0000-0000-0000-000000000003','commander3@example.test','{"username":"Commander3"}'::jsonb);
update public.profiles set xp=1300 where id='00000000-0000-0000-0000-000000000001';

insert into public.bc_coin_accounts(user_id,balance,lifetime_earned,lifetime_spent)
values ('00000000-0000-0000-0000-000000000001',485,1195,710);
insert into public.bc_casino_accounts(user_id,balance)
values ('00000000-0000-0000-0000-000000000001',530);
insert into public.bc_steel_accounts(user_id,credits)
values ('00000000-0000-0000-0000-000000000001',50);
insert into public.bc_coin_inventory(user_id,item_id,price_paid) values
 ('00000000-0000-0000-0000-000000000001','legacy_item_one',0),
 ('00000000-0000-0000-0000-000000000001','legacy_item_two',0);
insert into public.bc_coin_season_accounts(user_id,xp,daily_xp,unlocked_levels)
values ('00000000-0000-0000-0000-000000000001',480,190,array[1,2,3]);
insert into public.bc_pet_accounts(user_id,level,xp,skin,accessory,legacy_imported_at)
values ('00000000-0000-0000-0000-000000000001',50,99,'royal','santa',clock_timestamp());

-- Replay every new economy/retirement migration in production order.
\i bloodchaos-ban/supabase/migrations/20261220120000_bc_commander_rating_replaces_xp.sql
\i bloodchaos-ban/supabase/migrations/20261220123000_bc_arcade_duel_rewards_bcoin_only.sql
revoke all on function public.bc_award_duel_rewards(uuid,uuid,uuid,uuid) from public,anon,authenticated;
grant execute on function public.bc_award_duel_rewards(uuid,uuid,uuid,uuid) to service_role;
\i bloodchaos-ban/supabase/migrations/20261220130000_bc_steel_arena_bcoin_only.sql
\i bloodchaos-ban/supabase/migrations/20261221100000_bc_steel_arena_reforged_vehicle_roster.sql
\i bloodchaos-ban/supabase/migrations/20261221041406_20261221100000_bc_steel_arena_permanent_upgrades_v1.sql
\i bloodchaos-ban/supabase/migrations/20261221120000_bc_steel_arena_modular_system.sql
\i bloodchaos-ban/supabase/migrations/20261221140000_bc_steel_arena_tactical_equipment.sql
\i bloodchaos-ban/supabase/migrations/20261221160000_bc_steel_arena_progression_contracts.sql
\i bloodchaos-ban/supabase/migrations/20261221180000_bc_steel_arena_collection_cosmetics.sql
\i bloodchaos-ban/supabase/migrations/20261220133000_bc_retire_blood_pass_xp.sql
\i bloodchaos-ban/supabase/migrations/20261220134000_bc_retire_xp_admin_and_reward_apis.sql
\i bloodchaos-ban/supabase/migrations/20261220135000_bc_retire_companion_xp.sql
\i bloodchaos-ban/supabase/migrations/20261220136000_bc_casino_unified_bcoin.sql
\i bloodchaos-ban/supabase/migrations/20261222233822_bc_casino_bcoin_case_rewards.sql
\i bloodchaos-ban/supabase/migrations/20261220137000_bc_hikari_snowball_bcoin_reward.sql
\i bloodchaos-ban/supabase/migrations/20261220138000_bc_mark_legacy_xp_archive.sql
\i bloodchaos-ban/supabase/migrations/20261220139000_bc_season_2_activity_progress.sql
\i bloodchaos-ban/supabase/migrations/20261220140000_bc_retire_legacy_season_xp_rpc_contracts.sql
\i bloodchaos-ban/supabase/migrations/20261220141000_bc_season_2_verified_activity_independent_of_coin_cap.sql
\i bloodchaos-ban/supabase/migrations/20261220142000_bc_retire_pet_progression_keep_hikari_appearance.sql

do $wallet_conversion$
declare v_balance bigint; v_earned bigint; v_spent bigint; v_casino bigint; v_steel bigint;
begin
  select balance,lifetime_earned,lifetime_spent into v_balance,v_earned,v_spent
  from public.bc_coin_accounts where user_id='00000000-0000-0000-0000-000000000001';
  select legacy_balance into v_casino from public.bc_casino_accounts where user_id='00000000-0000-0000-0000-000000000001';
  select legacy_credits into v_steel from public.bc_steel_accounts where user_id='00000000-0000-0000-0000-000000000001';
  if v_balance<>1065 or v_earned<>1775 or v_spent<>710 or v_casino<>530 or v_steel<>50 then
    raise exception 'Server-owned legacy wallet conversion is incorrect: wallet %, earned %, spent %, casino archive %, steel archive %',
      v_balance,v_earned,v_spent,v_casino,v_steel;
  end if;
  if (select count(*) from public.bc_coin_ledger
      where user_id='00000000-0000-0000-0000-000000000001'
      and source in ('casino_legacy_conversion','steel_legacy_conversion'))<>2 then
    raise exception 'Expected exactly two idempotent legacy conversion ledger entries';
  end if;
  if (select xp from public.profiles where id='00000000-0000-0000-0000-000000000001')<>1300
     or (select xp from public.bc_coin_season_accounts where user_id='00000000-0000-0000-0000-000000000001')<>480
     or (select daily_xp from public.bc_coin_season_accounts where user_id='00000000-0000-0000-0000-000000000001')<>190
     or (select level from public.bc_pet_accounts where user_id='00000000-0000-0000-0000-000000000001')<>50
     or (select xp from public.bc_pet_accounts where user_id='00000000-0000-0000-0000-000000000001')<>99
     or (select skin from public.bc_pet_accounts where user_id='00000000-0000-0000-0000-000000000001')<>'royal'
     or (select accessory from public.bc_pet_accounts where user_id='00000000-0000-0000-0000-000000000001')<>'santa'
     or (select count(*) from public.bc_coin_inventory where user_id='00000000-0000-0000-0000-000000000001')<>2 then
    raise exception 'Legacy XP archive, Hikari appearance or BCoin inventory was changed';
  end if;
end;
$wallet_conversion$;

-- Re-run the two conversion migrations to prove the source-key guards prevent double credit.
\i bloodchaos-ban/supabase/migrations/20261220130000_bc_steel_arena_bcoin_only.sql
\i bloodchaos-ban/supabase/migrations/20261220136000_bc_casino_unified_bcoin.sql
\i bloodchaos-ban/supabase/migrations/20261222233822_bc_casino_bcoin_case_rewards.sql
\i bloodchaos-ban/supabase/migrations/20261221100000_bc_steel_arena_reforged_vehicle_roster.sql
\i bloodchaos-ban/supabase/migrations/20261221120000_bc_steel_arena_modular_system.sql
\i bloodchaos-ban/supabase/migrations/20261222011104_blastar_bcoin_arcade_integration.sql
\i bloodchaos-ban/supabase/migrations/20261222120000_unified_bcoin_arcade_games.sql
\i bloodchaos-ban/supabase/migrations/20261222150000_steel_arena_seven_wave_rewards.sql
\i bloodchaos-ban/supabase/migrations/20261222153000_steel_arena_wave_clock_alignment.sql
\i bloodchaos-ban/supabase/migrations/20261222160000_steel_arena_wave_reward_cap_3000.sql
\i bloodchaos-ban/supabase/migrations/20261222161000_steel_arena_wave_reward_row_cap_3000.sql

-- Casino cases now pay server-random BCoin prizes and preserve archived cosmetics.
insert into auth.users(id,email,raw_user_meta_data)
values('00000000-0000-0000-0000-000000000009','casino-cases@example.test','{"username":"CasinoCasesTest"}'::jsonb);
insert into public.bc_coin_accounts(user_id,balance,lifetime_earned,lifetime_spent)
values('00000000-0000-0000-0000-000000000009',1000,1000,0);
insert into public.bc_casino_accounts(user_id) values('00000000-0000-0000-0000-000000000009');
select set_config('bc.test.casino_collection',
  (select to_jsonb(collection)::text from public.bc_casino_accounts where user_id='00000000-0000-0000-0000-000000000009'),false);
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000009',false);
set role authenticated;
do $casino_case_bcoin_runtime$
declare
  v_case jsonb; v_case2 jsonb; v_case3 jsonb; v_retry jsonb;
  v_reward integer; v_reward2 integer; v_reward3 integer;
  v_bonus integer; v_expected_balance bigint:=1000;
begin
  v_case:=public.bc_casino_action('case',jsonb_build_object('case_type','standard'),'90000000-0000-4000-8000-000000000001'::uuid);
  v_reward:=(v_case->'result'->>'bcoin_reward')::integer;
  if v_reward not in (0,10,25,50) then raise exception 'Standard BCoin case returned an invalid prize: %',v_case; end if;
  select coalesce(sum((e.value->>'reward')::integer),0) into v_bonus
    from jsonb_array_elements(coalesce(v_case->'new_achievements','[]'::jsonb)) as e(value);
  v_expected_balance:=v_expected_balance-25+v_reward+v_bonus;
  if (v_case->'state'->>'balance')::bigint<>v_expected_balance then
    raise exception 'Standard BCoin case balance mismatch: expected %, response %',v_expected_balance,v_case;
  end if;

  perform pg_sleep(0.12);
  v_case2:=public.bc_casino_action('case',jsonb_build_object('case_type','premium'),'90000000-0000-4000-8000-000000000002'::uuid);
  v_reward2:=(v_case2->'result'->>'bcoin_reward')::integer;
  if v_reward2 not in (0,25,50,125) then raise exception 'Premium BCoin case returned an invalid prize: %',v_case2; end if;
  select coalesce(sum((e.value->>'reward')::integer),0) into v_bonus
    from jsonb_array_elements(coalesce(v_case2->'new_achievements','[]'::jsonb)) as e(value);
  v_expected_balance:=v_expected_balance-50+v_reward2+v_bonus;
  if (v_case2->'state'->>'balance')::bigint<>v_expected_balance then
    raise exception 'Premium BCoin case balance mismatch: expected %, response %',v_expected_balance,v_case2;
  end if;

  perform pg_sleep(0.12);
  v_case3:=public.bc_casino_action('case',jsonb_build_object('case_type','legendary'),'90000000-0000-4000-8000-000000000003'::uuid);
  v_reward3:=(v_case3->'result'->>'bcoin_reward')::integer;
  if v_reward3 not in (0,50,125,250) then raise exception 'Legendary BCoin case returned an invalid prize: %',v_case3; end if;
  select coalesce(sum((e.value->>'reward')::integer),0) into v_bonus
    from jsonb_array_elements(coalesce(v_case3->'new_achievements','[]'::jsonb)) as e(value);
  v_expected_balance:=v_expected_balance-80+v_reward3+v_bonus;
  if (v_case3->'state'->>'balance')::bigint<>v_expected_balance
     or (v_case3->'state'->>'cases')::integer<>3 then
    raise exception 'Legendary BCoin case balance/daily counter mismatch: expected %, response %',v_expected_balance,v_case3;
  end if;
  v_retry:=public.bc_casino_action('case',jsonb_build_object('case_type','legendary'),'90000000-0000-4000-8000-000000000003'::uuid);
  if v_retry is distinct from v_case3 then raise exception 'Casino case retry was not idempotent'; end if;
end
$casino_case_bcoin_runtime$;
reset role;
do $casino_case_collection_preservation$
declare v_before jsonb:=current_setting('bc.test.casino_collection')::jsonb; v_after jsonb;
begin
  select to_jsonb(collection) into v_after from public.bc_casino_accounts
  where user_id='00000000-0000-0000-0000-000000000009';
  if v_after is distinct from v_before then
    raise exception 'BCoin cases modified archived cosmetic collection: before %, after %',v_before,v_after;
  end if;
end
$casino_case_collection_preservation$;

do $conversion_idempotency$
begin
  if (select balance from public.bc_coin_accounts where user_id='00000000-0000-0000-0000-000000000001')<>1065
     or (select count(*) from public.bc_coin_ledger
         where user_id='00000000-0000-0000-0000-000000000001'
         and source in ('casino_legacy_conversion','steel_legacy_conversion'))<>2 then
    raise exception 'Legacy server balances were converted more than once';
  end if;
end;
$conversion_idempotency$;


-- Dedicated test account keeps Steel Arena workshop rewards isolated from the legacy Duel fixture.
insert into auth.users(id,email,raw_user_meta_data) values
 ('00000000-0000-0000-0000-000000000004','steelarena@example.test','{"username":"SteelArenaTest"}'::jsonb);
insert into public.bc_coin_accounts(user_id,balance,lifetime_earned,lifetime_spent)
values('00000000-0000-0000-0000-000000000004',1000,1000,0);

-- Persistent Steel Arena workshop upgrades are server-owned, BCoin-only and idempotent.
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000004',false);
do $steel_upgrade_runtime$
declare
  v_before bigint;
  v_after bigint;
  v_spent bigint;
  v_response jsonb;
  v_retry jsonb;
  v_levels jsonb;
  v_ledger_count integer;
begin
  select balance into v_before from public.bc_coin_accounts
  where user_id='00000000-0000-0000-0000-000000000004';
  v_response:=public.bc_steel_upgrade_action('purchase','armor','11111111-1111-4111-8111-111111111111');
  if coalesce(v_response->>'purchased','false')<>'true'
     or v_response #>> '{state,levels,armor}'<>'1'
     or (v_response->>'cost')::bigint<>140 then
    raise exception 'Steel Arena armor purchase returned an invalid response: %',v_response;
  end if;
  v_retry:=public.bc_steel_upgrade_action('purchase','armor','11111111-1111-4111-8111-111111111111');
  if v_retry<>v_response then raise exception 'Steel Arena upgrade retry did not return the cached response'; end if;
  select balance,lifetime_spent into v_after,v_spent from public.bc_coin_accounts
  where user_id='00000000-0000-0000-0000-000000000004';
  select levels into v_levels from public.bc_steel_upgrades
  where user_id='00000000-0000-0000-0000-000000000004';
  select count(*) into v_ledger_count from public.bc_coin_ledger
  where user_id='00000000-0000-0000-0000-000000000004'
    and source='steel_workshop' and source_key='steel-upgrade:11111111-1111-4111-8111-111111111111';
  if v_after<>v_before-140 or v_spent<>140 or v_levels->>'armor'<>'1' or v_ledger_count<>1 then
    raise exception 'Steel Arena upgrade wallet/ledger/idempotency invariant failed: balance %, spent %, levels %, ledger %',
      v_after,v_spent,v_levels,v_ledger_count;
  end if;
  if (public.bc_steel_upgrade_action('load',null,null) #>> '{state,levels,armor}')<>'1' then
    raise exception 'Steel Arena upgrade load did not return persisted levels';
  end if;
end;
$steel_upgrade_runtime$;


-- Server-derived BCoin wave milestones: elapsed-time validation, unique wave receipts and daily cap.
do $steel_wave_reward_runtime$
declare
  v_run uuid;
  v_early_run uuid;
  v_before bigint;
  v_after bigint;
  v_response jsonb;
  v_retry jsonb;
  v_duplicate jsonb;
  v_ledger_count integer;
  v_daily bigint;
begin
  select balance into v_before from public.bc_coin_accounts
  where user_id='00000000-0000-0000-0000-000000000004';
  insert into public.bc_steel_runs(user_id,mode,map,tank_class,status,started_at)
  values('00000000-0000-0000-0000-000000000004','survival','depot','medium','active',clock_timestamp()) returning id into v_early_run;
  begin
    perform public.bc_steel_wave_reward_action(v_early_run,1,6,'55555555-5555-4555-8555-555555555555');
    raise exception 'An uncompleted first wave was rewarded';
  exception when others then
    if sqlerrm='An uncompleted first wave was rewarded' then raise; end if;
    if sqlerrm not like 'Эта волна ещё не подтверждена сервером.%' then raise; end if;
  end;
  update public.bc_steel_runs set status='abandoned',finished_at=clock_timestamp() where id=v_early_run;
  insert into public.bc_steel_runs(user_id,mode,map,tank_class,status,started_at)
  values('00000000-0000-0000-0000-000000000004','survival','depot','medium','active',clock_timestamp()-interval '30 seconds')
  returning id into v_run;
  v_response:=public.bc_steel_wave_reward_action(v_run,1,6,'22222222-2222-4222-8222-222222222222');
  if coalesce(v_response->>'confirmed','false')<>'true'
     or (v_response->>'reward_bc')::bigint<>18
     or (v_response->>'validated_wave')::integer<>1
     or (v_response->>'validated_kills')::integer<>6 then
    raise exception 'Steel Arena wave 1 reward was not validated: %',v_response;
  end if;
  v_retry:=public.bc_steel_wave_reward_action(v_run,1,6,'22222222-2222-4222-8222-222222222222');
  if v_retry<>v_response then raise exception 'Steel Arena wave reward request retry was not idempotent'; end if;
  update public.bc_steel_runs set status='finished',finished_at=clock_timestamp() where id=v_run;
  v_duplicate:=public.bc_steel_wave_reward_action(v_run,1,6,'33333333-3333-4333-8333-333333333333');
  if coalesce(v_duplicate->>'already_claimed','false')<>'true'
     or (v_duplicate->>'reward_bc')::bigint<>0 then
    raise exception 'A second request credited the same wave twice: %',v_duplicate;
  end if;
  begin
    perform public.bc_steel_wave_reward_action(v_run,3,10,'44444444-4444-4444-8444-444444444444');
    raise exception 'A wave beyond elapsed-time validation was accepted';
  exception when others then
    if sqlerrm='A wave beyond elapsed-time validation was accepted' then raise; end if;
    if sqlerrm not like 'Эта волна ещё не подтверждена сервером.%' then raise; end if;
  end;
  select balance into v_after from public.bc_coin_accounts
  where user_id='00000000-0000-0000-0000-000000000004';
  select rewarded into v_daily from public.bc_steel_wave_daily
  where user_id='00000000-0000-0000-0000-000000000004';
  select count(*) into v_ledger_count from public.bc_coin_ledger
  where user_id='00000000-0000-0000-0000-000000000004'
    and source='steel_wave_milestone' and source_key='steel-wave:'||v_run::text||':1';
  if v_after<>v_before+18 or v_daily<>18 or v_ledger_count<>1 then
    raise exception 'Steel Arena wave reward wallet/ledger invariant failed: balance %, daily %, ledger %',
      v_after,v_daily,v_ledger_count;
  end if;
end;
$steel_wave_reward_runtime$;

\i .github/tests/legacy-casino-steel-arcade-runtime.sql

select 'Full BCoin wallet conversion, legacy imports, and server-confirmed Arcade runtime tests passed' as result;


-- Modular parts are scoped to a tank, charged by the server, and retry-safe.
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000004',false);
do $steel_module_runtime$
declare
  v_before bigint;
  v_spent_before bigint;
  v_after bigint;
  v_spent bigint;
  v_buy jsonb;
  v_retry jsonb;
  v_equip jsonb;
  v_load jsonb;
  v_ledger integer;
begin
  select balance,lifetime_spent into v_before,v_spent_before from public.bc_coin_accounts
  where user_id='00000000-0000-0000-0000-000000000004';
  v_buy:=public.bc_steel_module_action(
    'purchase','medium','weapon','weapon_mk2',
    '66666666-6666-4666-8666-666666666666'
  );
  if coalesce(v_buy->>'purchased','false')<>'true'
     or coalesce((v_buy->>'cost')::bigint,0)<>450 then
    raise exception 'Steel Arena module purchase returned an invalid response: %',v_buy;
  end if;
  v_retry:=public.bc_steel_module_action(
    'purchase','medium','weapon','weapon_mk2',
    '66666666-6666-4666-8666-666666666666'
  );
  if v_retry<>v_buy then raise exception 'Steel Arena module purchase retry was not idempotent'; end if;
  v_equip:=public.bc_steel_module_action(
    'equip','medium','weapon','weapon_mk2',
    '77777777-7777-4777-8777-777777777777'
  );
  if coalesce(v_equip->>'equipped','false')<>'true' then
    raise exception 'Steel Arena module equip failed: %',v_equip;
  end if;
  v_load:=public.bc_steel_module_action('load','medium',null,null,null);
  if v_load #>> '{state,loadout,weapon}'<>'weapon_mk2'
     or not ((v_load #> '{state,owned}') @> '["weapon_mk2"]'::jsonb) then
    raise exception 'Steel Arena module state did not persist owned/equipped parts: %',v_load;
  end if;
  select balance,lifetime_spent into v_after,v_spent from public.bc_coin_accounts
  where user_id='00000000-0000-0000-0000-000000000004';
  select count(*) into v_ledger from public.bc_coin_ledger
  where user_id='00000000-0000-0000-0000-000000000004'
    and source='steel_modules'
    and source_key='steel-module:66666666-6666-4666-8666-666666666666';
  if v_after<>v_before-450 or v_spent<>v_spent_before+450 or v_ledger<>1 then
    raise exception 'Steel Arena module BCoin/ledger/idempotency invariant failed: balance %, spent %, ledger %',
      v_after,v_spent,v_ledger;
  end if;
  begin
    perform public.bc_steel_module_action(
      'equip','medium','armor','armor_mk2',
      '88888888-8888-4888-8888-888888888888'
    );
    raise exception 'An unowned module was equipped';
  exception when others then
    if sqlerrm='An unowned module was equipped' then raise; end if;
    if sqlerrm not like 'Сначала приобрети этот модуль%' then raise; end if;
  end;
end;
$steel_module_runtime$;

-- Tactical equipment is independently owned per tank, slot-validated, and retry-safe.
insert into auth.users(id,email,raw_user_meta_data)
values('00000000-0000-0000-0000-000000000005','steel-equipment@example.test','{"username":"SteelEquipmentTest"}'::jsonb);
insert into public.bc_coin_accounts(user_id,balance,lifetime_earned,lifetime_spent)
values('00000000-0000-0000-0000-000000000005',5000,5000,0);
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000005',false);
do $steel_equipment_runtime$
declare
  v_before bigint;
  v_after bigint;
  v_spent bigint;
  v_buy jsonb;
  v_retry jsonb;
  v_equip jsonb;
  v_load jsonb;
  v_ledger integer;
begin
  select balance into v_before from public.bc_coin_accounts
  where user_id='00000000-0000-0000-0000-000000000005';
  v_buy:=public.bc_steel_equipment_action(
    'purchase','medium','targeting','targeting_optics',
    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
  );
  if coalesce(v_buy->>'purchased','false')<>'true'
     or coalesce((v_buy->>'cost')::bigint,0)<>650 then
    raise exception 'Steel Arena equipment purchase returned an invalid response: %',v_buy;
  end if;
  v_retry:=public.bc_steel_equipment_action(
    'purchase','medium','targeting','targeting_optics',
    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
  );
  if v_retry<>v_buy then raise exception 'Steel Arena equipment purchase retry was not idempotent'; end if;
  v_equip:=public.bc_steel_equipment_action(
    'equip','medium','targeting','targeting_optics',
    'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
  );
  if coalesce(v_equip->>'equipped','false')<>'true' then
    raise exception 'Steel Arena equipment equip failed: %',v_equip;
  end if;
  v_load:=public.bc_steel_equipment_action('load','medium',null,null,null);
  if v_load #>> '{state,loadout,targeting}'<>'targeting_optics'
     or not ((v_load #> '{state,owned}') @> '["targeting_optics"]'::jsonb) then
    raise exception 'Steel Arena equipment state did not persist owned/equipped gear: %',v_load;
  end if;
  select balance,lifetime_spent into v_after,v_spent from public.bc_coin_accounts
  where user_id='00000000-0000-0000-0000-000000000005';
  select count(*) into v_ledger from public.bc_coin_ledger
  where user_id='00000000-0000-0000-0000-000000000005'
    and source='steel_equipment'
    and source_key='steel-equipment:aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  if v_after<>v_before-650 or v_spent<>650 or v_ledger<>1 then
    raise exception 'Steel Arena equipment BCoin/ledger/idempotency invariant failed: balance %, spent %, ledger %',
      v_after,v_spent,v_ledger;
  end if;
  begin
    perform public.bc_steel_equipment_action(
      'equip','medium','mobility','targeting_optics',
      'cccccccc-cccc-4ccc-8ccc-cccccccccccc'
    );
    raise exception 'Equipment was accepted in an incompatible slot';
  exception when others then
    if sqlerrm='Equipment was accepted in an incompatible slot' then raise; end if;
    if sqlerrm not like 'Оборудование не подходит%' then raise; end if;
  end;
  begin
    perform public.bc_steel_equipment_action(
      'equip','medium','survival','field_repair',
      'dddddddd-dddd-4ddd-8ddd-dddddddddddd'
    );
    raise exception 'Unowned equipment was equipped';
  exception when others then
    if sqlerrm='Unowned equipment was equipped' then raise; end if;
    if sqlerrm not like 'Сначала приобрети это оборудование%' then raise; end if;
  end;
end;
$steel_equipment_runtime$;


-- Stage 5: verified daily contracts and retry-safe BCoin claims.
insert into auth.users(id,email,raw_user_meta_data)
values('00000000-0000-0000-0000-000000000006','steelprogression@example.test','{"username":"SteelProgressionTest"}'::jsonb);
insert into public.bc_coin_accounts(user_id,balance,lifetime_earned,lifetime_spent)
values('00000000-0000-0000-0000-000000000006',1000,1000,0);
-- Anchor the fixture inside the current database day. Using now()-N minutes
-- made the first rows fall on yesterday when CI ran shortly after midnight UTC.
insert into public.bc_steel_runs(id,user_id,mode,map,tank_class,started_at,status,finished_at,elapsed_seconds)
values
 ('60000000-0000-4000-8000-000000000001','00000000-0000-0000-0000-000000000006','survival','depot','medium',current_date::timestamptz+interval '11 hours 50 minutes','finished',current_date::timestamptz+interval '11 hours 52 minutes',120),
 ('60000000-0000-4000-8000-000000000002','00000000-0000-0000-0000-000000000006','survival','depot','medium',current_date::timestamptz+interval '11 hours 51 minutes','finished',current_date::timestamptz+interval '11 hours 53 minutes',120),
 ('60000000-0000-4000-8000-000000000003','00000000-0000-0000-0000-000000000006','survival','depot','medium',current_date::timestamptz+interval '11 hours 52 minutes','finished',current_date::timestamptz+interval '11 hours 54 minutes',120);
insert into public.bc_steel_rewards(run_id,user_id,credits,xp,kills,wave,bosses,won)
values
 ('60000000-0000-4000-8000-000000000001','00000000-0000-0000-0000-000000000006',0,0,2,5,1,false),
 ('60000000-0000-4000-8000-000000000002','00000000-0000-0000-0000-000000000006',0,0,2,4,0,false),
 ('60000000-0000-4000-8000-000000000003','00000000-0000-0000-0000-000000000006',0,0,2,3,0,false);
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000006',false);
do $steel_progression_runtime$
declare
  v_load jsonb;
  v_claim jsonb;
  v_retry jsonb;
  v_balance bigint;
  v_ledger integer;
  v_blocked boolean:=false;
begin
  v_load:=public.bc_steel_progression_action('load',null,null);
  if v_load #>> '{state,rank}'<>'НОВИЧОК'
     or (v_load #>> '{state,today,runs}')::integer<>3
     or (v_load #>> '{state,today,kills}')::integer<>6
     or (v_load #>> '{state,today,best_wave}')::integer<>5 then
    raise exception 'Steel Arena progression did not derive verified run metrics: %',v_load;
  end if;
  v_claim:=public.bc_steel_progression_action('claim','first_deployment',
    'cccccccc-cccc-4ccc-8ccc-cccccccccccc');
  v_retry:=public.bc_steel_progression_action('claim','first_deployment',
    'cccccccc-cccc-4ccc-8ccc-cccccccccccc');
  if v_claim<>v_retry then raise exception 'Steel Arena contract claim retry was not idempotent'; end if;
  if coalesce((v_claim->>'reward_bc')::bigint,0)<>25 then
    raise exception 'Steel Arena contract returned the wrong BCoin reward: %',v_claim;
  end if;
  select balance into v_balance from public.bc_coin_accounts
  where user_id='00000000-0000-0000-0000-000000000006';
  select count(*) into v_ledger from public.bc_coin_ledger
  where user_id='00000000-0000-0000-0000-000000000006'
    and source='steel_contract' and amount=25;
  if v_balance<>1040 or v_ledger<>1 then
    raise exception 'Steel Arena contract BCoin ledger invariant failed: balance %, ledger %',v_balance,v_ledger;
  end if;
  begin
    perform public.bc_steel_progression_action('claim','steel_hunter',
      'dddddddd-dddd-4ddd-8ddd-dddddddddddd');
  exception when others then
    if position('Условия контракта ещё не выполнены' in sqlerrm)>0 then v_blocked:=true;
    else raise; end if;
  end;
  if not v_blocked then raise exception 'Steel Arena contract cannot be claimed before completion'; end if;
end;
$steel_progression_runtime$;

-- Stage 8: persistent commander cosmetics, server BCoin debit, and retry-safe ownership.
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000006',false);
do $steel_cosmetic_runtime$
declare
  v_buy jsonb;
  v_retry jsonb;
  v_equip jsonb;
  v_load jsonb;
  v_balance bigint;
  v_spent bigint;
  v_ledger integer;
  v_blocked boolean:=false;
begin
  v_buy:=public.bc_steel_cosmetic_action(
    'purchase','emblem','emblem_wolf',
    'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee'
  );
  v_retry:=public.bc_steel_cosmetic_action(
    'purchase','emblem','emblem_wolf',
    'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee'
  );
  if v_buy<>v_retry then raise exception 'Steel Arena cosmetic purchase retry was not idempotent'; end if;
  if coalesce((v_buy->>'cost')::bigint,0)<>450 then
    raise exception 'Steel Arena cosmetic purchase returned the wrong BCoin price: %',v_buy;
  end if;
  v_equip:=public.bc_steel_cosmetic_action(
    'equip','emblem','emblem_wolf',
    'ffffffff-ffff-4fff-8fff-ffffffffffff'
  );
  v_load:=public.bc_steel_cosmetic_action('load',null,null,null);
  if not (v_load #> '{state,owned}' ? 'emblem_wolf')
     or v_load #>> '{state,equipped,emblem}'<>'emblem_wolf' then
    raise exception 'Steel Arena cosmetic inventory/loadout did not persist: %',v_load;
  end if;
  select balance,lifetime_spent into v_balance,v_spent from public.bc_coin_accounts
    where user_id='00000000-0000-0000-0000-000000000006';
  select count(*) into v_ledger from public.bc_coin_ledger
    where user_id='00000000-0000-0000-0000-000000000006'
      and source='steel_cosmetic'
      and source_key='steel-cosmetic:eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';
  if v_balance<>590 or v_spent<>450 or v_ledger<>1 then
    raise exception 'Steel Arena cosmetic BCoin ledger invariant failed: balance %, spent %, ledger %',v_balance,v_spent,v_ledger;
  end if;
  begin
    perform public.bc_steel_cosmetic_action(
      'equip','trophy','emblem_wolf',
      '11111111-1111-4111-8111-111111111111'
    );
    raise exception 'Cosmetic item was accepted in an incompatible slot';
  exception when others then
    if sqlerrm='Cosmetic item was accepted in an incompatible slot' then raise; end if;
    if sqlerrm not like 'Предмет не подходит%' then raise; end if;
  end;
  begin
    perform public.bc_steel_cosmetic_action(
      'equip','trophy','trophy_crystal',
      '22222222-2222-4222-8222-222222222222'
    );
    raise exception 'Unowned cosmetic was equipped';
  exception when others then
    if sqlerrm='Unowned cosmetic was equipped' then raise; end if;
    if sqlerrm not like 'Сначала приобрети этот предмет коллекции%' then raise; end if;
  end;
end;
$steel_cosmetic_runtime$;


-- BLOOD SPACE: server-timed 30-second gate, BCoin payout, idempotency and shared three-game daily mission.
insert into auth.users(id,email,raw_user_meta_data)
values('00000000-0000-0000-0000-000000000007','blastar@example.test','{"username":"BlastarTest"}'::jsonb);
insert into public.bc_coin_accounts(user_id) values('00000000-0000-0000-0000-000000000007');
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000007',false);
do $blastar_bcoin_runtime$
declare
  v_start jsonb;
  v_finish jsonb;
  v_retry jsonb;
  v_session uuid;
  v_balance bigint;
  v_daily_earned integer;
  v_daily_sessions integer;
  v_ledger integer;
  v_mission boolean;
begin
  -- Less than 30 server seconds must never pay or count as a completed game.
  v_start:=public.bc_arcade_action('start','{"game":"blastar"}'::jsonb,'10000000-0000-4000-8000-000000000001');
  v_session:=(v_start->>'session_id')::uuid;
  update public.bc_arcade_sessions set started_at=clock_timestamp()-interval '20 seconds' where id=v_session;
  v_finish:=public.bc_arcade_action('finish',jsonb_build_object('session_id',v_session),'10000000-0000-4000-8000-000000000002');
  if v_finish->>'reason'<>'too_short' or coalesce((v_finish->>'reward_bc')::integer,0)<>0 then
    raise exception 'BLOOD SPACE short session was not rejected: %',v_finish;
  end if;
  select daily_sessions into v_daily_sessions from public.bc_arcade_accounts
    where user_id='00000000-0000-0000-0000-000000000007';
  if coalesce(v_daily_sessions,0)<>0 then raise exception 'Rejected BLOOD SPACE session counted toward daily mission'; end if;

  -- A qualifying BLOOD SPACE session awards 10 BC through the existing wallet/ledger.
  v_start:=public.bc_arcade_action('start','{"game":"blastar"}'::jsonb,'10000000-0000-4000-8000-000000000003');
  v_session:=(v_start->>'session_id')::uuid;
  update public.bc_arcade_sessions set started_at=clock_timestamp()-interval '45 seconds' where id=v_session;
  v_finish:=public.bc_arcade_action('finish',jsonb_build_object('session_id',v_session),'10000000-0000-4000-8000-000000000004');
  if v_finish->>'confirmed'<>'true' or coalesce((v_finish->>'reward_bc')::integer,0)<>10 then
    raise exception 'BLOOD SPACE qualifying session did not award 10 BC: %',v_finish;
  end if;
  v_retry:=public.bc_arcade_action('finish',jsonb_build_object('session_id',v_session),'10000000-0000-4000-8000-000000000005');
  if v_retry->>'confirmed'<>'true' or coalesce((v_retry->>'reward_bc')::integer,0)<>10 then
    raise exception 'BLOOD SPACE finish retry was not idempotent: %',v_retry;
  end if;

  -- Existing Range and Quiz sessions share the same daily three-game mission.
  v_start:=public.bc_arcade_action('start','{"game":"range"}'::jsonb,'10000000-0000-4000-8000-000000000006');
  v_session:=(v_start->>'session_id')::uuid;
  update public.bc_arcade_sessions set started_at=clock_timestamp()-interval '20 seconds' where id=v_session;
  v_finish:=public.bc_arcade_action('finish',jsonb_build_object('session_id',v_session),'10000000-0000-4000-8000-000000000007');
  if v_finish->>'confirmed'<>'true' or coalesce((v_finish->>'reward_bc')::integer,0)<>5 then
    raise exception 'Range reward regression: %',v_finish;
  end if;

  v_start:=public.bc_arcade_action('start','{"game":"quiz"}'::jsonb,'10000000-0000-4000-8000-000000000008');
  v_session:=(v_start->>'session_id')::uuid;
  update public.bc_arcade_sessions set started_at=clock_timestamp()-interval '20 seconds' where id=v_session;
  v_finish:=public.bc_arcade_action('finish',jsonb_build_object('session_id',v_session),'10000000-0000-4000-8000-000000000009');
  if v_finish->>'confirmed'<>'true' or coalesce((v_finish->>'reward_bc')::integer,0)<>7 then
    raise exception 'Quiz reward regression: %',v_finish;
  end if;

  select balance,daily_earned,daily_mission_claimed into v_balance,v_daily_earned,v_mission
    from public.bc_coin_accounts where user_id='00000000-0000-0000-0000-000000000007';
  select daily_sessions into v_daily_sessions from public.bc_arcade_accounts
    where user_id='00000000-0000-0000-0000-000000000007';
  select count(*) into v_ledger from public.bc_coin_ledger
    where user_id='00000000-0000-0000-0000-000000000007'
      and source_key like 'arcade-session:%';
  if v_balance<>37 or v_daily_earned<>22 or not v_mission or v_daily_sessions<>3 or v_ledger<>3 then
    raise exception 'BLOOD SPACE shared BCoin mission invariant failed: balance %, daily %, mission %, sessions %, ledger %',
      v_balance,v_daily_earned,v_mission,v_daily_sessions,v_ledger;
  end if;
end;
$blastar_bcoin_runtime$;


-- Brick Blast and Snappy Frog use distinct server IDs but the same wallet, 25 BC cap,
-- season activity, and existing three-session mission. Reuse the Blastar test account
-- after its 22 BC in daily game earnings to verify partial and zero payouts at the cap.
do $unified_arcade_runtime$
declare
  v_start jsonb;
  v_finish jsonb;
  v_session uuid;
  v_balance bigint;
  v_daily_earned integer;
  v_daily_sessions integer;
  v_ledger integer;
  v_event_count integer;
  v_reward integer;
begin
  v_start:=public.bc_arcade_action('start','{"game":"brick_blast"}'::jsonb,'10000000-0000-4000-8000-000000000010');
  v_session:=(v_start->>'session_id')::uuid;
  update public.bc_arcade_sessions set started_at=clock_timestamp()-interval '20 seconds' where id=v_session;
  v_finish:=public.bc_arcade_action('finish',jsonb_build_object('session_id',v_session),'10000000-0000-4000-8000-000000000011');
  if v_finish->>'reason'<>'too_short' or coalesce((v_finish->>'reward_bc')::integer,0)<>0 then
    raise exception 'Brick Blast server-side 30-second gate failed: %',v_finish;
  end if;

  v_start:=public.bc_arcade_action('start','{"game":"brick_blast"}'::jsonb,'10000000-0000-4000-8000-000000000012');
  v_session:=(v_start->>'session_id')::uuid;
  update public.bc_arcade_sessions set started_at=clock_timestamp()-interval '45 seconds' where id=v_session;
  v_finish:=public.bc_arcade_action('finish',jsonb_build_object('session_id',v_session),'10000000-0000-4000-8000-000000000013');
  if v_finish->>'confirmed'<>'true' or coalesce((v_finish->>'reward_bc')::integer,0)<>3 then
    raise exception 'Brick Blast did not receive the remaining shared BCoin daily allowance: %',v_finish;
  end if;
  v_reward:=coalesce((select reward_awarded from public.bc_coin_game_events
    where user_id='00000000-0000-0000-0000-000000000007'
      and source_key='arcade-session:'||v_session::text),-1);
  if v_reward<>3 then raise exception 'Brick Blast event ledger did not record capped award: %',v_reward; end if;

  v_start:=public.bc_arcade_action('start','{"game":"snappy_frog"}'::jsonb,'10000000-0000-4000-8000-000000000014');
  v_session:=(v_start->>'session_id')::uuid;
  update public.bc_arcade_sessions set started_at=clock_timestamp()-interval '45 seconds' where id=v_session;
  v_finish:=public.bc_arcade_action('finish',jsonb_build_object('session_id',v_session),'10000000-0000-4000-8000-000000000015');
  if v_finish->>'confirmed'<>'true' or coalesce((v_finish->>'reward_bc')::integer,0)<>0 then
    raise exception 'Snappy Frog should confirm the session without exceeding the shared BCoin cap: %',v_finish;
  end if;
  v_reward:=coalesce((select reward_awarded from public.bc_coin_game_events
    where user_id='00000000-0000-0000-0000-000000000007'
      and source_key='arcade-session:'||v_session::text),-1);
  if v_reward<>0 then raise exception 'Snappy Frog event ledger did not record zero capped award: %',v_reward; end if;

  select balance,daily_earned into v_balance,v_daily_earned from public.bc_coin_accounts
    where user_id='00000000-0000-0000-0000-000000000007';
  select daily_sessions into v_daily_sessions from public.bc_arcade_accounts
    where user_id='00000000-0000-0000-0000-000000000007';
  select count(*) into v_ledger from public.bc_coin_ledger
    where user_id='00000000-0000-0000-0000-000000000007' and source_key like 'arcade-session:%';
  select count(*) into v_event_count from public.bc_coin_game_events
    where user_id='00000000-0000-0000-0000-000000000007' and source_key like 'arcade-session:%';
  if v_balance<>40 or v_daily_earned<>25 or v_daily_sessions<>5 or v_ledger<>4 or v_event_count<>5 then
    raise exception 'Unified arcade BCoin invariants failed: balance %, daily %, sessions %, ledger %, events %',
      v_balance,v_daily_earned,v_daily_sessions,v_ledger,v_event_count;
  end if;
end;
$unified_arcade_runtime$;


-- Steel Arena seven-wave Survival: 3 BC per verified enemy and +300 BC at wave 7.
insert into auth.users(id,email,raw_user_meta_data)
values('00000000-0000-0000-0000-000000000008','steel-seven-waves@example.test','{"username":"SteelSevenWavesTest"}'::jsonb);
insert into public.bc_coin_accounts(user_id,balance,lifetime_earned,lifetime_spent)
values('00000000-0000-0000-0000-000000000008',0,0,0);
insert into public.bc_steel_runs(id,user_id,mode,map,tank_class,started_at,status)
values('70000000-0000-4000-8000-000000000001','00000000-0000-0000-0000-000000000008',
  'survival','depot','medium',clock_timestamp()-interval '283 seconds','active');
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000008',false);
do $steel_seven_wave_runtime$
declare
  v_run uuid:='70000000-0000-4000-8000-000000000001';
  v_kills integer[]:=array[6,8,10,12,14,16,18];
  v_result jsonb;
  v_finish jsonb;
  v_expected integer;
  v_total integer:=0;
  v_balance bigint;
  v_daily integer;
  v_ledger integer;
  v_wave integer;
begin
  for v_wave in 1..7 loop
    v_expected:=v_kills[v_wave]*3+case when v_wave=7 then 300 else 0 end;
    v_result:=public.bc_steel_wave_reward_action(
      v_run,v_wave,v_kills[v_wave],
      ('71000000-0000-4000-8000-'||lpad(v_wave::text,12,'0'))::uuid
    );
    if coalesce((v_result->>'confirmed')::boolean,false) is not true
       or coalesce((v_result->>'reward_bc')::integer,-1)<>v_expected then
      raise exception 'Steel Arena wave % reward mismatch: expected %, response %',
        v_wave,v_expected,v_result;
    end if;
    v_total:=v_total+v_expected;
  end loop;

  v_finish:=public.bc_steel_action(
    'finish',
    jsonb_build_object('run_id',v_run,'kills',84,'wave',7,'bosses',1,'won',true),
    '72000000-0000-4000-8000-000000000001'
  );
  if coalesce((v_finish->>'won')::boolean,false) is not true
     or coalesce((v_finish->>'validated_wave')::integer,0)<>7 then
    raise exception 'Steel Arena seven-wave win was not server-verified: %',v_finish;
  end if;

  select balance,daily_earned into v_balance,v_daily
    from public.bc_coin_accounts where user_id='00000000-0000-0000-0000-000000000008';
  select count(*) into v_ledger from public.bc_coin_ledger
    where user_id='00000000-0000-0000-0000-000000000008'
      and source in ('steel_wave_milestone','steel_arena');
  if v_balance<>v_total or v_daily<>v_total or v_ledger<>7 then
    raise exception 'Steel Arena seven-wave BCoin ledger mismatch: balance %, daily %, ledger %, wave total %',
      v_balance,v_daily,v_ledger,v_total;
  end if;
end;
$steel_seven_wave_runtime$;

-- End-to-end seven-wave reward and victory verification is included above.
