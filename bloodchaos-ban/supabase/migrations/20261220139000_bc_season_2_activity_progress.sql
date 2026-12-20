-- BLOODCHAOS BC ECONOMY 2.0
-- Season 2.0 is a new activity track. The old XP-based season account remains a read-only archive.
create table if not exists public.bc_coin_season_v2_accounts (
  user_id uuid primary key references auth.users(id) on delete cascade,
  season_key text not null default 'season_2_2027',
  activity_points integer not null default 0 check (activity_points between 0 and 3000),
  daily_activity_points integer not null default 0 check (daily_activity_points between 0 and 100),
  daily_date date not null default current_date,
  unlocked_levels integer[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.bc_coin_season_v2_accounts enable row level security;
revoke all on public.bc_coin_season_v2_accounts from public,anon,authenticated;

create table if not exists public.bc_coin_season_v2_activity (
  user_id uuid not null references auth.users(id) on delete cascade,
  season_key text not null default 'season_2_2027',
  source text not null,
  source_key text not null,
  points integer not null default 0 check (points between 0 and 100),
  created_at timestamptz not null default now(),
  primary key(user_id,source_key)
);
alter table public.bc_coin_season_v2_activity enable row level security;
revoke all on public.bc_coin_season_v2_activity from public,anon,authenticated;
comment on table public.bc_coin_season_v2_activity is 'Server-only idempotent audit of verified Season 2.0 activity points; not currency.';
comment on column public.bc_coin_season_v2_accounts.activity_points is 'Season 2.0 progression score from verified activity; not XP and not spendable currency.';
comment on column public.bc_coin_season_v2_accounts.daily_activity_points is 'Daily Season 2.0 activity score cap counter; not XP and not spendable currency.';

create or replace function public.bc_coin_season_award_from_ledger()
returns trigger language plpgsql security definer set search_path = ''
as $function$
declare
  v_points integer;
  v_inserted text;
  v_level integer;
  v_reward integer;
  v_item_id text;
  v_level_source_key text;
  v_account public.bc_coin_season_v2_accounts%rowtype;
begin
  if new.kind<>'earn' or new.amount<=0 then return new; end if;
  v_points:=case new.source
    when 'mini_game' then 10
    when 'tank_duel' then 20
    when 'steel_arena' then 15
    when 'contract_reward' then 10
    when 'underground_reward' then 25
    when 'underground_boss' then 25
    when 'underground_room' then 15
    when 'winter_wonder' then 25
    when 'hikari_snowball' then 5
    when 'daily_login' then 5
    else 0
  end;
  if v_points<=0 then return new; end if;

  insert into public.bc_coin_season_v2_activity(user_id,season_key,source,source_key,points)
  values(new.user_id,'season_2_2027',new.source,new.source_key,0)
  on conflict(user_id,source_key) do nothing
  returning source_key into v_inserted;
  if v_inserted is null then return new; end if;

  insert into public.bc_coin_season_v2_accounts(user_id) values(new.user_id)
  on conflict(user_id) do nothing;
  select * into v_account from public.bc_coin_season_v2_accounts where user_id=new.user_id for update;
  if v_account.daily_date<>current_date then
    update public.bc_coin_season_v2_accounts
    set daily_date=current_date,daily_activity_points=0,updated_at=clock_timestamp()
    where user_id=new.user_id returning * into v_account;
  end if;
  v_points:=least(v_points,greatest(0,100-v_account.daily_activity_points));
  if v_points>0 then
    update public.bc_coin_season_v2_accounts
    set activity_points=least(3000,activity_points+v_points),
        daily_activity_points=daily_activity_points+v_points,
        updated_at=clock_timestamp()
    where user_id=new.user_id returning * into v_account;
  end if;
  update public.bc_coin_season_v2_activity set points=v_points
  where user_id=new.user_id and source_key=new.source_key;

  for v_level in 1..least(30,floor(v_account.activity_points/100.0)::integer) loop
    if not (v_level=any(v_account.unlocked_levels)) then
      v_reward:=public.bc_coin_season_reward_amount(v_level);
      v_level_source_key:='season_2_2027:level:'||v_level::text;
      if not exists(select 1 from public.bc_coin_ledger l where l.user_id=new.user_id and l.source_key=v_level_source_key) then
        update public.bc_coin_accounts
        set balance=balance+v_reward,lifetime_earned=lifetime_earned+v_reward,updated_at=clock_timestamp()
        where user_id=new.user_id;
        insert into public.bc_coin_ledger(user_id,amount,balance_after,kind,source,source_key,description)
        select new.user_id,v_reward,a.balance,'earn','season_pass',v_level_source_key,
               'Награда Season 2.0 · уровень '||v_level::text
        from public.bc_coin_accounts a where a.user_id=new.user_id
        on conflict(user_id,source_key) do nothing;
      end if;
      v_item_id:=case v_level
        when 5 then 'winter_frost_emblem'
        when 10 then 'commander_gold_frame'
        when 15 then 'winter_snow_globe'
        else null
      end;
      if v_item_id is not null and not exists(
        select 1 from public.bc_coin_inventory i where i.user_id=new.user_id and i.item_id=v_item_id
      ) then
        insert into public.bc_coin_inventory(user_id,item_id,price_paid)
        values(new.user_id,v_item_id,0);
      end if;
      update public.bc_coin_season_v2_accounts
      set unlocked_levels=array_append(unlocked_levels,v_level),updated_at=clock_timestamp()
      where user_id=new.user_id;
      v_account.unlocked_levels:=array_append(v_account.unlocked_levels,v_level);
    end if;
  end loop;
  return new;
end;
$function$;
revoke all on function public.bc_coin_season_award_from_ledger() from public,anon,authenticated;

drop trigger if exists bc_coin_season_progress on public.bc_coin_ledger;
create trigger bc_coin_season_progress after insert on public.bc_coin_ledger
for each row execute function public.bc_coin_season_award_from_ledger();

create or replace function public.bc_coin_season_v2_action(p_action text default 'load')
returns jsonb language plpgsql security definer set search_path = ''
as $function$
declare
  v_user uuid:=auth.uid();
  v_account public.bc_coin_season_v2_accounts%rowtype;
  v_coin_account public.bc_coin_accounts%rowtype;
begin
  if v_user is null then raise exception 'Войди в аккаунт, чтобы открыть BCOIN CENTRAL.' using errcode='42501'; end if;
  perform 1 from public.profiles p where p.id=v_user for update;
  if not found then raise exception 'Профиль командира не найден.'; end if;
  if public.bc_user_is_restricted('account_lock') then raise exception 'Аккаунт ограничен.' using errcode='42501'; end if;
  if p_action is distinct from 'load' then raise exception 'Неизвестное действие Season 2.0.'; end if;
  -- Match reward-trigger lock order: profile -> BCoin wallet -> Season 2.0 account.
  insert into public.bc_coin_accounts(user_id) values(v_user) on conflict(user_id) do nothing;
  select * into v_coin_account from public.bc_coin_accounts where user_id=v_user for update;
  insert into public.bc_coin_season_v2_accounts(user_id) values(v_user) on conflict(user_id) do nothing;
  select * into v_account from public.bc_coin_season_v2_accounts where user_id=v_user for update;
  if v_account.daily_date<>current_date then
    update public.bc_coin_season_v2_accounts set daily_date=current_date,daily_activity_points=0,updated_at=clock_timestamp()
    where user_id=v_user returning * into v_account;
  end if;
  return jsonb_build_object(
    'seasonKey',v_account.season_key,
    'activityPoints',v_account.activity_points,
    'level',least(30,floor(v_account.activity_points/100.0)::integer),
    'pointsIntoLevel',case when v_account.activity_points>=3000 then 0 else mod(v_account.activity_points,100) end,
    'dailyActivityPoints',v_account.daily_activity_points,
    'dailyActivityCap',100,
    'unlockedLevels',to_jsonb(v_account.unlocked_levels),
    'balance',v_coin_account.balance,
    'rewards',(select coalesce(jsonb_agg(jsonb_build_object(
      'level',n,'pointsRequired',n*100,'amount',public.bc_coin_season_reward_amount(n),
      'unlocked',n=any(v_account.unlocked_levels),
      'itemId',case n when 5 then 'winter_frost_emblem' when 10 then 'commander_gold_frame' when 15 then 'winter_snow_globe' else null end,
      'itemTitle',(select c.title from public.bc_coin_catalog c where c.id=case n when 5 then 'winter_frost_emblem' when 10 then 'commander_gold_frame' when 15 then 'winter_snow_globe' else null end)
    ) order by n),'[]'::jsonb) from generate_series(1,30) n)
  );
end;
$function$;
revoke all on function public.bc_coin_season_v2_action(text) from public,anon;
grant execute on function public.bc_coin_season_v2_action(text) to authenticated;
