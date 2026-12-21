-- Steel Arena Reforged Stage 3: server-owned modular vehicle loadouts.
-- Separate from permanent upgrades; existing BCoin, upgrades, vehicles and run history remain untouched.
begin;

create table if not exists public.bc_steel_module_inventory (
  user_id uuid not null references auth.users(id) on delete cascade,
  tank_class text not null check (tank_class in ('medium','scout','heavy','assault','destroyer','artillery')),
  module_id text not null check (module_id in (
    'weapon_mk2','weapon_mk3','weapon_mk4',
    'turret_mk2','turret_mk3','turret_mk4',
    'engine_mk2','engine_mk3','engine_mk4',
    'armor_mk2','armor_mk3','armor_mk4',
    'tracks_mk2','tracks_mk3','tracks_mk4'
  )),
  purchased_at timestamptz not null default clock_timestamp(),
  primary key(user_id,tank_class,module_id)
);
create table if not exists public.bc_steel_module_loadouts (
  user_id uuid not null references auth.users(id) on delete cascade,
  tank_class text not null check (tank_class in ('medium','scout','heavy','assault','destroyer','artillery')),
  slot text not null check (slot in ('weapon','turret','engine','armor','tracks')),
  module_id text not null check (module_id in (
    'weapon_mk1','weapon_mk2','weapon_mk3','weapon_mk4',
    'turret_mk1','turret_mk2','turret_mk3','turret_mk4',
    'engine_mk1','engine_mk2','engine_mk3','engine_mk4',
    'armor_mk1','armor_mk2','armor_mk3','armor_mk4',
    'tracks_mk1','tracks_mk2','tracks_mk3','tracks_mk4'
  )),
  updated_at timestamptz not null default clock_timestamp(),
  primary key(user_id,tank_class,slot)
);
create table if not exists public.bc_steel_module_requests (
  user_id uuid not null references auth.users(id) on delete cascade,
  request_id uuid not null,
  action text not null check (action in ('purchase','equip')),
  response jsonb,
  created_at timestamptz not null default clock_timestamp(),
  primary key(user_id,request_id)
);
alter table public.bc_steel_module_inventory enable row level security;
alter table public.bc_steel_module_loadouts enable row level security;
alter table public.bc_steel_module_requests enable row level security;
revoke all on public.bc_steel_module_inventory,public.bc_steel_module_loadouts,public.bc_steel_module_requests from public,anon,authenticated;

