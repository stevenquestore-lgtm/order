-- BCOIN CENTRAL contracts: server-verified daily and weekly objectives.
create table if not exists public.bc_coin_contract_claims (
  user_id uuid not null references auth.users(id) on delete cascade,
  contract_id text not null check (contract_id in ('daily_two_modes','weekly_duel_wins','weekly_steel_ops')),
  period_key date not null,
  reward_amount integer not null check (reward_amount > 0),
  claimed_at timestamptz not null default clock_timestamp(),
  primary key(user_id,contract_id,period_key)
);
alter table public.bc_coin_contract_claims enable row level security;
revoke all on public.bc_coin_contract_claims from public, anon, authenticated;

create or replace function public.bc_coin_contracts_action(p_action text default 'load', p_contract_id text default null)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  v_user uuid:=auth.uid();
  v_action text:=lower(coalesce(p_action,'load'));
  v_today date:=current_date;
  v_week date:=date_trunc('week',current_date)::date;
  v_period date;
  v_contract text;
  v_progress integer;
  v_target integer;
  v_reward integer;
  v_start timestamptz;
  v_end timestamptz;
  v_account public.bc_coin_accounts%rowtype;
  v_items jsonb;
  v_claimed boolean;
begin
  if v_user is null then raise exception 'Войди в аккаунт, чтобы открыть контракты.' using errcode='42501'; end if;
  perform 1 from public.profiles p where p.id=v_user for update;
  if not found then raise exception 'Профиль командира не найден.'; end if;
  if public.bc_user_is_restricted('account_lock') then raise exception 'Аккаунт ограничен.' using errcode='42501'; end if;
  if v_action not in ('load','claim') then raise exception 'Неизвестное действие контрактов.'; end if;
  insert into public.bc_coin_accounts(user_id) values(v_user) on conflict(user_id) do nothing;
  select * into v_account from public.bc_coin_accounts where user_id=v_user for update;

  if v_action='claim' then
    v_contract:=coalesce(p_contract_id,'');
    if v_contract not in ('daily_two_modes','weekly_duel_wins','weekly_steel_ops') then raise exception 'Неизвестный контракт.'; end if;
    if v_contract='daily_two_modes' then
      v_period:=v_today; v_start:=v_today::timestamptz; v_end:=v_start+interval '1 day'; v_target:=2; v_reward:=10;
      select count(distinct s.game)::integer into v_progress from public.bc_arcade_sessions s
      where s.user_id=v_user and s.status='completed' and s.game in ('range','quiz') and s.finished_at>=v_start and s.finished_at<v_end;
    elsif v_contract='weekly_duel_wins' then
      v_period:=v_week; v_start:=v_week::timestamptz; v_end:=v_start+interval '7 days'; v_target:=3; v_reward:=25;
      select count(*)::integer into v_progress from public.duel_rewards d
      join public.duel_rooms room on room.id=d.room_id and room.winner_id=d.user_id and room.status='finished'
      where d.user_id=v_user and d.xp_awarded>0 and d.created_at>=v_start and d.created_at<v_end;
    else
      v_period:=v_week; v_start:=v_week::timestamptz; v_end:=v_start+interval '7 days'; v_target:=5; v_reward:=30;
      select count(*)::integer into v_progress
      from public.bc_steel_rewards r join public.bc_steel_runs s on s.id=r.run_id and s.user_id=r.user_id
      where r.user_id=v_user and s.status='finished'
        and s.elapsed_seconds>=case s.mode when 'capture' then 45 when 'defense' then 90 else 60 end
        and r.created_at>=v_start and r.created_at<v_end;
    end if;
    if v_progress<v_target then raise exception 'Контракт ещё не выполнен.'; end if;
    insert into public.bc_coin_contract_claims(user_id,contract_id,period_key,reward_amount)
    values(v_user,v_contract,v_period,v_reward)
    on conflict(user_id,contract_id,period_key) do nothing;
    if not found then return jsonb_build_object('claimed',false,'reason','already_claimed','state',public.bc_coin_contracts_action('load',null)); end if;
    update public.bc_coin_accounts
    set balance=balance+v_reward,lifetime_earned=lifetime_earned+v_reward,updated_at=clock_timestamp()
    where user_id=v_user returning * into v_account;
    insert into public.bc_coin_ledger(user_id,amount,balance_after,kind,source,source_key,description)
    values(v_user,v_reward,v_account.balance,'earn','contract_reward','contract:'||v_contract||':'||v_period::text,
      case v_contract when 'daily_two_modes' then 'Контракт: боевая смена в тире и викторине'
      when 'weekly_duel_wins' then 'Контракт: 3 победы в танковой дуэли'
      else 'Контракт: 5 операций на Стальной арене' end)
    on conflict(user_id,source_key) do nothing;
    return jsonb_build_object('claimed',true,'contractId',v_contract,'reward',v_reward,'balance',v_account.balance,
      'state',public.bc_coin_contracts_action('load',null));
  end if;

  v_items:='[]'::jsonb;
  v_contract:='daily_two_modes'; v_period:=v_today; v_start:=v_today::timestamptz; v_end:=v_start+interval '1 day'; v_target:=2; v_reward:=10;
  select count(distinct s.game)::integer into v_progress from public.bc_arcade_sessions s
  where s.user_id=v_user and s.status='completed' and s.game in ('range','quiz') and s.finished_at>=v_start and s.finished_at<v_end;
  select exists(select 1 from public.bc_coin_contract_claims c where c.user_id=v_user and c.contract_id=v_contract and c.period_key=v_period) into v_claimed;
  v_items:=v_items||jsonb_build_array(jsonb_build_object('id',v_contract,'title','СМЕНА РЕЖИМОВ','description','Заверши по одной подтверждённой сессии в боевом тире и тактической викторине.','period','Сегодня','progress',least(v_progress,v_target),'target',v_target,'reward',v_reward,'claimed',v_claimed,'available',v_progress>=v_target and not v_claimed));

  v_contract:='weekly_duel_wins'; v_period:=v_week; v_start:=v_week::timestamptz; v_end:=v_start+interval '7 days'; v_target:=3; v_reward:=25;
  select count(*)::integer into v_progress from public.duel_rewards d
  join public.duel_rooms room on room.id=d.room_id and room.winner_id=d.user_id and room.status='finished'
  where d.user_id=v_user and d.xp_awarded>0 and d.created_at>=v_start and d.created_at<v_end;
  select exists(select 1 from public.bc_coin_contract_claims c where c.user_id=v_user and c.contract_id=v_contract and c.period_key=v_period) into v_claimed;
  v_items:=v_items||jsonb_build_array(jsonb_build_object('id',v_contract,'title','ДУЭЛЬНЫЙ ОХОТНИК','description','Получи 3 серверно подтверждённые награды за дуэли.','period','Эта неделя','progress',least(v_progress,v_target),'target',v_target,'reward',v_reward,'claimed',v_claimed,'available',v_progress>=v_target and not v_claimed));

  v_contract:='weekly_steel_ops'; v_period:=v_week; v_start:=v_week::timestamptz; v_end:=v_start+interval '7 days'; v_target:=5; v_reward:=30;
  select count(*)::integer into v_progress from public.bc_steel_rewards r
  join public.bc_steel_runs s on s.id=r.run_id and s.user_id=r.user_id
  where r.user_id=v_user and s.status='finished'
    and s.elapsed_seconds>=case s.mode when 'capture' then 45 when 'defense' then 90 else 60 end
    and r.created_at>=v_start and r.created_at<v_end;
  select exists(select 1 from public.bc_coin_contract_claims c where c.user_id=v_user and c.contract_id=v_contract and c.period_key=v_period) into v_claimed;
  v_items:=v_items||jsonb_build_array(jsonb_build_object('id',v_contract,'title','СТАЛЬНАЯ СМЕНА','description','Заверши 5 проверенных операций на Стальной арене.','period','Эта неделя','progress',least(v_progress,v_target),'target',v_target,'reward',v_reward,'claimed',v_claimed,'available',v_progress>=v_target and not v_claimed));

  return jsonb_build_object('contracts',v_items,'balance',v_account.balance,'weekStarts',v_week,'serverTime',clock_timestamp());
end;
$$;
revoke all on function public.bc_coin_contracts_action(text,text) from public, anon;
grant execute on function public.bc_coin_contracts_action(text,text) to authenticated;
