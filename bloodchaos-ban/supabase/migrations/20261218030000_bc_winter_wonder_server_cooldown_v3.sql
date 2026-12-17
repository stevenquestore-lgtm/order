-- Enforce the gift cadence on the server; client timers are not trusted.
create or replace function public.bc_winter_wonder_action(
  p_action text default 'load',
  p_request_id uuid default null
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_action text := lower(coalesce(p_action,'load'));
  v_roll integer;
  v_rarity text;
  v_code text;
  v_title text;
  v_base_coins integer;
  v_coins integer;
  v_event_key text;
  v_event_title text;
  v_event_bonus integer := 0;
  v_claim public.bc_winter_wonder_claims%rowtype;
  v_account public.bc_coin_accounts%rowtype;
  v_box_id text;
  v_box_title text;
  v_box_icon text;
  v_last_claim_at timestamptz;
  v_wait_seconds integer;
  v_history jsonb;
  v_boxes jsonb;
  v_active_event jsonb;
  v_next_event jsonb;
begin
  if v_user is null then raise exception 'Войди в аккаунт, чтобы получить новогодний подарок.' using errcode='42501'; end if;
  perform 1 from public.profiles p where p.id=v_user for update;
  if not found then raise exception 'Профиль командира не найден.'; end if;
  if public.bc_user_is_restricted('account_lock') then raise exception 'Аккаунт ограничен.' using errcode='42501'; end if;
  insert into public.bc_coin_accounts(user_id) values(v_user) on conflict(user_id) do nothing;
  select * into v_account from public.bc_coin_accounts where user_id=v_user for update;

  if v_action='load' then
    select coalesce(jsonb_agg(jsonb_build_object(
      'rarity',q.rarity,'rewardCode',q.reward_code,'title',q.reward_title,
      'bcoin',q.bcoin_awarded,'boxId',q.box_id,'eventKey',q.event_key,
      'eventBonus',q.event_bonus,'createdAt',q.created_at
    ) order by q.created_at desc),'[]'::jsonb)
    into v_history
    from (select * from public.bc_winter_wonder_claims where user_id=v_user order by created_at desc limit 100) q;
    select coalesce(jsonb_agg(jsonb_build_object(
      'id',c.box_id,'title',c.title,'icon',c.icon,'discoveredAt',u.discovered_at
    ) order by c.sort_order),'[]'::jsonb)
    into v_boxes
    from public.bc_winter_wonder_box_collection u
    join public.bc_winter_wonder_box_catalog c on c.box_id=u.box_id
    where u.user_id=v_user;
    select jsonb_build_object('id',event_key,'title',title,'startsAt',starts_at,
      'endsAt',ends_at,'bonus',bonus_coins)
    into v_active_event
    from public.bc_winter_wonder_event_schedule
    where starts_at<=clock_timestamp() and ends_at>clock_timestamp()
    order by starts_at limit 1;
    select jsonb_build_object('id',event_key,'title',title,'startsAt',starts_at,
      'endsAt',ends_at,'bonus',bonus_coins)
    into v_next_event
    from public.bc_winter_wonder_event_schedule
    where starts_at>clock_timestamp()
    order by starts_at limit 1;
    return jsonb_build_object('balance',v_account.balance,'album',v_history,
      'totalClaims',(select count(*) from public.bc_winter_wonder_claims where user_id=v_user),
      'boxes',v_boxes,'boxCount',jsonb_array_length(v_boxes),
      'boxTotal',(select count(*) from public.bc_winter_wonder_box_catalog),
      'activeEvent',v_active_event,'nextEvent',v_next_event);
  end if;
  if v_action<>'claim' then raise exception 'Неизвестное действие зимнего события.'; end if;
  if p_request_id is null then raise exception 'Не передан идентификатор подарка.'; end if;

  select * into v_claim from public.bc_winter_wonder_claims
    where user_id=v_user and request_id=p_request_id;
  if found then
    select c.title,c.icon into v_box_title,v_box_icon
    from public.bc_winter_wonder_box_catalog c where c.box_id=v_claim.box_id;
    return jsonb_build_object('claimed',true,'replayed',true,'rarity',v_claim.rarity,
      'rewardCode',v_claim.reward_code,'title',v_claim.reward_title,
      'bcoin',v_claim.bcoin_awarded,'eventBonus',v_claim.event_bonus,
      'eventKey',v_claim.event_key,'boxId',v_claim.box_id,
      'boxTitle',v_box_title,'boxIcon',v_box_icon,'balance',v_account.balance);
  end if;

  select max(created_at) into v_last_claim_at
  from public.bc_winter_wonder_claims where user_id=v_user;
  if v_last_claim_at is not null and clock_timestamp()<v_last_claim_at+interval '60 seconds' then
    v_wait_seconds:=ceil(extract(epoch from (v_last_claim_at+interval '60 seconds'-clock_timestamp())))::integer;
    raise exception 'Подарок ещё перезаряжается. Попробуй через % сек.',v_wait_seconds;
  end if;

  v_roll := floor((('x'||encode(extensions.gen_random_bytes(4),'hex'))::bit(32)::bigint)::numeric * 10000 / 4294967296)::integer;
  if v_roll<7000 then
    v_rarity:='common'; v_code:='winter_jolly'; v_title:='Новогодний сюрприз'; v_base_coins:=25;
  elsif v_roll<9000 then
    v_rarity:='rare'; v_code:='winter_music'; v_title:='Музыкальный подарок'; v_base_coins:=75;
  elsif v_roll<9700 then
    v_rarity:='epic'; v_code:='winter_frost_emblem'; v_title:='Ледяная эмблема'; v_base_coins:=150;
  elsif v_roll<9950 then
    v_rarity:='legendary'; v_code:='winter_gold_relic'; v_title:='Золотая зимняя реликвия'; v_base_coins:=350;
  else
    v_rarity:='mythic'; v_code:='winter_heart_of_snow'; v_title:='Сердце зимы'; v_base_coins:=1000;
  end if;

  select event_key,title,bonus_coins into v_event_key,v_event_title,v_event_bonus
  from public.bc_winter_wonder_event_schedule
  where starts_at<=clock_timestamp() and ends_at>clock_timestamp()
  order by starts_at limit 1;
  v_event_bonus:=coalesce(v_event_bonus,0);
  v_coins:=v_base_coins+v_event_bonus;

  select c.box_id,c.title,c.icon into v_box_id,v_box_title,v_box_icon
  from public.bc_winter_wonder_box_catalog c
  where not exists(select 1 from public.bc_winter_wonder_box_collection u
    where u.user_id=v_user and u.box_id=c.box_id)
  order by random() limit 1;
  if v_box_id is not null then
    insert into public.bc_winter_wonder_box_collection(user_id,box_id)
    values(v_user,v_box_id) on conflict(user_id,box_id) do nothing;
  end if;

  update public.bc_coin_accounts
    set balance=balance+v_coins,lifetime_earned=lifetime_earned+v_coins,updated_at=clock_timestamp()
    where user_id=v_user returning * into v_account;
  insert into public.bc_coin_ledger(user_id,amount,balance_after,kind,source,source_key,description)
    values(v_user,v_coins,v_account.balance,'earn','winter_wonder',
      'winter-wonder:'||p_request_id::text,'Награда WINTER WONDER 2.0: '||v_title||
      case when v_event_key is not null then ' · событие: '||v_event_title else '' end);
  insert into public.bc_winter_wonder_claims(user_id,request_id,rarity,reward_code,reward_title,
    bcoin_awarded,box_id,event_key,event_bonus)
    values(v_user,p_request_id,v_rarity,v_code,v_title,v_coins,v_box_id,v_event_key,v_event_bonus)
    returning * into v_claim;

  return jsonb_build_object('claimed',true,'replayed',false,'rarity',v_rarity,
    'rewardCode',v_code,'title',v_title,'bcoin',v_coins,'baseBcoin',v_base_coins,
    'eventBonus',v_event_bonus,'eventKey',v_event_key,'eventTitle',v_event_title,
    'boxId',v_box_id,'boxTitle',v_box_title,'boxIcon',v_box_icon,'balance',v_account.balance);
end;
$$;

revoke all on function public.bc_winter_wonder_action(text,uuid) from public, anon;
grant execute on function public.bc_winter_wonder_action(text,uuid) to authenticated;
