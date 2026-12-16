-- BCOIN CASES v1: server-side odds, atomic BC debit, unique collectible awards and duplicate compensation.
create table if not exists public.bc_coin_case_openings (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  request_id uuid not null,
  case_id text not null check (case_id in ('supply','elite','mythic')),
  cost integer not null check (cost > 0),
  roll integer not null check (roll >= 0 and roll < 10000),
  item_id text not null references public.bc_coin_catalog(id),
  rarity text not null,
  duplicate boolean not null default false,
  compensation integer not null default 0 check (compensation >= 0),
  created_at timestamptz not null default clock_timestamp(),
  unique(user_id,request_id)
);
alter table public.bc_coin_case_openings enable row level security;
revoke all on public.bc_coin_case_openings from public, anon, authenticated;

create or replace function public.bc_coin_cases_action(
  p_action text default 'load',
  p_case_id text default null,
  p_request_id uuid default null
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_action text := lower(coalesce(p_action,'load'));
  v_case text := lower(coalesce(p_case_id,''));
  v_cost integer;
  v_roll integer;
  v_item_id text;
  v_item public.bc_coin_catalog%rowtype;
  v_account public.bc_coin_accounts%rowtype;
  v_duplicate boolean := false;
  v_comp integer := 0;
  v_opening public.bc_coin_case_openings%rowtype;
  v_cached jsonb;
  v_cases jsonb;
  v_history jsonb;
begin
  if v_user is null then raise exception 'Войди в аккаунт, чтобы открывать кейсы.' using errcode='42501'; end if;
  if v_action not in ('load','open') then raise exception 'Неизвестное действие кейсов.'; end if;
  perform 1 from public.profiles p where p.id=v_user for update;
  if not found then raise exception 'Профиль командира не найден.'; end if;
  if public.bc_user_is_restricted('account_lock') then raise exception 'Аккаунт ограничен.' using errcode='42501'; end if;
  insert into public.bc_coin_accounts(user_id) values(v_user) on conflict(user_id) do nothing;
  select * into v_account from public.bc_coin_accounts where user_id=v_user for update;

  if v_action='load' then
    v_cases := jsonb_build_array(
      jsonb_build_object('id','supply','title','ПОЛЕВОЙ КЕЙС','subtitle','Первое пополнение коллекции','cost',90,'odds',jsonb_build_array(
        jsonb_build_object('id','winter_frost_emblem','title','Эмблема FROST','rarity','rare','chance',55),
        jsonb_build_object('id','winter_snow_globe','title','Снежный глобус 2027','rarity','rare','chance',30),
        jsonb_build_object('id','commander_gold_frame','title','Рамка GOLD','rarity','epic','chance',12),
        jsonb_build_object('id','anime_gold','title','ANIME GOLD','rarity','legendary','chance',3))),
      jsonb_build_object('id','elite','title','ЭЛИТНЫЙ КЕЙС','subtitle','Повышенный шанс эпических наград','cost',180,'odds',jsonb_build_array(
        jsonb_build_object('id','winter_frost_emblem','title','Эмблема FROST','rarity','rare','chance',35),
        jsonb_build_object('id','winter_snow_globe','title','Снежный глобус 2027','rarity','rare','chance',35),
        jsonb_build_object('id','commander_gold_frame','title','Рамка GOLD','rarity','epic','chance',22),
        jsonb_build_object('id','anime_gold','title','ANIME GOLD','rarity','legendary','chance',8))),
      jsonb_build_object('id','mythic','title','МИФИЧЕСКИЙ КЕЙС','subtitle','Максимальный шанс легендарки','cost',350,'odds',jsonb_build_array(
        jsonb_build_object('id','winter_frost_emblem','title','Эмблема FROST','rarity','rare','chance',20),
        jsonb_build_object('id','winter_snow_globe','title','Снежный глобус 2027','rarity','rare','chance',20),
        jsonb_build_object('id','commander_gold_frame','title','Рамка GOLD','rarity','epic','chance',40),
        jsonb_build_object('id','anime_gold','title','ANIME GOLD','rarity','legendary','chance',20)))
    );
    select coalesce(jsonb_agg(jsonb_build_object(
      'caseId',o.case_id,'itemId',o.item_id,'rarity',o.rarity,'duplicate',o.duplicate,
      'compensation',o.compensation,'createdAt',o.created_at
    ) order by o.created_at desc),'[]'::jsonb)
    into v_history
    from (select * from public.bc_coin_case_openings where user_id=v_user order by created_at desc limit 8) o;
    return jsonb_build_object('balance',v_account.balance,'cases',v_cases,'history',v_history);
  end if;

  if v_case not in ('supply','elite','mythic') then raise exception 'Неизвестный кейс.'; end if;
  if p_request_id is null then raise exception 'Не передан идентификатор открытия.'; end if;

  select to_jsonb(o) into v_cached
  from public.bc_coin_case_openings o where o.user_id=v_user and o.request_id=p_request_id;
  if v_cached is not null then
    select * into v_opening from public.bc_coin_case_openings where user_id=v_user and request_id=p_request_id;
    if v_opening.case_id<>v_case then raise exception 'Идентификатор уже использован для другого кейса.'; end if;
    return jsonb_build_object('opened',true,'replayed',true,'itemId',v_opening.item_id,
      'rarity',v_opening.rarity,'duplicate',v_opening.duplicate,'compensation',v_opening.compensation,
      'balance',(select balance from public.bc_coin_accounts where user_id=v_user));
  end if;

  v_cost := case v_case when 'supply' then 90 when 'elite' then 180 else 350 end;
  if v_account.balance < v_cost then raise exception 'Недостаточно BCoin для открытия этого кейса.'; end if;

  -- Uniform bucket from cryptographically strong random bytes; the client never supplies the roll.
  v_roll := floor((('x'||encode(extensions.gen_random_bytes(4),'hex'))::bit(32)::bigint)::numeric * 10000 / 4294967296)::integer;
  if v_case='supply' then
    v_item_id := case when v_roll<5500 then 'winter_frost_emblem' when v_roll<8500 then 'winter_snow_globe' when v_roll<9700 then 'commander_gold_frame' else 'anime_gold' end;
  elsif v_case='elite' then
    v_item_id := case when v_roll<3500 then 'winter_frost_emblem' when v_roll<7000 then 'winter_snow_globe' when v_roll<9200 then 'commander_gold_frame' else 'anime_gold' end;
  else
    v_item_id := case when v_roll<2000 then 'winter_frost_emblem' when v_roll<4000 then 'winter_snow_globe' when v_roll<8000 then 'commander_gold_frame' else 'anime_gold' end;
  end if;

  select * into v_item from public.bc_coin_catalog where id=v_item_id and active;
  if not found then raise exception 'Награда кейса временно недоступна.'; end if;
  v_duplicate := exists(select 1 from public.bc_coin_inventory where user_id=v_user and item_id=v_item_id);
  if v_duplicate then v_comp := greatest(10,floor(v_item.price*0.25)::integer); end if;

  update public.bc_coin_accounts
    set balance=balance-v_cost,lifetime_spent=lifetime_spent+v_cost,updated_at=clock_timestamp()
    where user_id=v_user returning * into v_account;
  insert into public.bc_coin_ledger(user_id,amount,balance_after,kind,source,source_key,description)
    values(v_user,-v_cost,v_account.balance,'spend','case_open','case-open:'||p_request_id::text,
      'Открытие кейса: '||case v_case when 'supply' then 'Полевой' when 'elite' then 'Элитный' else 'Мифический' end);

  if v_duplicate then
    update public.bc_coin_accounts
      set balance=balance+v_comp,lifetime_earned=lifetime_earned+v_comp,updated_at=clock_timestamp()
      where user_id=v_user returning * into v_account;
    insert into public.bc_coin_ledger(user_id,amount,balance_after,kind,source,source_key,description)
      values(v_user,v_comp,v_account.balance,'earn','case_duplicate','case-duplicate:'||p_request_id::text,
        'Компенсация за повторную награду: '||v_item.title);
  else
    insert into public.bc_coin_inventory(user_id,item_id,price_paid)
      values(v_user,v_item_id,v_cost);
  end if;

  insert into public.bc_coin_case_openings(user_id,request_id,case_id,cost,roll,item_id,rarity,duplicate,compensation)
    values(v_user,p_request_id,v_case,v_cost,v_roll,v_item_id,v_item.rarity,v_duplicate,v_comp)
    returning * into v_opening;

  return jsonb_build_object('opened',true,'replayed',false,'caseId',v_case,'cost',v_cost,
    'itemId',v_item.id,'title',v_item.title,'description',v_item.description,'rarity',v_item.rarity,
    'duplicate',v_duplicate,'compensation',v_comp,'balance',v_account.balance,
    'roll',v_roll,'historyId',v_opening.id);
end;
$$;
revoke all on function public.bc_coin_cases_action(text,text,uuid) from public, anon;
grant execute on function public.bc_coin_cases_action(text,text,uuid) to authenticated;
