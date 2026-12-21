-- Steel Arena Reforged Stage 8: persistent cosmetic collection.
-- Cosmetic ownership/equipment is isolated from vehicles, upgrades, modules and tactical equipment.
begin;

create table if not exists public.bc_steel_cosmetic_inventory (
  user_id uuid not null references auth.users(id) on delete cascade,
  item_id text not null check (item_id in (
    'emblem_wolf','emblem_skull','emblem_frost',
    'trophy_pennant','trophy_snowglobe','trophy_crystal',
    'trim_gold','trim_winter_lights','trim_crimson'
  )),
  purchased_at timestamptz not null default clock_timestamp(),
  primary key(user_id,item_id)
);

create table if not exists public.bc_steel_cosmetic_loadouts (
  user_id uuid not null references auth.users(id) on delete cascade,
  slot text not null check (slot in ('emblem','trophy','trim')),
  item_id text not null check (item_id in (
    'emblem_wolf','emblem_skull','emblem_frost',
    'trophy_pennant','trophy_snowglobe','trophy_crystal',
    'trim_gold','trim_winter_lights','trim_crimson'
  )),
  updated_at timestamptz not null default clock_timestamp(),
  primary key(user_id,slot),
  constraint bc_steel_cosmetic_slot_item_check check (
    (slot='emblem' and item_id in ('emblem_wolf','emblem_skull','emblem_frost')) or
    (slot='trophy' and item_id in ('trophy_pennant','trophy_snowglobe','trophy_crystal')) or
    (slot='trim' and item_id in ('trim_gold','trim_winter_lights','trim_crimson'))
  )
);

create table if not exists public.bc_steel_cosmetic_requests (
  user_id uuid not null references auth.users(id) on delete cascade,
  request_id uuid not null,
  action text not null check (action in ('purchase','equip')),
  response jsonb,
  created_at timestamptz not null default clock_timestamp(),
  primary key(user_id,request_id)
);

alter table public.bc_steel_cosmetic_inventory enable row level security;
alter table public.bc_steel_cosmetic_loadouts enable row level security;
alter table public.bc_steel_cosmetic_requests enable row level security;
revoke all on public.bc_steel_cosmetic_inventory,public.bc_steel_cosmetic_loadouts,public.bc_steel_cosmetic_requests from public,anon,authenticated;

