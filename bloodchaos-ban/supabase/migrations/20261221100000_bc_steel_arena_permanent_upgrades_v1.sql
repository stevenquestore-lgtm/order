-- STEEL ARENA 2.0: persistent, server-owned tank upgrades paid with BCoin.
create table if not exists public.bc_steel_upgrades (
  user_id uuid primary key references auth.users(id) on delete cascade,
  levels jsonb not null default '{"armor":0,"engine":0,"cannon":0,"reload":0,"special":0}'::jsonb
    check (jsonb_typeof(levels)='object'),
  updated_at timestamptz not null default clock_timestamp()
);
create table if not exists public.bc_steel_upgrade_requests (
  user_id uuid not null references auth.users(id) on delete cascade,
  request_id uuid not null,
  action text not null check (action in ('purchase')),
  response jsonb,
  created_at timestamptz not null default clock_timestamp(),
  primary key(user_id,request_id)
);
alter table public.bc_steel_upgrades enable row level security;
alter table public.bc_steel_upgrade_requests enable row level security;
revoke all on public.bc_steel_upgrades,public.bc_steel_upgrade_requests from public,anon,authenticated;

create or replace function public.bc_steel_upgrade_action(
  p_action text,
  p_upgrade text default null,
  p_request_id uuid default null
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $steel_upgrade$
declare
  v_user uuid:=auth.uid();
  v_coin public.bc_coin_accounts%rowtype;
  v_upgrade public.bc_steel_upgrades%rowtype;
  v_request_action text;
  v_cached jsonb;
  v_level integer;
  v_base_cost bigint;
  v_cost bigint;
  v_response jsonb;
begin
  if v_user is null then raise exception 'Нужно войти в аккаунт.' using errcode='42501'; end if;
  perform 1 from public.profiles p where p.id=v_user for update;
  if not found then raise exception 'Профиль командира не найден.'; end if;
  if public.bc_user_is_restricted('account_lock') then
    raise exception 'Аккаунт ограничен.' using errcode='42501';
  end if;

  insert into public.bc_coin_accounts(user_id) values(v_user) on conflict(user_id) do nothing;
  select * into v_coin from public.bc_coin_accounts where user_id=v_user for update;
  insert into public.bc_steel_upgrades(user_id) values(v_user) on conflict(user_id) do nothing;
  select * into v_upgrade from public.bc_steel_upgrades where user_id=v_user for update;

  if p_action='load' then
    return jsonb_build_object('state',jsonb_build_object(
      'balance',v_coin.balance,'levels',v_upgrade.levels
    ));
  end if;
  if p_action<>'purchase' then raise exception 'Неизвестное действие мастерской Steel Arena.'; end if;
  if p_upgrade is null or p_upgrade not in ('armor','engine','cannon','reload','special') then
    raise exception 'Неизвестная ветка улучшения.';
  end if;
  if p_request_id is null then raise exception 'Не передан идентификатор покупки.'; end if;

  insert into public.bc_steel_upgrade_requests(user_id,request_id,action)
  values(v_user,p_request_id,p_action) on conflict(user_id,request_id) do nothing;
  select action,response into v_request_action,v_cached
  from public.bc_steel_upgrade_requests
  where user_id=v_user and request_id=p_request_id for update;
  if v_request_action<>p_action then
    raise exception 'Идентификатор уже использован для другого действия мастерской.';
  end if;
  if v_cached is not null then return v_cached; end if;

  v_level:=coalesce((v_upgrade.levels->>p_upgrade)::integer,0);
  if v_level<0 or v_level>=10 then raise exception 'Эта ветка уже улучшена до максимального уровня.'; end if;
  v_base_cost:=case p_upgrade
    when 'armor' then 140
    when 'engine' then 140
    when 'cannon' then 180
    when 'reload' then 180
    when 'special' then 220
  end;
  v_cost:=v_base_cost*(v_level+1);
  if v_coin.balance<v_cost then raise exception 'Недостаточно BCoin для этого улучшения.'; end if;
  perform public.bc_steel_rate_limit('steel_upgrade_purchase',20,3600);

  update public.bc_coin_accounts
  set balance=balance-v_cost,lifetime_spent=lifetime_spent+v_cost,updated_at=clock_timestamp()
  where user_id=v_user returning * into v_coin;
  insert into public.bc_coin_ledger(user_id,amount,balance_after,kind,source,source_key,description)
  values(
    v_user,-v_cost,v_coin.balance,'spend','steel_workshop',
    'steel-upgrade:'||p_request_id::text,
    'Постоянное улучшение Steel Arena: '||p_upgrade||' · уровень '||(v_level+1)
  );
  update public.bc_steel_upgrades
  set levels=jsonb_set(levels,array[p_upgrade],to_jsonb(v_level+1),true),
      updated_at=clock_timestamp()
  where user_id=v_user returning * into v_upgrade;

  v_response:=jsonb_build_object('purchased',true,'upgrade',p_upgrade,'level',v_level+1,
    'cost',v_cost,'state',jsonb_build_object('balance',v_coin.balance,'levels',v_upgrade.levels));
  update public.bc_steel_upgrade_requests set response=v_response
  where user_id=v_user and request_id=p_request_id;
  return v_response;
end;
$steel_upgrade$;

revoke all on function public.bc_steel_upgrade_action(text,text,uuid) from public,anon,authenticated;
grant execute on function public.bc_steel_upgrade_action(text,text,uuid) to authenticated;
