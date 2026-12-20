-- BLOODCHAOS BC ECONOMY 2.0
-- Award Season 2.0 points from verified events even when the daily BCoin cap reduces a game payout to zero.
create or replace function public.bc_coin_season_award_verified_activity(p_user uuid,p_source text,p_source_key text)
returns void
language plpgsql
security definer
set search_path to ''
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
  if p_user is null or p_source_key is null then return; end if;
  v_points:=case p_source
    when 'mini_game' then 10
    when 'tank_duel' then 20
    when 'steel_arena' then 15
    when 'contract_reward' then 10
    when 'underground_reward' then 25
    when 'underground_boss' then 25
    when 'underground_room' then 15
    when 'winter_wonder' then 25
    when 'hikari_snowball' then 5
    when 'commander_training' then 5
    when 'commander_exam' then 20
    when 'daily_login' then 5
    else 0
  end;
  if v_points<=0 then return; end if;

  insert into public.bc_coin_season_v2_activity(user_id,season_key,source,source_key,points)
  values(p_user,'season_2_2027',p_source,p_source_key,0)
  on conflict(user_id,source_key) do nothing
  returning source_key into v_inserted;
  if v_inserted is null then return; end if;

  insert into public.bc_coin_season_v2_accounts(user_id) values(p_user)
  on conflict(user_id) do nothing;
  select * into v_account from public.bc_coin_season_v2_accounts where user_id=p_user for update;
  if v_account.daily_date<>current_date then
    update public.bc_coin_season_v2_accounts
    set daily_date=current_date,daily_activity_points=0,updated_at=clock_timestamp()
    where user_id=p_user returning * into v_account;
  end if;
  v_points:=least(v_points,greatest(0,100-v_account.daily_activity_points));
  if v_points>0 then
    update public.bc_coin_season_v2_accounts
    set activity_points=least(3000,activity_points+v_points),
        daily_activity_points=daily_activity_points+v_points,
        updated_at=clock_timestamp()
    where user_id=p_user returning * into v_account;
  end if;
  update public.bc_coin_season_v2_activity set points=v_points
  where user_id=p_user and source_key=p_source_key;

  for v_level in 1..least(30,floor(v_account.activity_points/100.0)::integer) loop
    if not (v_level=any(v_account.unlocked_levels)) then
      v_reward:=public.bc_coin_season_reward_amount(v_level);
      v_level_source_key:='season_2_2027:level:'||v_level::text;
      if not exists(select 1 from public.bc_coin_ledger l where l.user_id=p_user and l.source_key=v_level_source_key) then
        update public.bc_coin_accounts
        set balance=balance+v_reward,lifetime_earned=lifetime_earned+v_reward,updated_at=clock_timestamp()
        where user_id=p_user;
        insert into public.bc_coin_ledger(user_id,amount,balance_after,kind,source,source_key,description)
        select p_user,v_reward,a.balance,'earn','season_pass',v_level_source_key,
               'Награда Season 2.0 · уровень '||v_level::text
        from public.bc_coin_accounts a where a.user_id=p_user
        on conflict(user_id,source_key) do nothing;
      end if;
      v_item_id:=case v_level
        when 5 then 'winter_frost_emblem'
        when 10 then 'commander_gold_frame'
        when 15 then 'winter_snow_globe'
        else null
      end;
      if v_item_id is not null and not exists(
        select 1 from public.bc_coin_inventory i where i.user_id=p_user and i.item_id=v_item_id
      ) then
        insert into public.bc_coin_inventory(user_id,item_id,price_paid)
        values(p_user,v_item_id,0);
      end if;
      update public.bc_coin_season_v2_accounts
      set unlocked_levels=array_append(unlocked_levels,v_level),updated_at=clock_timestamp()
      where user_id=p_user;
      v_account.unlocked_levels:=array_append(v_account.unlocked_levels,v_level);
    end if;
  end loop;
end;
$function$;
revoke all on function public.bc_coin_season_award_verified_activity(uuid,text,text) from public,anon,authenticated;

-- Weekly Commander exam is a verified activity even though its reward is a medal, not BCoin.
create or replace function public.bc_coin_season_award_weekly_exam()
returns trigger
language plpgsql
security definer
set search_path to ''
as $function$
begin
  if new.passed and (not old.passed or new.week_start is distinct from old.week_start) then
    perform public.bc_coin_season_award_verified_activity(
      new.user_id,
      'commander_exam',
      'commander-exam:'||new.user_id::text||':'||new.week_start::text
    );
  end if;
  return new;
end;
$function$;
revoke all on function public.bc_coin_season_award_weekly_exam() from public,anon,authenticated;
drop trigger if exists bc_coin_season_weekly_exam_progress on public.bc_commander_weekly_exam_state;
create trigger bc_coin_season_weekly_exam_progress
after update of passed,week_start on public.bc_commander_weekly_exam_state
for each row execute function public.bc_coin_season_award_weekly_exam();



create or replace function public.bc_coin_season_award_from_ledger()
returns trigger
language plpgsql
security definer
set search_path to ''
as $function$
begin
  if new.kind='earn' and new.amount>0 then
    perform public.bc_coin_season_award_verified_activity(new.user_id,new.source,new.source_key);
  end if;
  return new;
end;
$function$;
revoke all on function public.bc_coin_season_award_from_ledger() from public,anon,authenticated;

create or replace function public.bc_coin_award_verified_game(p_user uuid,p_source text,p_source_key text,p_reward integer,p_description text)
returns void
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_account public.bc_coin_accounts%rowtype;
  v_award integer;
begin
  if p_user is null or p_source_key is null or length(p_source_key)<8 then
    raise exception 'Invalid verified game reward identity';
  end if;
  if not (
    (p_source='mini_game' and p_reward in (5,7) and p_source_key like 'arcade-session:%')
    or (p_source='steel_arena' and p_reward=5 and p_source_key like 'steel-run:%')
    or (p_source='tank_duel' and p_reward=5 and p_source_key like 'duel-room:%')
  ) then
    raise exception 'Unapproved BCoin game reward';
  end if;

  insert into public.bc_coin_accounts(user_id) values(p_user) on conflict(user_id) do nothing;
  select * into v_account from public.bc_coin_accounts where user_id=p_user for update;
  if v_account.daily_date<>current_date then
    update public.bc_coin_accounts
    set daily_date=current_date,daily_earned=0,daily_claimed=false,daily_mission_claimed=false,updated_at=clock_timestamp()
    where user_id=p_user returning * into v_account;
  end if;

  insert into public.bc_coin_game_events(user_id,source,source_key,reward_requested)
  values(p_user,p_source,p_source_key,p_reward)
  on conflict(user_id,source_key) do nothing;
  if not found then return; end if;

  -- Activity is independent of the BCoin daily payout cap.
  perform public.bc_coin_season_award_verified_activity(p_user,p_source,p_source_key);

  v_award:=least(p_reward,greatest(0,25-v_account.daily_earned));
  if v_award>0 then
    update public.bc_coin_accounts
    set balance=balance+v_award,lifetime_earned=lifetime_earned+v_award,daily_earned=daily_earned+v_award,updated_at=clock_timestamp()
    where user_id=p_user returning balance into v_account.balance;
    insert into public.bc_coin_ledger(user_id,amount,balance_after,kind,source,source_key,description)
    values(p_user,v_award,v_account.balance,'earn',p_source,p_source_key,p_description)
    on conflict(user_id,source_key) do nothing;
  end if;
  update public.bc_coin_game_events set reward_awarded=v_award
  where user_id=p_user and source_key=p_source_key;
end;
$function$;
