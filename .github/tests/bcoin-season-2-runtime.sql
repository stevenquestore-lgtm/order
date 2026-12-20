\set ON_ERROR_STOP on
do $role$ begin create role anon nologin; exception when duplicate_object then null; end $role$;
do $role$ begin create role authenticated nologin; exception when duplicate_object then null; end $role$;
create schema if not exists auth;
create table if not exists auth.users(id uuid primary key);
create or replace function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid
$$;
create table if not exists public.profiles(id uuid primary key);
create or replace function public.bc_user_is_restricted(text) returns boolean language sql stable as $$ select false $$;

create table if not exists public.bc_coin_accounts(
  user_id uuid primary key,
  balance bigint not null default 0,
  lifetime_earned bigint not null default 0,
  daily_earned bigint not null default 0,
  daily_date date not null default current_date,
  daily_claimed boolean not null default false,
  daily_mission_claimed boolean not null default false,
  updated_at timestamptz not null default now()
);
create table if not exists public.bc_coin_ledger(
  id bigserial primary key,
  user_id uuid not null,
  amount bigint not null,
  balance_after bigint not null,
  kind text not null,
  source text not null,
  source_key text not null,
  description text not null default '',
  created_at timestamptz not null default now(),
  unique(user_id,source_key)
);
create table if not exists public.bc_coin_inventory(
  user_id uuid not null,
  item_id text not null,
  price_paid bigint not null default 0,
  created_at timestamptz not null default now(),
  primary key(user_id,item_id)
);
create table if not exists public.bc_coin_catalog(id text primary key,title text not null);
insert into public.bc_coin_catalog(id,title) values
 ('winter_frost_emblem','Winter Frost Emblem'),
 ('commander_gold_frame','Commander Gold Frame'),
 ('winter_snow_globe','Winter Snow Globe')
on conflict(id) do nothing;

create table if not exists public.bc_coin_season_accounts(
  user_id uuid primary key,
  season_key text not null default 'winter_2027',
  unlocked_levels integer[] not null default '{}'
);
create table if not exists public.bc_season_accounts(
  user_id uuid primary key,
  last_visit_date date,
  visits integer not null default 0,
  task_day date,
  daily_tasks jsonb not null default '{}'::jsonb,
  unlocked text[] not null default '{}'
);
create table if not exists public.bc_commander_weekly_exam_state(
  user_id uuid primary key,
  week_start date not null,
  passed boolean not null default false
);
create table if not exists public.bc_coin_game_events(
  user_id uuid not null,
  source text not null,
  source_key text not null,
  reward_requested integer not null,
  reward_awarded integer not null default 0,
  created_at timestamptz not null default now(),
  unique(user_id,source_key)
);
create or replace function public.bc_coin_season_reward_amount(p_level integer)
returns integer language sql immutable as $$
  select case when p_level in (5,10,15,20,25,30) then 20
              when p_level in (3,8,13,18,23,28) then 12
              when p_level in (2,7,12,17,22,27) then 8
              else 4 end
$$;

\i bloodchaos-ban/supabase/migrations/20261220139000_bc_season_2_activity_progress.sql
\i bloodchaos-ban/supabase/migrations/20261220140000_bc_retire_legacy_season_xp_rpc_contracts.sql
\i bloodchaos-ban/supabase/migrations/20261220141000_bc_season_2_verified_activity_independent_of_coin_cap.sql

insert into auth.users(id) values ('00000000-0000-0000-0000-000000000001');
insert into public.profiles(id) values ('00000000-0000-0000-0000-000000000001');
insert into public.bc_coin_accounts(user_id,daily_earned) values ('00000000-0000-0000-0000-000000000001',25);
insert into public.bc_coin_season_accounts(user_id,season_key,unlocked_levels)
values ('00000000-0000-0000-0000-000000000001','winter_2027',array[1,5]);
insert into public.bc_season_accounts(user_id,last_visit_date,visits,task_day,daily_tasks,unlocked)
values ('00000000-0000-0000-0000-000000000001',current_date,7,current_date,'{"daily":"done"}',array['legacy-medal']);

