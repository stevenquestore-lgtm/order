-- WINTER WONDER 2.2: one-time completion reward and secret three-character scene.
create table if not exists public.bc_winter_wonder_completion_rewards (
  user_id uuid primary key references auth.users(id) on delete cascade,
  reward_amount integer not null default 500 check (reward_amount = 500),
  awarded_at timestamptz not null default clock_timestamp(),
  scene_seen_at timestamptz
);
alter table public.bc_winter_wonder_completion_rewards enable row level security;
revoke all on public.bc_winter_wonder_completion_rewards from public, anon, authenticated;

create or replace function public.bc_winter_wonder_award_completion()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_total integer;
  v_inserted_user uuid;
  v_account public.bc_coin_accounts%rowtype;
begin
  select count(*) into v_total from public.bc_winter_wonder_box_catalog;
  if (select count(*) from public.bc_winter_wonder_box_collection where user_id = new.user_id) < v_total then
    return new;
  end if;

  insert into public.bc_winter_wonder_completion_rewards(user_id, reward_amount)
  values (new.user_id, 500)
  on conflict (user_id) do nothing
  returning user_id into v_inserted_user;

  if v_inserted_user is not null then
    update public.bc_coin_accounts
      set balance = balance + 500,
          lifetime_earned = lifetime_earned + 500,
          updated_at = clock_timestamp()
      where user_id = new.user_id
      returning * into v_account;

    if not found then
      raise exception 'Не найден счёт BCoin для награды за коллекцию.';
    end if;

    insert into public.bc_coin_ledger(user_id, amount, balance_after, kind, source, source_key, description)
    values (
      new.user_id, 500, v_account.balance, 'earn', 'winter_wonder',
      'winter-wonder-completion:' || new.user_id::text,
      'WINTER WONDER 2.2: полная коллекция из 10 коробок'
    );
  end if;
  return new;
end;
$$;
revoke all on function public.bc_winter_wonder_award_completion() from public, anon, authenticated;

drop trigger if exists bc_winter_wonder_completion_award on public.bc_winter_wonder_box_collection;
create trigger bc_winter_wonder_completion_award
after insert on public.bc_winter_wonder_box_collection
for each row execute function public.bc_winter_wonder_award_completion();

create or replace function public.bc_winter_wonder_completion_action(
  p_action text default 'load'
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_action text := lower(coalesce(p_action, 'load'));
  v_count integer;
  v_total integer;
  v_reward public.bc_winter_wonder_completion_rewards%rowtype;
begin
  if v_user is null then
    raise exception 'Войди в аккаунт, чтобы открыть секретный финал.' using errcode = '42501';
  end if;
  perform 1 from public.profiles p where p.id = v_user for update;
  if not found then raise exception 'Профиль командира не найден.'; end if;
  if public.bc_user_is_restricted('account_lock') then
    raise exception 'Аккаунт ограничен.' using errcode = '42501';
  end if;

  select count(*) into v_count
  from public.bc_winter_wonder_box_collection
  where user_id = v_user;
  select count(*) into v_total from public.bc_winter_wonder_box_catalog;

  if v_action = 'scene_seen' then
    if v_count < v_total then
      raise exception 'Секретная сцена откроется после сбора всех коробок.';
    end if;
    update public.bc_winter_wonder_completion_rewards
      set scene_seen_at = coalesce(scene_seen_at, clock_timestamp())
      where user_id = v_user;
  elsif v_action <> 'load' then
    raise exception 'Неизвестное действие финала WINTER WONDER.';
  end if;

  select * into v_reward
  from public.bc_winter_wonder_completion_rewards
  where user_id = v_user;

  return jsonb_build_object(
    'completed', v_count >= v_total,
    'boxCount', v_count,
    'boxTotal', v_total,
    'rewardClaimed', v_reward.user_id is not null,
    'rewardAmount', coalesce(v_reward.reward_amount, 500),
    'awardedAt', v_reward.awarded_at,
    'sceneSeen', v_reward.scene_seen_at is not null,
    'sceneSeenAt', v_reward.scene_seen_at
  );
end;
$$;
revoke all on function public.bc_winter_wonder_completion_action(text) from public, anon;
grant execute on function public.bc_winter_wonder_completion_action(text) to authenticated;
