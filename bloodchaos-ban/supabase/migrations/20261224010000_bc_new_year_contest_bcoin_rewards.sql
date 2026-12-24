-- Award the same BSCoin prize to each of the five New Year 2027 winners.
-- The account row lock and unique ledger source key make the payout idempotent.
create or replace function public.bc_new_year_contest_award_bcoin()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid;
  v_balance bigint;
  v_source_key text := 'new-year-2027-place-' || new.place::text;
begin
  select e.user_id
    into v_user
    from public.bc_new_year_contest_entries e
   where e.id = new.entry_id;

  if v_user is null then
    raise exception 'Не найден участник конкурса для начисления приза.';
  end if;

  insert into public.bc_coin_accounts(user_id)
  values (v_user)
  on conflict (user_id) do nothing;

  perform 1
    from public.bc_coin_accounts a
   where a.user_id = v_user
   for update;

  if exists (
    select 1
      from public.bc_coin_ledger l
     where l.user_id = v_user
       and l.source_key = v_source_key
  ) then
    return new;
  end if;

  update public.bc_coin_accounts
     set balance = balance + 7777,
         lifetime_earned = lifetime_earned + 7777,
         updated_at = clock_timestamp()
   where user_id = v_user
   returning balance into v_balance;

  insert into public.bc_coin_ledger(
    user_id, amount, balance_after, kind, source, source_key, description
  )
  values (
    v_user,
    7777,
    v_balance,
    'earn',
    'new_year_contest',
    v_source_key,
    'Приз за ' || new.place::text || ' место в новогоднем конкурсе 2027'
  )
  on conflict (user_id, source_key) do nothing;

  return new;
end;
$$;

revoke all on function public.bc_new_year_contest_award_bcoin() from public, anon, authenticated;

drop trigger if exists bc_new_year_contest_bcoin_reward on public.bc_new_year_contest_winners;
create trigger bc_new_year_contest_bcoin_reward
after insert on public.bc_new_year_contest_winners
for each row
execute function public.bc_new_year_contest_award_bcoin();