select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',false);

do $test$
declare v jsonb;
begin
  v:=public.bc_coin_season_v2_action('load');
  if (v->>'activityPoints')::integer<>0 or (v->>'level')::integer<>0 then
    raise exception 'New Season 2.0 account should start at zero: %',v;
  end if;
  if v ? 'xp' or v ? 'dailyXp' then raise exception 'Season 2.0 exposed XP fields: %',v; end if;
end $test$;

-- Daily BCoin cap is already exhausted. Verified gameplay must still advance Season 2.0.
select public.bc_coin_award_verified_game('00000000-0000-0000-0000-000000000001','mini_game','arcade-session:runtime-1',5,'Arcade runtime test');
select public.bc_coin_award_verified_game('00000000-0000-0000-0000-000000000001','mini_game','arcade-session:runtime-1',5,'Duplicate Arcade runtime test');

do $test$
declare v jsonb;
begin
  v:=public.bc_coin_season_v2_action('load');
  if (v->>'activityPoints')::integer<>10 then raise exception 'Verified game activity should be idempotent and equal 10: %',v; end if;
  if (select reward_awarded from public.bc_coin_game_events where source_key='arcade-session:runtime-1')<>0 then
    raise exception 'BCoin daily cap should keep game payout at zero in this test.';
  end if;
end $test$;

-- Contract reward ledger entries also award activity points, independent of wallet spending.
insert into public.bc_coin_ledger(user_id,amount,balance_after,kind,source,source_key,description)
values ('00000000-0000-0000-0000-000000000001',10,0,'earn','contract_reward','contract:runtime-1','Contract runtime test');

-- Eight more verified Arcade sessions bring the daily activity total to 100.
select public.bc_coin_award_verified_game('00000000-0000-0000-0000-000000000001','mini_game','arcade-session:runtime-2',5,'Arcade runtime test');
select public.bc_coin_award_verified_game('00000000-0000-0000-0000-000000000001','mini_game','arcade-session:runtime-3',5,'Arcade runtime test');
select public.bc_coin_award_verified_game('00000000-0000-0000-0000-000000000001','mini_game','arcade-session:runtime-4',5,'Arcade runtime test');
select public.bc_coin_award_verified_game('00000000-0000-0000-0000-000000000001','mini_game','arcade-session:runtime-5',5,'Arcade runtime test');
select public.bc_coin_award_verified_game('00000000-0000-0000-0000-000000000001','mini_game','arcade-session:runtime-6',5,'Arcade runtime test');
select public.bc_coin_award_verified_game('00000000-0000-0000-0000-000000000001','mini_game','arcade-session:runtime-7',5,'Arcade runtime test');
select public.bc_coin_award_verified_game('00000000-0000-0000-0000-000000000001','mini_game','arcade-session:runtime-8',5,'Arcade runtime test');
select public.bc_coin_award_verified_game('00000000-0000-0000-0000-000000000001','mini_game','arcade-session:runtime-9',5,'Arcade runtime test');

do $test$
declare v jsonb;
begin
  v:=public.bc_coin_season_v2_action('load');
  if (v->>'activityPoints')::integer<>100 then raise exception 'Season 2.0 should cap daily activity at 100: %',v; end if;
  if (v->>'dailyActivityPoints')::integer<>100 then raise exception 'Daily activity cap counter mismatch: %',v; end if;
  if (v->>'level')::integer<>1 then raise exception '100 points should unlock level 1: %',v; end if;
  if not (v->'unlockedLevels' @> '[1]'::jsonb) then raise exception 'Level 1 unlock missing: %',v; end if;
  if (v->>'balance')::integer<>4 then raise exception 'Level 1 should award 4 BC: %',v; end if;
  if not (v->'rewards'->0->>'unlocked')::boolean then raise exception 'Level 1 reward state missing: %',v; end if;
end $test$;

