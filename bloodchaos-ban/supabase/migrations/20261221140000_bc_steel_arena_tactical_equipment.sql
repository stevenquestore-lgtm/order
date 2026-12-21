-- Steel Arena Reforged Stage 4: server-owned tactical equipment loadouts.
-- Accessories are separate from permanent upgrades and modular parts; all existing progress is retained.
begin;

create table if not exists public.bc_steel_equipment_inventory (
  user_id uuid not null references auth.users(id) on delete cascade,
  tank_class text not null check (tank_class in ('medium','scout','heavy','assault','destroyer','artillery')),
  equipment_id text not null check (equipment_id in (
    'targeting_optics','rangefinder','fire_control',
    'turbocharger','adaptive_suspension','steering_gyro',
    'composite_screen','field_repair','fire_suppression'
  )),
  purchased_at timestamptz not null default clock_timestamp(),
  primary key(user_id,tank_class,equipment_id)
);

create table if not exists public.bc_steel_equipment_loadouts (
  user_id uuid not null references auth.users(id) on delete cascade,
  tank_class text not null check (tank_class in ('medium','scout','heavy','assault','destroyer','artillery')),
  slot text not null check (slot in ('targeting','mobility','survival')),
  equipment_id text not null check (equipment_id in (
    'targeting_optics','rangefinder','fire_control',
    'turbocharger','adaptive_suspension','steering_gyro',
    'composite_screen','field_repair','fire_suppression'
  )),
  updated_at timestamptz not null default clock_timestamp(),
  primary key(user_id,tank_class,slot),
  constraint bc_steel_equipment_slot_item_check check (
    (slot='targeting' and equipment_id in ('targeting_optics','rangefinder','fire_control')) or
    (slot='mobility' and equipment_id in ('turbocharger','adaptive_suspension','steering_gyro')) or
    (slot='survival' and equipment_id in ('composite_screen','field_repair','fire_suppression'))
  )
);

create table if not exists public.bc_steel_equipment_requests (
  user_id uuid not null references auth.users(id) on delete cascade,
  request_id uuid not null,
  action text not null check (action in ('purchase','equip')),
  response jsonb,
  created_at timestamptz not null default clock_timestamp(),
  primary key(user_id,request_id)
);

alter table public.bc_steel_equipment_inventory enable row level security;
alter table public.bc_steel_equipment_loadouts enable row level security;
alter table public.bc_steel_equipment_requests enable row level security;
revoke all on public.bc_steel_equipment_inventory,public.bc_steel_equipment_loadouts,public.bc_steel_equipment_requests from public,anon,authenticated;

