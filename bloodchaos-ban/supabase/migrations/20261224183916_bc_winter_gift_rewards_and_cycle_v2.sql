do $migration$
declare
  v_definition text;
  v_gift_definition text;
  v_start integer;
  v_end integer;
  v_old text;
begin
  select pg_get_functiondef('public.bc_winter_wonder_action(text,uuid)'::regprocedure)
    into v_definition;

  v_start := strpos(v_definition, 'if v_roll<7000 then');
  if v_start = 0 then raise exception 'Could not locate current Winter Wonder reward probability block'; end if;
  v_end := strpos(substring(v_definition from v_start), 'end if;');
  if v_end = 0 then raise exception 'Could not locate end of Winter Wonder reward probability block'; end if;
  v_end := v_start + v_end + length('end if;') - 2;
  v_definition :=
    substring(v_definition from 1 for v_start - 1) ||
    $rewards$if v_roll<1000 then
    v_rarity:='mythic'; v_code:='winter_777'; v_title:='Легендарный подарок · 777 BCoin'; v_base_coins:=777;
  elsif v_roll<1500 then
    v_rarity:='legendary'; v_code:='winter_300'; v_title:='Золотой подарок · 300 BCoin'; v_base_coins:=300;
  elsif v_roll<2500 then
    v_rarity:='epic'; v_code:='winter_200'; v_title:='Эпический подарок · 200 BCoin'; v_base_coins:=200;
  elsif v_roll<5000 then
    v_rarity:='rare'; v_code:='winter_100'; v_title:='Редкий подарок · 100 BCoin'; v_base_coins:=100;
  elsif v_roll<7000 then
    v_rarity:='common'; v_code:='winter_50'; v_title:='Зимний подарок · 50 BCoin'; v_base_coins:=50;
  else
    v_rarity:='none'; v_code:='winter_empty'; v_title:='Зимняя находка без BCoin'; v_base_coins:=0;
  end if;$rewards$ ||
    substring(v_definition from v_end + 1);

  v_old := $old$  v_event_bonus:=coalesce(v_event_bonus,0);
  v_coins:=v_base_coins+v_event_bonus;$old$;
  if strpos(v_definition, v_old) = 0 then raise exception 'Could not locate current seasonal bonus calculation'; end if;
  v_definition := replace(v_definition, v_old, $new$  v_event_bonus:=0;
  v_coins:=v_base_coins;$new$);

  v_old := $old$  insert into public.bc_coin_ledger(user_id,amount,balance_after,kind,source,source_key,description)
    values(v_user,v_coins,v_account.balance,'earn','winter_wonder',
      'winter-wonder:'||p_request_id::text,'Награда WINTER WONDER 2.0: '||v_title||
      case when v_event_key is not null then ' · событие: '||v_event_title else '' end);$old$;
  if strpos(v_definition, v_old) = 0 then raise exception 'Could not locate Winter Wonder BCoin ledger insertion'; end if;
  v_definition := replace(v_definition, v_old, $new$  if v_coins>0 then
    insert into public.bc_coin_ledger(user_id,amount,balance_after,kind,source,source_key,description)
      values(v_user,v_coins,v_account.balance,'earn','winter_wonder',
        'winter-wonder:'||p_request_id::text,'Награда WINTER WONDER 2.0: '||v_title||
        case when v_event_key is not null then ' · событие: '||v_event_title else '' end);
  end if;$new$);
  execute v_definition;

  select pg_get_functiondef('public.bc_winter_gift_network_action(text,uuid,uuid,uuid)'::regprocedure)
    into v_gift_definition;
  v_old := $old$next_drop_at=clock_timestamp()+interval '75 seconds'+random()*interval '75 seconds',$old$;
  if strpos(v_gift_definition, v_old) = 0 then raise exception 'Could not locate current shared gift drop schedule'; end if;
  v_gift_definition := replace(v_gift_definition, v_old, $new$next_drop_at=clock_timestamp()+interval '90 seconds',$new$);
  execute v_gift_definition;
end
$migration$;

update public.bc_winter_gift_network_state
set next_drop_at = case
  when ends_at > clock_timestamp() then starts_at + interval '90 seconds'
  else clock_timestamp()
end,
updated_at = clock_timestamp()
where singleton = true;
