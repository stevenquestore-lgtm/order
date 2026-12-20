-- BLOODCHAOS BC ECONOMY 2.0
-- Hikari Winter Arcade awards one small, server-authoritative BCoin claim per day.
create or replace function public.bc_snowball_reward_action()
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_user uuid:=auth.uid();
  v_account public.bc_coin_accounts%rowtype;
  v_key text:='snowball-daily:'||current_date::text;
  v_reward integer:=5;
begin
  if v_user is null then raise exception 'Войди в аккаунт, чтобы получить награду.' using errcode='42501'; end if;
  if public.bc_user_is_restricted('account_lock') then raise exception 'Аккаунт ограничен.' using errcode='42501'; end if;
  perform 1 from public.profiles where id=v_user for update;
  if not found then raise exception 'Профиль пользователя не найден.'; end if;
  insert into public.bc_coin_accounts(user_id) values(v_user) on conflict(user_id) do nothing;
  select * into v_account from public.bc_coin_accounts where user_id=v_user for update;
  if exists(select 1 from public.bc_coin_ledger where user_id=v_user and source_key=v_key) then
    return jsonb_build_object('rewardBC',0,'alreadyClaimed',true,'balance',v_account.balance);
  end if;
  update public.bc_coin_accounts
  set balance=balance+v_reward,lifetime_earned=lifetime_earned+v_reward,
      daily_earned=case when daily_date=current_date then daily_earned+v_reward else v_reward end,
      daily_date=current_date,updated_at=clock_timestamp()
  where user_id=v_user returning * into v_account;
  insert into public.bc_coin_ledger(user_id,amount,balance_after,kind,source,source_key,description)
  values(v_user,v_reward,v_account.balance,'earn','hikari_snowball',v_key,'Hikari Winter Arcade — daily reward')
  on conflict(user_id,source_key) do nothing;
  return jsonb_build_object('rewardBC',v_reward,'alreadyClaimed',false,'balance',v_account.balance);
end;
$function$;

revoke all on function public.bc_snowball_reward_action() from public, anon;
grant execute on function public.bc_snowball_reward_action() to authenticated;