create or replace function public.bc_steel_cosmetic_action(
  p_action text,
  p_slot text default null,
  p_item text default null,
  p_request_id uuid default null
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $steel_cosmetic$
declare
  v_user uuid:=auth.uid();
  v_coin public.bc_coin_accounts%rowtype;
  v_request_action text;
  v_cached jsonb;
  v_slot text;
  v_cost bigint;
  v_owned jsonb;
  v_equipped jsonb;
  v_response jsonb;
begin
  if v_user is null then raise exception 'Нужно войти в аккаунт.' using errcode='42501'; end if;
  perform 1 from public.profiles p where p.id=v_user for update;
  if not found then raise exception 'Профиль командира не найден.'; end if;
  if public.bc_user_is_restricted('account_lock') then
    raise exception 'Аккаунт ограничен.' using errcode='42501';
  end if;
  if p_action not in ('load','purchase','equip') then
    raise exception 'Неизвестная операция коллекции Steel Arena.';
  end if;

  insert into public.bc_coin_accounts(user_id) values(v_user) on conflict(user_id) do nothing;
  select * into v_coin from public.bc_coin_accounts where user_id=v_user for update;

  if p_action='load' then
    perform public.bc_steel_rate_limit('steel_cosmetic_load',40,60);
    select coalesce(jsonb_agg(item_id order by item_id),'[]'::jsonb) into v_owned
      from public.bc_steel_cosmetic_inventory where user_id=v_user;
    select coalesce(jsonb_object_agg(slot,item_id),'{}'::jsonb) into v_equipped
      from public.bc_steel_cosmetic_loadouts where user_id=v_user;
    return jsonb_build_object('state',jsonb_build_object(
      'balance',v_coin.balance,'owned',v_owned,'equipped',v_equipped
    ));
  end if;

  if p_request_id is null then raise exception 'Не передан идентификатор операции коллекции.'; end if;
  if p_item is null then raise exception 'Не выбран предмет коллекции.'; end if;
  v_slot:=case
    when p_item in ('emblem_wolf','emblem_skull','emblem_frost') then 'emblem'
    when p_item in ('trophy_pennant','trophy_snowglobe','trophy_crystal') then 'trophy'
    when p_item in ('trim_gold','trim_winter_lights','trim_crimson') then 'trim'
    else null end;
  if v_slot is null or p_slot is distinct from v_slot then
    raise exception 'Предмет не подходит к выбранному слоту коллекции.';
  end if;

  insert into public.bc_steel_cosmetic_requests(user_id,request_id,action)
  values(v_user,p_request_id,p_action) on conflict(user_id,request_id) do nothing;
  select action,response into v_request_action,v_cached
    from public.bc_steel_cosmetic_requests
    where user_id=v_user and request_id=p_request_id for update;
  if v_request_action<>p_action then
    raise exception 'Идентификатор уже использован для другой операции коллекции.';
  end if;
  if v_cached is not null then return v_cached; end if;

  if p_action='purchase' then
    v_cost:=case p_item
      when 'emblem_wolf' then 450 when 'emblem_skull' then 550 when 'emblem_frost' then 600
      when 'trophy_pennant' then 700 when 'trophy_snowglobe' then 800 when 'trophy_crystal' then 900
      when 'trim_gold' then 650 when 'trim_winter_lights' then 850 when 'trim_crimson' then 600
      else null end;
    if v_cost is null then raise exception 'Цена предмета коллекции не определена.'; end if;
    if exists(select 1 from public.bc_steel_cosmetic_inventory
      where user_id=v_user and item_id=p_item) then
      v_response:=jsonb_build_object('purchased',true,'already_owned',true,'cost',0);
    else
      if v_coin.balance<v_cost then raise exception 'Недостаточно BCoin для покупки предмета коллекции.'; end if;
      perform public.bc_steel_rate_limit('steel_cosmetic_purchase',20,3600);
      update public.bc_coin_accounts set balance=balance-v_cost,
        lifetime_spent=lifetime_spent+v_cost,updated_at=clock_timestamp()
        where user_id=v_user returning * into v_coin;
      insert into public.bc_coin_ledger(user_id,amount,balance_after,kind,source,source_key,description)
      values(v_user,-v_cost,v_coin.balance,'spend','steel_cosmetic',
        'steel-cosmetic:'||p_request_id::text,
        'Покупка косметики Steel Arena: '||p_item);
      insert into public.bc_steel_cosmetic_inventory(user_id,item_id) values(v_user,p_item);
      v_response:=jsonb_build_object('purchased',true,'already_owned',false,'cost',v_cost);
    end if;
  else
    if not exists(select 1 from public.bc_steel_cosmetic_inventory
      where user_id=v_user and item_id=p_item) then
      raise exception 'Сначала приобрети этот предмет коллекции.';
    end if;
    perform public.bc_steel_rate_limit('steel_cosmetic_equip',30,3600);
    insert into public.bc_steel_cosmetic_loadouts(user_id,slot,item_id,updated_at)
      values(v_user,v_slot,p_item,clock_timestamp())
      on conflict(user_id,slot) do update set item_id=excluded.item_id,updated_at=excluded.updated_at;
    v_response:=jsonb_build_object('equipped',true,'slot',v_slot,'item',p_item);
  end if;

  select coalesce(jsonb_agg(item_id order by item_id),'[]'::jsonb) into v_owned
    from public.bc_steel_cosmetic_inventory where user_id=v_user;
  select coalesce(jsonb_object_agg(slot,item_id),'{}'::jsonb) into v_equipped
    from public.bc_steel_cosmetic_loadouts where user_id=v_user;
  select * into v_coin from public.bc_coin_accounts where user_id=v_user;
  v_response:=v_response||jsonb_build_object('state',jsonb_build_object(
    'balance',v_coin.balance,'owned',v_owned,'equipped',v_equipped
  ));
  update public.bc_steel_cosmetic_requests set response=v_response
    where user_id=v_user and request_id=p_request_id;
  return v_response;
end;
$steel_cosmetic$;

revoke all on function public.bc_steel_cosmetic_action(text,text,text,uuid) from public,anon,authenticated;
grant execute on function public.bc_steel_cosmetic_action(text,text,text,uuid) to authenticated;
commit;
