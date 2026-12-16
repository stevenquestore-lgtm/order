-- Add free collectible milestones to the BCOIN CENTRAL season pass.
-- Levels 5, 10 and 15 grant existing catalog items directly to the user's collection.
create or replace function public.bc_coin_season_award_from_ledger()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  v_xp integer;
  v_level integer;
  v_reward integer;
  v_item_id text;
  v_account public.bc_coin_season_accounts%rowtype;
begin
  if new.kind <> 'earn' or new.amount <= 0 or new.source = 'season_pass' then return new; end if;
  v_xp := least(60, new.amount * 2);
  insert into public.bc_coin_season_accounts(user_id) values(new.user_id) on conflict(user_id) do nothing;
  select * into v_account from public.bc_coin_season_accounts where user_id=new.user_id for update;
  if v_account.daily_date <> current_date then
    update public.bc_coin_season_accounts set daily_date=current_date,daily_xp=0
    where user_id=new.user_id returning * into v_account;
  end if;
  v_xp := least(v_xp,greatest(0,300-v_account.daily_xp));
  if v_xp <= 0 then return new; end if;
  update public.bc_coin_season_accounts set xp=least(3000,xp+v_xp),daily_xp=daily_xp+v_xp,updated_at=clock_timestamp()
  where user_id=new.user_id returning * into v_account;
  for v_level in 1..least(30,floor(v_account.xp/100.0)::integer) loop
    if not (v_level = any(v_account.unlocked_levels)) then
      v_reward := public.bc_coin_season_reward_amount(v_level);
      update public.bc_coin_accounts set balance=balance+v_reward,lifetime_earned=lifetime_earned+v_reward,updated_at=clock_timestamp()
      where user_id=new.user_id;
      insert into public.bc_coin_ledger(user_id,amount,balance_after,kind,source,source_key,description)
      select new.user_id,v_reward,a.balance,'earn','season_pass','winter_2027:level:'||v_level::text,
             'Награда сезонного пропуска · уровень '||v_level::text
      from public.bc_coin_accounts a where a.user_id=new.user_id;
      v_item_id := case v_level when 5 then 'winter_frost_emblem' when 10 then 'commander_gold_frame' when 15 then 'winter_snow_globe' else null end;
      if v_item_id is not null and not exists(select 1 from public.bc_coin_inventory i where i.user_id=new.user_id and i.item_id=v_item_id) then
        insert into public.bc_coin_inventory(user_id,item_id,price_paid) values(new.user_id,v_item_id,0);
      end if;
      update public.bc_coin_season_accounts set unlocked_levels=array_append(unlocked_levels,v_level),updated_at=clock_timestamp()
      where user_id=new.user_id;
    end if;
  end loop;
  return new;
end;
$$;
revoke all on function public.bc_coin_season_award_from_ledger() from public, anon, authenticated;

create or replace function public.bc_coin_season_action(p_action text default 'load')
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare v_user uuid:=auth.uid(); v_account public.bc_coin_season_accounts%rowtype; v_balance bigint:=0;
begin
  if v_user is null then raise exception 'Войди в аккаунт, чтобы открыть BCOIN CENTRAL.' using errcode='42501'; end if;
  perform 1 from public.profiles p where p.id=v_user for update;
  if not found then raise exception 'Профиль командира не найден.'; end if;
  if public.bc_user_is_restricted('account_lock') then raise exception 'Аккаунт ограничен.' using errcode='42501'; end if;
  if p_action <> 'load' then raise exception 'Неизвестное действие BCOIN CENTRAL.'; end if;
  insert into public.bc_coin_season_accounts(user_id) values(v_user) on conflict(user_id) do nothing;
  select * into v_account from public.bc_coin_season_accounts where user_id=v_user for update;
  if v_account.daily_date <> current_date then
    update public.bc_coin_season_accounts set daily_date=current_date,daily_xp=0,updated_at=clock_timestamp() where user_id=v_user returning * into v_account;
  end if;
  select coalesce(balance,0) into v_balance from public.bc_coin_accounts where user_id=v_user;
  return jsonb_build_object(
    'seasonKey',v_account.season_key,'xp',v_account.xp,'level',least(30,floor(v_account.xp/100.0)::integer),
    'xpIntoLevel',case when v_account.xp>=3000 then 0 else mod(v_account.xp,100) end,
    'dailyXp',v_account.daily_xp,'dailyXpCap',300,'unlockedLevels',to_jsonb(v_account.unlocked_levels),'balance',v_balance,
    'rewards',(select coalesce(jsonb_agg(jsonb_build_object('level',n,'xpRequired',n*100,'amount',public.bc_coin_season_reward_amount(n),'unlocked',n=any(v_account.unlocked_levels),
      'itemId',case n when 5 then 'winter_frost_emblem' when 10 then 'commander_gold_frame' when 15 then 'winter_snow_globe' else null end,
      'itemTitle',(select c.title from public.bc_coin_catalog c where c.id=case n when 5 then 'winter_frost_emblem' when 10 then 'commander_gold_frame' when 15 then 'winter_snow_globe' else null end)
    ) order by n),'[]'::jsonb) from generate_series(1,30) n)
  );
end;
$$;
revoke all on function public.bc_coin_season_action(text) from public, anon;
grant execute on function public.bc_coin_season_action(text) to authenticated;