create or replace function public.bc_steel_module_action(
  p_action text,
  p_tank_class text default null,
  p_slot text default null,
  p_module text default null,
  p_request_id uuid default null
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $steel_modules$
declare
  v_user uuid:=auth.uid();
  v_coin public.bc_coin_accounts%rowtype;
  v_account public.bc_steel_accounts%rowtype;
  v_request_action text;
  v_cached jsonb;
  v_cost bigint;
  v_module_slot text;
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
  insert into public.bc_coin_accounts(user_id) values(v_user) on conflict(user_id) do nothing;
  select * into v_coin from public.bc_coin_accounts where user_id=v_user for update;
  insert into public.bc_steel_accounts(user_id) values(v_user) on conflict(user_id) do nothing;
  select * into v_account from public.bc_steel_accounts where user_id=v_user for update;

  if p_action not in ('load','purchase','equip') then
    raise exception 'Неизвестная операция модульного цеха.';
  end if;
  if p_tank_class is null or p_tank_class not in ('medium','scout','heavy','assault','destroyer','artillery') then
    raise exception 'Неизвестная боевая машина.';
  end if;
  if not coalesce((v_account.unlocked_classes->>p_tank_class)::boolean,false) then
    raise exception 'Сначала открой эту боевую машину в ангаре.';
  end if;

  if p_action='load' then
    perform public.bc_steel_rate_limit('steel_module_load',40,60);
    select coalesce(jsonb_agg(module_id order by module_id),'[]'::jsonb) into v_owned
    from public.bc_steel_module_inventory where user_id=v_user and tank_class=p_tank_class;
    select coalesce(jsonb_object_agg(slot,module_id),'{}'::jsonb) into v_loadout
    from public.bc_steel_module_loadouts where user_id=v_user and tank_class=p_tank_class;
    return jsonb_build_object('state',jsonb_build_object(
      'balance',v_coin.balance,'tank_class',p_tank_class,
      'owned',v_owned,'loadout',v_loadout
    ));
  end if;

  if p_request_id is null then raise exception 'Не передан идентификатор модульной операции.'; end if;
  if p_slot is null or p_slot not in ('weapon','turret','engine','armor','tracks') then
    raise exception 'Неизвестный модульный слот.';
  end if;
  if p_module is null or p_module !~ '^(weapon|turret|engine|armor|tracks)_mk[1-4]$' then
    raise exception 'Неизвестный модуль.';
  end if;
  v_module_slot:=split_part(p_module,'_',1);
  if v_module_slot<>p_slot then raise exception 'Модуль не подходит к выбранному слоту.'; end if;

  insert into public.bc_steel_module_requests(user_id,request_id,action)
  values(v_user,p_request_id,p_action) on conflict(user_id,request_id) do nothing;
  select action,response into v_request_action,v_cached
  from public.bc_steel_module_requests
  where user_id=v_user and request_id=p_request_id for update;
  if v_request_action<>p_action then
    raise exception 'Идентификатор уже использован для другой операции модульного цеха.';
  end if;
  if v_cached is not null then return v_cached; end if;

  if p_action='purchase' then
    if right(p_module,3)='mk1' then raise exception 'Базовый модуль уже доступен бесплатно.'; end if;
    v_cost:=case p_module
      when 'weapon_mk2' then 450 when 'weapon_mk3' then 1200 when 'weapon_mk4' then 2600
      when 'turret_mk2' then 400 when 'turret_mk3' then 1000 when 'turret_mk4' then 2200
      when 'engine_mk2' then 450 when 'engine_mk3' then 1200 when 'engine_mk4' then 2600
      when 'armor_mk2' then 400 when 'armor_mk3' then 1000 when 'armor_mk4' then 2200
      when 'tracks_mk2' then 350 when 'tracks_mk3' then 900 when 'tracks_mk4' then 1900
      else null end;
    if v_cost is null then raise exception 'Цена модуля не определена.'; end if;
    if exists(select 1 from public.bc_steel_module_inventory
      where user_id=v_user and tank_class=p_tank_class and module_id=p_module) then
      v_response:=jsonb_build_object('purchased',true,'already_owned',true,'cost',0,
        'state',jsonb_build_object('balance',v_coin.balance));
    else
      if v_coin.balance<v_cost then raise exception 'Недостаточно BCoin для покупки модуля.'; end if;
      perform public.bc_steel_rate_limit('steel_module_purchase',30,3600);
      update public.bc_coin_accounts set balance=balance-v_cost,
        lifetime_spent=lifetime_spent+v_cost,updated_at=clock_timestamp()
      where user_id=v_user returning * into v_coin;
      insert into public.bc_coin_ledger(user_id,amount,balance_after,kind,source,source_key,description)
      values(v_user,-v_cost,v_coin.balance,'spend','steel_modules',
        'steel-module:'||p_request_id::text,
        'Покупка модуля Steel Arena: '||p_tank_class||' · '||p_module);
      insert into public.bc_steel_module_inventory(user_id,tank_class,module_id)
      values(v_user,p_tank_class,p_module);
      v_response:=jsonb_build_object('purchased',true,'already_owned',false,'cost',v_cost,
        'state',jsonb_build_object('balance',v_coin.balance));
    end if;
  else
    if right(p_module,3)<>'mk1' and not exists(
      select 1 from public.bc_steel_module_inventory
      where user_id=v_user and tank_class=p_tank_class and module_id=p_module
    ) then raise exception 'Сначала приобрети этот модуль для выбранного танка.'; end if;
    perform public.bc_steel_rate_limit('steel_module_equip',60,3600);
    insert into public.bc_steel_module_loadouts(user_id,tank_class,slot,module_id)
    values(v_user,p_tank_class,p_slot,p_module)
    on conflict(user_id,tank_class,slot) do update
      set module_id=excluded.module_id,updated_at=clock_timestamp();
    v_response:=jsonb_build_object('equipped',true,'tank_class',p_tank_class,
      'slot',p_slot,'module',p_module,'state',jsonb_build_object('balance',v_coin.balance));
  end if;

  update public.bc_steel_module_requests set response=v_response
  where user_id=v_user and request_id=p_request_id;
  return v_response;
end;
$steel_modules$;

revoke all on function public.bc_steel_module_action(text,text,text,text,uuid) from public,anon,authenticated;
grant execute on function public.bc_steel_module_action(text,text,text,text,uuid) to authenticated;

-- Stage 2 expanded the persisted class JSON with three false flags. Keep the
-- one-time legacy importer compatible with that canonical six-class state.
-- Also refuse legacy imports if modular data already exists.
-- Preserve the legacy garage importer after Stage 2 expanded the class JSON.
-- A client-side legacy import must never overwrite any already-owned modular parts.
create or replace function public.bc_steel_import_legacy(p_state jsonb)
 returns jsonb
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare
  v_user uuid:=auth.uid();
  v_account public.bc_steel_accounts%rowtype;
  v_credits bigint;
  v_best_kills integer;
  v_unlocked_classes jsonb;
  v_unlocked_paints jsonb;
  v_selected_class text;
  v_selected_paint text;
begin
  if v_user is null then raise exception 'Нужно войти в аккаунт.' using errcode='42501'; end if;
  perform 1 from public.profiles p where p.id=v_user for update;
  if not found then raise exception 'Профиль командира не найден.'; end if;
  if public.bc_user_is_restricted('account_lock') then raise exception 'Аккаунт ограничен.' using errcode='42501'; end if;
  if p_state is null or jsonb_typeof(p_state)<>'object' or pg_column_size(p_state)>16384 then
    raise exception 'Некорректное или слишком большое старое сохранение ангара.';
  end if;

  insert into public.bc_steel_accounts(user_id) values(v_user) on conflict(user_id) do nothing;
  select * into v_account from public.bc_steel_accounts where user_id=v_user for update;
  if v_account.legacy_imported_at is not null then return jsonb_build_object('imported',false,'reason','already_imported'); end if;
  if v_account.credits<>0 or v_account.legacy_credits<>0
     or coalesce(v_account.unlocked_classes->>'medium','false')<>'true'
     or coalesce(v_account.unlocked_classes->>'scout','false')<>'false'
     or coalesce(v_account.unlocked_classes->>'heavy','false')<>'false'
     or coalesce(v_account.unlocked_classes->>'assault','false')<>'false'
     or coalesce(v_account.unlocked_classes->>'destroyer','false')<>'false'
     or coalesce(v_account.unlocked_classes->>'artillery','false')<>'false'
     or v_account.unlocked_paints<>'{"olive":true,"desert":false,"arctic":false,"digital":false,"overlord":false,"wraith":false,"abyss":false,"toxin":false}'::jsonb
     or v_account.selected_class<>'medium' or v_account.selected_paint<>'olive'
     or v_account.best_kills<>0 or v_account.daily_credits<>0 or v_account.daily_xp<>0
     or exists(select 1 from public.bc_steel_runs r where r.user_id=v_user)
     or exists(select 1 from public.bc_steel_requests q where q.user_id=v_user)
     or exists(select 1 from public.bc_steel_module_inventory i where i.user_id=v_user)
     or exists(select 1 from public.bc_steel_module_loadouts l where l.user_id=v_user) then
    return jsonb_build_object('imported',false,'reason','server_progress_exists');
  end if;

  v_credits:=least(10000::bigint,greatest(0,case when coalesce(p_state->>'credits','') ~ '^[0-9]{1,18}$' then (p_state->>'credits')::bigint else 0 end));
  v_best_kills:=least(100000,greatest(0,case when coalesce(p_state->>'bestKills','') ~ '^[0-9]{1,9}$' then (p_state->>'bestKills')::integer else 0 end));
  v_unlocked_classes:=jsonb_build_object(
    'medium',true,
    'scout',coalesce(p_state #>> '{unlocked,scout}','false')='true',
    'heavy',coalesce(p_state #>> '{unlocked,heavy}','false')='true',
    'assault',false,'destroyer',false,'artillery',false
  );
  v_unlocked_paints:=jsonb_build_object(
    'olive',true,'desert',coalesce(p_state #>> '{unlockedPaints,desert}','false')='true',
    'arctic',coalesce(p_state #>> '{unlockedPaints,arctic}','false')='true',
    'digital',coalesce(p_state #>> '{unlockedPaints,digital}','false')='true',
    'overlord',coalesce(p_state #>> '{unlockedPaints,overlord}','false')='true',
    'wraith',coalesce(p_state #>> '{unlockedPaints,wraith}','false')='true',
    'abyss',coalesce(p_state #>> '{unlockedPaints,abyss}','false')='true',
    'toxin',coalesce(p_state #>> '{unlockedPaints,toxin}','false')='true'
  );
  v_selected_class:=case when p_state->>'selected' in ('scout','heavy') and coalesce(v_unlocked_classes->>(p_state->>'selected'),'false')='true' then p_state->>'selected' else 'medium' end;
  v_selected_paint:=case when p_state->>'paint' in ('desert','arctic','digital','overlord','wraith','abyss','toxin') and coalesce(v_unlocked_paints->>(p_state->>'paint'),'false')='true' then p_state->>'paint' else 'olive' end;

  update public.bc_steel_accounts set credits=0,legacy_credits=legacy_credits+v_credits,unlocked_classes=v_unlocked_classes,unlocked_paints=v_unlocked_paints,
    selected_class=v_selected_class,selected_paint=v_selected_paint,best_kills=v_best_kills,
    legacy_imported_at=clock_timestamp(),updated_at=clock_timestamp()
  where user_id=v_user;
  return jsonb_build_object('imported',true,'reason','imported');
end;
$function$;


commit;
