-- Award BCoin for additional server-verified game modes.
-- All rewards are idempotent and share the existing 25 BC daily game cap.

create table if not exists public.bc_coin_game_events (
  user_id uuid not null references auth.users(id) on delete cascade,
  source text not null check (source in ('mini_game','steel_arena','tank_duel')),
  source_key text not null,
  reward_requested integer not null check (reward_requested between 1 and 10),
  reward_awarded integer not null default 0 check (reward_awarded between 0 and 10),
  created_at timestamptz not null default clock_timestamp(),
  primary key (user_id, source_key)
);
alter table public.bc_coin_game_events enable row level security;
revoke all on public.bc_coin_game_events from public, anon, authenticated;

create or replace function public.bc_coin_award_verified_game(
  p_user uuid,
  p_source text,
  p_source_key text,
  p_reward integer,
  p_description text
)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_account public.bc_coin_accounts%rowtype;
  v_award integer;
begin
  if p_user is null or p_source_key is null or length(p_source_key) < 8 then
    raise exception 'Invalid verified game reward identity';
  end if;
  if not (
    (p_source = 'mini_game' and p_reward in (5,7) and p_source_key like 'arcade-session:%')
    or (p_source = 'steel_arena' and p_reward = 5 and p_source_key like 'steel-run:%')
    or (p_source = 'tank_duel' and p_reward = 5 and p_source_key like 'duel-room:%')
  ) then
    raise exception 'Unapproved BCoin game reward';
  end if;

  insert into public.bc_coin_accounts(user_id)
  values (p_user)
  on conflict (user_id) do nothing;

  select * into v_account
  from public.bc_coin_accounts
  where user_id = p_user
  for update;

  if v_account.daily_date <> current_date then
    update public.bc_coin_accounts
    set daily_date = current_date,
        daily_earned = 0,
        daily_claimed = false,
        daily_mission_claimed = false,
        updated_at = clock_timestamp()
    where user_id = p_user
    returning * into v_account;
  end if;

  insert into public.bc_coin_game_events(user_id,source,source_key,reward_requested)
  values (p_user,p_source,p_source_key,p_reward)
  on conflict (user_id,source_key) do nothing;

  if not found then
    return;
  end if;

  v_award := least(p_reward, greatest(0, 25 - v_account.daily_earned));

  if v_award > 0 then
    update public.bc_coin_accounts
    set balance = balance + v_award,
        lifetime_earned = lifetime_earned + v_award,
        daily_earned = daily_earned + v_award,
        updated_at = clock_timestamp()
    where user_id = p_user
    returning balance into v_account.balance;

    insert into public.bc_coin_ledger(user_id,amount,balance_after,kind,source,source_key,description)
    values (p_user,v_award,v_account.balance,'earn',p_source,p_source_key,p_description)
    on conflict (user_id,source_key) do nothing;
  end if;

  update public.bc_coin_game_events
  set reward_awarded = v_award
  where user_id = p_user and source_key = p_source_key;
end;
$function$;

revoke all on function public.bc_coin_award_verified_game(uuid,text,text,integer,text)
from public, anon, authenticated;

create or replace function public.bc_coin_award_arcade()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_reward integer;
  v_daily_sessions integer := 0;
  v_account public.bc_coin_accounts%rowtype;
  v_balance bigint;
begin
  if old.status is distinct from new.status and new.status = 'completed' then
    v_reward := case new.game when 'range' then 5 when 'quiz' then 7 else 0 end;

    if v_reward > 0 then
      perform public.bc_coin_award_verified_game(
        new.user_id,
        'mini_game',
        'arcade-session:' || new.id::text,
        v_reward,
        case new.game when 'range' then 'Завершение боевого тира' else 'Завершение тактической викторины' end
      );
    end if;

    select coalesce(a.daily_sessions,0)
    into v_daily_sessions
    from public.bc_arcade_accounts a
    where a.user_id = new.user_id and a.daily_date = current_date;

    insert into public.bc_coin_accounts(user_id)
    values (new.user_id)
    on conflict (user_id) do nothing;

    select * into v_account
    from public.bc_coin_accounts
    where user_id = new.user_id
    for update;

    if v_account.daily_date <> current_date then
      update public.bc_coin_accounts
      set daily_date = current_date,
          daily_earned = 0,
          daily_claimed = false,
          daily_mission_claimed = false,
          updated_at = clock_timestamp()
      where user_id = new.user_id
      returning * into v_account;
    end if;

    if coalesce(v_daily_sessions,0) >= 3 and not v_account.daily_mission_claimed then
      update public.bc_coin_accounts
      set balance = balance + 15,
          lifetime_earned = lifetime_earned + 15,
          daily_mission_claimed = true,
          updated_at = clock_timestamp()
      where user_id = new.user_id
      returning balance into v_balance;

      insert into public.bc_coin_ledger(user_id,amount,balance_after,kind,source,source_key,description)
      values (new.user_id,15,v_balance,'earn','daily_mission','mission:three-games:' || current_date::text,
              'Ежедневное задание: 3 мини-игры')
      on conflict (user_id,source_key) do nothing;
    end if;
  end if;
  return new;
end;
$function$;

revoke all on function public.bc_coin_award_arcade() from public, anon, authenticated;
drop trigger if exists bc_coin_arcade_reward on public.bc_arcade_sessions;
create trigger bc_coin_arcade_reward
after update of status on public.bc_arcade_sessions
for each row
when (old.status is distinct from new.status and new.status = 'completed')
execute function public.bc_coin_award_arcade();

create or replace function public.bc_coin_award_steel_arena()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_run public.bc_steel_runs%rowtype;
  v_min_seconds integer;
begin
  select * into v_run
  from public.bc_steel_runs
  where id = new.run_id and user_id = new.user_id;

  if not found or v_run.status <> 'finished' then
    return new;
  end if;

  v_min_seconds := case v_run.mode
    when 'capture' then 45
    when 'defense' then 90
    else 60
  end;

  if v_run.elapsed_seconds >= v_min_seconds then
    perform public.bc_coin_award_verified_game(
      new.user_id,
      'steel_arena',
      'steel-run:' || new.run_id::text,
      5,
      'Завершение операции: Стальная арена'
    );
  end if;

  return new;
end;
$function$;

revoke all on function public.bc_coin_award_steel_arena() from public, anon, authenticated;
drop trigger if exists bc_coin_steel_arena_reward on public.bc_steel_rewards;
create trigger bc_coin_steel_arena_reward
after insert on public.bc_steel_rewards
for each row
execute function public.bc_coin_award_steel_arena();

create or replace function public.bc_coin_award_tank_duel()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if new.xp_awarded > 0 then
    perform public.bc_coin_award_verified_game(
      new.user_id,
      'tank_duel',
      'duel-room:' || new.room_id::text,
      5,
      'Завершение серверной танковой дуэли'
    );
  end if;
  return new;
end;
$function$;

revoke all on function public.bc_coin_award_tank_duel() from public, anon, authenticated;
drop trigger if exists bc_coin_duel_reward on public.duel_rewards;
create trigger bc_coin_duel_reward
after insert on public.duel_rewards
for each row
execute function public.bc_coin_award_tank_duel();
