-- BLOODCHAOS BC ECONOMY 2.0
-- Keep old season records readable without exposing or mutating XP progression.
create or replace function public.bc_coin_season_action(p_action text default 'load')
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_user uuid:=auth.uid();
  v_account public.bc_coin_season_accounts%rowtype;
  v_balance bigint:=0;
begin
  if v_user is null then raise exception 'Войди в аккаунт, чтобы открыть BCOIN CENTRAL.' using errcode='42501'; end if;
  perform 1 from public.profiles p where p.id=v_user for update;
  if not found then raise exception 'Профиль командира не найден.'; end if;
  if public.bc_user_is_restricted('account_lock') then raise exception 'Аккаунт ограничен.' using errcode='42501'; end if;
  if p_action is distinct from 'load' then raise exception 'Старая сезонная система доступна только для чтения.'; end if;
  select * into v_account from public.bc_coin_season_accounts where user_id=v_user;
  select coalesce((select balance from public.bc_coin_accounts where user_id=v_user),0) into v_balance;
  return jsonb_build_object(
    'archived',true,
    'seasonKey',coalesce(v_account.season_key,''),
    'unlockedLevels',to_jsonb(coalesce(v_account.unlocked_levels,'{}'::integer[])),
    'balance',v_balance,
    'rewards',(select coalesce(jsonb_agg(jsonb_build_object(
      'level',n,'amount',public.bc_coin_season_reward_amount(n),
      'unlocked',n=any(coalesce(v_account.unlocked_levels,'{}'::integer[])),
      'itemId',case n when 5 then 'winter_frost_emblem' when 10 then 'commander_gold_frame' when 15 then 'winter_snow_globe' else null end,
      'itemTitle',(select c.title from public.bc_coin_catalog c where c.id=case n when 5 then 'winter_frost_emblem' when 10 then 'commander_gold_frame' when 15 then 'winter_snow_globe' else null end)
    ) order by n),'[]'::jsonb) from generate_series(1,30) n)
  );
end;
$function$;
revoke all on function public.bc_coin_season_action(text) from public,anon;
grant execute on function public.bc_coin_season_action(text) to authenticated;

create or replace function public.bc_season_action(p_action text,p_payload jsonb default '{}'::jsonb)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_user uuid:=auth.uid();
  v_account public.bc_season_accounts%rowtype;
begin
  if v_user is null then raise exception 'Нужно войти в аккаунт.' using errcode='42501'; end if;
  perform 1 from public.profiles p where p.id=v_user for update;
  if not found then raise exception 'Профиль командира не найден.'; end if;
  if public.bc_user_is_restricted('account_lock') then raise exception 'Аккаунт ограничен.' using errcode='42501'; end if;
  if p_action is null or p_action not in ('load','daily_login') then raise exception 'Старая система BLOOD PASS выведена из игры.'; end if;
  if p_payload is null or jsonb_typeof(p_payload)<>'object' then raise exception 'Некорректные данные архивного пропуска.'; end if;
  select * into v_account from public.bc_season_accounts where user_id=v_user;
  return jsonb_build_object(
    'archived',true,
    'lastVisit',coalesce(to_char(v_account.last_visit_date,'YYYY-MM-DD'),''),
    'visits',coalesce(v_account.visits,0),
    'day',coalesce(to_char(v_account.task_day,'YYYY-MM-DD'),''),
    'daily',coalesce(v_account.daily_tasks,'{}'::jsonb),
    'unlocked',coalesce(to_jsonb(v_account.unlocked),'[]'::jsonb)
  );
end;
$function$;
revoke all on function public.bc_season_action(text,jsonb) from public,anon;
grant execute on function public.bc_season_action(text,jsonb) to authenticated;