create or replace function public.bc_steel_equipment_action(
  p_action text,
  p_tank_class text default null,
  p_slot text default null,
  p_equipment text default null,
  p_request_id uuid default null
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $steel_equipment$
declare
  v_user uuid:=auth.uid();
  v_coin public.bc_coin_accounts%rowtype;
  v_account public.bc_steel_accounts%rowtype;
  v_request_action text;
  v_cached jsonb;
  v_cost bigint;
  v_equipment_slot text;
  v_response jsonb;
  v_owned jsonb;
  v_loadout jsonb;
begin
  if v_user is null then raise exception 'Нужно войти в аккаунт.' using errcode='42501'; end if;
  perform 1 from public.profiles p where p.id=v_user for update;
  if not found then raise exception 'Профиль командира не найден.'; end if;
  if public.bc_user_is_restricted('account_lock') then
    raise exception 'Аккаунт ограничен.' using errcode='42501';
  end if;
  if p_action not in ('load','purchase','equip') then
    raise exception 'Неизвестная операция тактического оснащения.';
  end if;
  if p_tank_class is null or p_tank_class not in ('medium','scout','heavy','assault','destroyer','artillery') then
    raise exception 'Неизвестная боевая машина.';
  end if;

  insert into public.bc_coin_accounts(user_id) values(v_user) on conflict(user_id) do nothing;
  select * into v_coin from public.bc_coin_accounts where user_id=v_user for update;
  insert into public.bc_steel_accounts(user_id) values(v_user) on conflict(user_id) do nothing;
  select * into v_account from public.bc_steel_accounts where user_id=v_user for update;
  if not coalesce((v_account.unlocked_classes->>p_tank_class)::boolean,false) then
    raise exception 'Сначала открой эту боевую машину в ангаре.';
  end if;

  if p_action='load' then
    perform public.bc_steel_rate_limit('steel_equipment_load',40,60);
    select coalesce(jsonb_agg(equipment_id order by equipment_id),'[]'::jsonb) into v_owned
    from public.bc_steel_equipment_inventory where user_id=v_user and tank_class=p_tank_class;
    select coalesce(jsonb_object_agg(slot,equipment_id),'{}'::jsonb) into v_loadout
    from public.bc_steel_equipment_loadouts where user_id=v_user and tank_class=p_tank_class;
    return jsonb_build_object('state',jsonb_build_object(
      'balance',v_coin.balance,'tank_class',p_tank_class,
      'owned',v_owned,'loadout',v_loadout
    ));
  end if;

  if p_request_id is null then raise exception 'Не передан идентификатор операции оснащения.'; end if;
  if p_slot is null or p_slot not in ('targeting','mobility','survival') then
    raise exception 'Неизвестный слот оборудования.';
  end if;
  if p_equipment is null then raise exception 'Не выбрано оборудование.'; end if;
  v_equipment_slot:=case
    when p_equipment in ('targeting_optics','rangefinder','fire_control') then 'targeting'
    when p_equipment in ('turbocharger','adaptive_suspension','steering_gyro') then 'mobility'
    when p_equipment in ('composite_screen','field_repair','fire_suppression') then 'survival'
    else null end;
  if v_equipment_slot is null or v_equipment_slot<>p_slot then
    raise exception 'Оборудование не подходит к выбранному слоту.';
  end if;

  insert into public.bc_steel_equipment_requests(user_id,request_id,action)
  values(v_user,p_request_id,p_action) on conflict(user_id,request_id) do nothing;
  select action,response into v_request_action,v_cached
  from public.bc_steel_equipment_requests
  where user_id=v_user and request_id=p_request_id for update;
  if v_request_action<>p_action then
    raise exception 'Идентификатор уже использован для другой операции оснащения.';
  end if;
  if v_cached is not null then return v_cached; end if;

  if p_action='purchase' then
    v_cost:=case p_equipment
      when 'targeting_optics' then 650 when 'rangefinder' then 900 when 'fire_control' then 1200
      when 'turbocharger' then 700 when 'adaptive_suspension' then 950 when 'steering_gyro' then 1100
      when 'composite_screen' then 750 when 'field_repair' then 1000 when 'fire_suppression' then 850
      else null end;
    if v_cost is null then raise exception 'Цена оборудования не определена.'; end if;
    if exists(select 1 from public.bc_steel_equipment_inventory
      where user_id=v_user and tank_class=p_tank_class and equipment_id=p_equipment) then
      v_response:=jsonb_build_object('purchased',true,'already_owned',true,'cost',0,
        'state',jsonb_build_object('balance',v_coin.balance));
    else
      if v_coin.balance<v_cost then raise exception 'Недостаточно BCoin для покупки оборудования.'; end if;
      perform public.bc_steel_rate_limit('steel_equipment_purchase',25,3600);
      update public.bc_coin_accounts set balance=balance-v_cost,
        lifetime_spent=lifetime_spent+v_cost,updated_at=clock_timestamp()
      where user_id=v_user returning * into v_coin;
      insert into public.bc_coin_ledger(user_id,amount,balance_after,kind,source,source_key,description)
      values(v_user,-v_cost,v_coin.balance,'spend','steel_equipment',
        'steel-equipment:'||p_request_id::text,
        'Покупка тактического оборудования Steel Arena: '||p_tank_class||' · '||p_equipment);
      insert into public.bc_steel_equipment_inventory(user_id,tank_class,equipment_id)
      values(v_user,p_tank_class,p_equipment);
      v_response:=jsonb_build_object('purchased',true,'already_owned',false,'cost',v_cost,
        'state',jsonb_build_object('balance',v_coin.balance));
    end if;
  else
    if not exists(select 1 from public.bc_steel_equipment_inventory
      where user_id=v_user and tank_class=p_tank_class and equipment_id=p_equipment) then
      raise exception 'Сначала приобрети это оборудование для выбранного танка.';
    end if;
    perform public.bc_steel_rate_limit('steel_equipment_equip',60,3600);
    insert into public.bc_steel_equipment_loadouts(user_id,tank_class,slot,equipment_id)
    values(v_user,p_tank_class,p_slot,p_equipment)
    on conflict(user_id,tank_class,slot) do update
      set equipment_id=excluded.equipment_id,updated_at=clock_timestamp();
    v_response:=jsonb_build_object('equipped',true,'tank_class',p_tank_class,
      'slot',p_slot,'equipment',p_equipment,'state',jsonb_build_object('balance',v_coin.balance));
  end if;

  update public.bc_steel_equipment_requests set response=v_response
  where user_id=v_user and request_id=p_request_id;
  return v_response;
end;
$steel_equipment$;

revoke all on function public.bc_steel_equipment_action(text,text,text,text,uuid) from public,anon,authenticated;
grant execute on function public.bc_steel_equipment_action(text,text,text,text,uuid) to authenticated;

commit;