-- A fresh daily window reaches level 5 through verified Underground operations and unlocks the cosmetic.
update public.bc_coin_season_v2_accounts
set activity_points=400,daily_activity_points=0,daily_date=current_date-1,unlocked_levels=array[1]
where user_id='00000000-0000-0000-0000-000000000001';
select public.bc_coin_season_award_verified_activity('00000000-0000-0000-0000-000000000001','underground_reward','underground:runtime-1');
select public.bc_coin_season_award_verified_activity('00000000-0000-0000-0000-000000000001','underground_reward','underground:runtime-2');
select public.bc_coin_season_award_verified_activity('00000000-0000-0000-0000-000000000001','underground_reward','underground:runtime-3');
select public.bc_coin_season_award_verified_activity('00000000-0000-0000-0000-000000000001','underground_reward','underground:runtime-4');

do $test$
declare v jsonb;
begin
  v:=public.bc_coin_season_v2_action('load');
  if (v->>'activityPoints')::integer<>500 or (v->>'level')::integer<>5 then
    raise exception 'Underground activity should advance Season 2.0 to level 5: %',v;
  end if;
  if not exists(select 1 from public.bc_coin_inventory where user_id='00000000-0000-0000-0000-000000000001' and item_id='winter_frost_emblem') then
    raise exception 'Season 2.0 level 5 cosmetic was not granted.';
  end if;
  if not (v->'unlockedLevels' @> '[5]'::jsonb) then raise exception 'Season 2.0 level 5 unlock missing: %',v; end if;
end $test$;

do $test$
declare v jsonb;
begin
  v:=public.bc_coin_season_action('load');
  if v ? 'xp' or v ? 'dailyXp' then raise exception 'Archived coin season RPC exposed XP: %',v; end if;
  if not (v->'unlockedLevels' @> '[1,5]'::jsonb) then raise exception 'Legacy coin season unlocks were not preserved: %',v; end if;
  v:=public.bc_season_action('load','{}'::jsonb);
  if v ? 'xp' or v ? 'dailyXp' then raise exception 'Archived Blood Pass RPC exposed XP: %',v; end if;
  if not (v->'unlocked' @> '["legacy-medal"]'::jsonb) then raise exception 'Legacy Blood Pass unlocks were not preserved: %',v; end if;
end $test$;


-- Commander training ledger rewards and weekly exam medals both advance Season 2.0.
update public.bc_coin_season_v2_accounts
set daily_date=current_date-1,daily_activity_points=0
where user_id='00000000-0000-0000-0000-000000000001';
insert into public.bc_coin_ledger(user_id,amount,balance_after,kind,source,source_key,description)
values ('00000000-0000-0000-0000-000000000001',5,0,'earn','commander_training','training:runtime:logic','Commander training runtime test');
insert into public.bc_commander_weekly_exam_state(user_id,week_start,passed)
values ('00000000-0000-0000-0000-000000000001',date_trunc('week',current_date)::date,false);
update public.bc_commander_weekly_exam_state set passed=true
where user_id='00000000-0000-0000-0000-000000000001';
update public.bc_commander_weekly_exam_state set passed=true
where user_id='00000000-0000-0000-0000-000000000001';

do $test$
declare v jsonb; v_training integer; v_exam integer;
begin
  v:=public.bc_coin_season_v2_action('load');
  select count(*)::integer into v_training from public.bc_coin_season_v2_activity
  where user_id='00000000-0000-0000-0000-000000000001' and source='commander_training' and points=5;
  select count(*)::integer into v_exam from public.bc_coin_season_v2_activity
  where user_id='00000000-0000-0000-0000-000000000001' and source='commander_exam' and points=20;
  if (v->>'activityPoints')::integer<>525 or (v->>'dailyActivityPoints')::integer<>25
     or v_training<>1 or v_exam<>1 then
    raise exception 'Commander training/exam Season 2.0 activity was not counted idempotently: % / % / %',v,v_training,v_exam;
  end if;
end $test$;

select 'Season 2.0 PostgreSQL runtime checks passed' as result;
