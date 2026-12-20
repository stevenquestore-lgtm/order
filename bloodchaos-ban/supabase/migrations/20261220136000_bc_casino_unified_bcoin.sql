-- BLOODCHAOS BC ECONOMY 2.0
-- Casino now spends and earns from the single BCoin wallet. Old casino tokens are converted once and archived.
alter table public.bc_casino_accounts
  add column if not exists legacy_balance bigint not null default 0 check (legacy_balance>=0);
alter table public.bc_casino_accounts alter column balance set default 0;

do $casino_conversion$
declare r record; v_balance bigint;
begin
  for r in select user_id,balance from public.bc_casino_accounts where balance>0 order by user_id loop
    insert into public.bc_coin_accounts(user_id) values(r.user_id) on conflict(user_id) do nothing;
    perform 1 from public.bc_coin_accounts where user_id=r.user_id for update;
    if not exists(select 1 from public.bc_coin_ledger where user_id=r.user_id and source_key='casino-legacy-conversion:'||r.user_id::text) then
      update public.bc_coin_accounts set balance=balance+r.balance,lifetime_earned=lifetime_earned+r.balance,updated_at=clock_timestamp()
      where user_id=r.user_id returning balance into v_balance;
      insert into public.bc_coin_ledger(user_id,amount,balance_after,kind,source,source_key,description)
      values(r.user_id,r.balance,v_balance,'earn','casino_legacy_conversion','casino-legacy-conversion:'||r.user_id::text,
             'Перенос исторического баланса BLOOD Casino в BCoin');
    end if;
    update public.bc_casino_accounts set legacy_balance=legacy_balance+balance,balance=0,updated_at=clock_timestamp()
    where user_id=r.user_id;
  end loop;
end;
$casino_conversion$;

create or replace function public.bc_casino_action(
  p_action text,
  p_payload jsonb default '{}'::jsonb,
  p_request_id uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_now timestamptz := clock_timestamp();
  v_action text := lower(trim(coalesce(p_action,'')));
  v_account public.bc_casino_accounts%rowtype;
  v_coin_account public.bc_coin_accounts%rowtype;
  v_start_balance bigint;
  v_delta bigint;
  v_cached jsonb;
  v_cached_action text;
  v_balance bigint;
  v_wheel_spins integer;
  v_cases_opened integer;
  v_total_spins bigint;
  v_total_wheels bigint;
  v_total_cases bigint;
  v_total_blackjack bigint;
  v_blackjack_wins bigint;
  v_jackpots bigint;
  v_earned bigint;
  v_best_win bigint;
  v_collection text[];
  v_collection_equipped text[];
  v_market_owned text[];
  v_market_equipped text[];
  v_achievements jsonb;
  v_last_achievement text;
  v_blackjack jsonb;
  v_public_blackjack jsonb;
  v_public_dealer jsonb;
  v_state jsonb;
  v_result jsonb := '{}'::jsonb;
  v_response jsonb;
  v_new_achievements jsonb := '[]'::jsonb;
  v_roll text[];
  v_symbols text[] := array['◆','●','✦','♛','☼'];
  v_symbol_index integer;
  v_other_index integer;
  v_random double precision;
  v_payout bigint := 0;
  v_profit bigint := 0;
  v_value integer := 0;
  v_index integer := 0;
  v_prizes integer[] := array[1,2,0,5,2,10,3,1,7,0,3,20];
  v_case_type text;
  v_cost integer := 0;
  v_total_weight integer := 0;
  v_pick double precision;
  v_weight integer;
  v_pool jsonb := '[]'::jsonb;
  v_item record;
  v_chosen_id text;
  v_chosen_rarity text;
  v_market_id text;
  v_effect text;
  v_bet bigint;
  v_deck jsonb;
  v_player jsonb;
  v_dealer jsonb;
  v_card jsonb;
  v_player_score integer;
  v_dealer_score integer;
  v_bj_result text;
  v_achievement_id text;
  v_achievement_name text;
  v_achievement_reward integer;
  v_achievement_ok boolean;
begin
  if v_user is null then raise exception 'Нужно войти в аккаунт.'; end if;
  perform 1 from public.profiles p where p.id=v_user for update;
  if not found then raise exception 'Профиль пользователя не найден.'; end if;
  insert into public.bc_coin_accounts(user_id) values(v_user) on conflict(user_id) do nothing;
  select * into v_coin_account from public.bc_coin_accounts where user_id=v_user for update;
  v_now:=clock_timestamp();
  if public.bc_user_is_restricted('account_lock') then raise exception 'Аккаунт ограничен.' using errcode='42501'; end if;
  if p_request_id is null then raise exception 'Missing casino request id'; end if;
  if p_payload is null or jsonb_typeof(p_payload)<>'object' then raise exception 'Invalid casino payload'; end if;
  if v_action not in ('load','slot','wheel','case','blackjack_deal','blackjack_hit','blackjack_stand',
                      'market_buy','market_toggle','collection_toggle','market_event') then
    raise exception 'Unknown casino action';
  end if;

  insert into public.bc_casino_accounts(user_id) values(v_user)
  on conflict(user_id) do nothing;
  select * into v_account from public.bc_casino_accounts where user_id=v_user for update;

  -- Retries with the same request id return the exact original result. This
  -- prevents a lost network response from charging twice or dealing twice.
  select action,response into v_cached_action,v_cached from public.bc_casino_requests
    where user_id=v_user and request_id=p_request_id;
  if found then
      if v_cached_action<>v_action then raise exception 'Этот идентификатор уже использован для другого действия.'; end if;
    if v_cached is null then raise exception 'Этот запрос уже обработан. Обнови состояние казино.'; end if;
    return v_cached;
  end if;

  if v_account.daily_date<>current_date then
    update public.bc_casino_accounts
      set daily_date=current_date,
          wheel_spins=0,
          cases_opened=0,
          earned=0,
          last_achievement=''
    where user_id=v_user;
    select * into v_account from public.bc_casino_accounts where user_id=v_user for update;
  end if;

  if v_action='load' then
    if v_account.last_load_at is not null and v_now-v_account.last_load_at<interval '250 milliseconds' then
      raise exception 'Слишком частые запросы. Подожди немного.';
    end if;
  elsif v_account.last_action_at is not null and v_now-v_account.last_action_at<interval '100 milliseconds' then
    raise exception 'Слишком частые действия. Подожди немного.';
  end if;

  v_balance:=v_coin_account.balance;
  v_start_balance:=v_coin_account.balance;
  v_wheel_spins:=v_account.wheel_spins;
  v_cases_opened:=v_account.cases_opened;
  v_total_spins:=v_account.total_spins;
  v_total_wheels:=v_account.total_wheels;
  v_total_cases:=v_account.total_cases;
  v_total_blackjack:=v_account.total_blackjack;
  v_blackjack_wins:=v_account.blackjack_wins;
  v_jackpots:=v_account.jackpots;
  v_earned:=v_account.earned;
  v_best_win:=v_account.best_win;
  v_collection:=v_account.collection;
  v_collection_equipped:=v_account.collection_equipped;
  v_market_owned:=v_account.market_owned;
  v_market_equipped:=v_account.market_equipped;
  v_achievements:=v_account.achievements;
  v_last_achievement:=v_account.last_achievement;
  v_blackjack:=v_account.blackjack;

  if v_action='load' then
    -- Never send the shuffled deck or the dealer's hole card to the client.
    v_public_blackjack:=v_blackjack-'deck';
    if coalesce((v_blackjack->>'active')::boolean,false)
       and jsonb_array_length(coalesce(v_blackjack->'dealer','[]'::jsonb))>1 then
      v_public_dealer:=jsonb_build_array(v_blackjack->'dealer'->0,jsonb_build_object('hidden',true,'rank','0','suit',''));
      v_public_blackjack:=jsonb_set(v_public_blackjack,'{dealer}',v_public_dealer,true);
    end if;
    v_state:=jsonb_build_object(
      'date',to_char(current_date,'YYYY-MM-DD'),
      'balance',v_balance,'spins',v_total_spins,'totalSpins',v_total_spins,
      'cases',v_cases_opened,'wheelSpins',v_wheel_spins,'wheelUsed',v_wheel_spins>=5,
      'collection',to_jsonb(v_collection),'earned',v_earned,'foundToday',v_cases_opened,
      'bestWin',v_best_win,'jackpots',v_jackpots,'totalCases',v_total_cases,
      'totalWheels',v_total_wheels,'totalBlackjack',v_total_blackjack,
      'blackjackWins',v_blackjack_wins,'blackjack',v_public_blackjack,
      'achievements',v_achievements,'lastAchievement',v_last_achievement,
      'marketOwned',to_jsonb(v_market_owned),'marketEquipped',to_jsonb(v_market_equipped),
      'collectionEquipped',to_jsonb(v_collection_equipped)
    );
    update public.bc_casino_accounts set last_load_at=v_now,updated_at=v_now where user_id=v_user;
    return jsonb_build_object('state',v_state,'result','{}'::jsonb,'new_achievements','[]'::jsonb);
  end if;

  if v_action='slot' then
    if v_balance<10 then raise exception 'Недостаточно BCoin.'; end if;
    v_balance:=v_balance-10;
    v_total_spins:=v_total_spins+1;
    v_random:=public.bc_casino_random();
    if v_random<0.05 then
      v_roll:=array['☼','☼','☼']; v_payout:=100; v_jackpots:=v_jackpots+1;
      v_result:=jsonb_build_object('triple',true,'pair',false,'payout',v_payout,'roll',to_jsonb(v_roll),
        'message','Три одинаковых символа · +100 BCoin');
    elsif v_random<0.30 then
      v_symbol_index:=floor(public.bc_casino_random()*array_length(v_symbols,1))::integer+1;
      v_other_index:=(v_symbol_index % array_length(v_symbols,1))+1;
      v_roll:=array[v_symbols[v_symbol_index],v_symbols[v_symbol_index],v_symbols[v_other_index]];
      v_payout:=20;
      v_result:=jsonb_build_object('triple',false,'pair',true,'payout',v_payout,'roll',to_jsonb(v_roll),
        'message','Пара символов · +20 BCoin');
    else
      v_symbol_index:=floor(public.bc_casino_random()*array_length(v_symbols,1))::integer+1;
      v_other_index:=(v_symbol_index % array_length(v_symbols,1))+1;
      v_roll:=array[v_symbols[v_symbol_index],v_symbols[v_other_index],v_symbols[(v_other_index % array_length(v_symbols,1))+1]];
      v_result:=jsonb_build_object('triple',false,'pair',false,'payout',0,'roll',to_jsonb(v_roll),
        'message','Совпадений нет · 0 BCoin');
    end if;
    v_balance:=least(9000000000000000::bigint,v_balance+v_payout);
    v_earned:=v_earned+v_payout;
    v_best_win:=greatest(v_best_win,v_payout);
  elsif v_action='wheel' then
    if v_wheel_spins>=5 then raise exception 'Все 5 ежедневных вращений уже использованы.'; end if;
    v_index:=floor(public.bc_casino_random()*array_length(v_prizes,1))::integer+1;
    v_value:=v_prizes[v_index];
    v_wheel_spins:=v_wheel_spins+1;
    v_total_wheels:=v_total_wheels+1;
    v_balance:=least(9000000000000000::bigint,v_balance+v_value);
    v_earned:=v_earned+v_value;
    v_best_win:=greatest(v_best_win,v_value);
    v_result:=jsonb_build_object('index',v_index,'value',v_value);
  elsif v_action='case' then
    v_case_type:=coalesce(p_payload->>'case_type','standard');
    v_cost:=case v_case_type when 'standard' then 25 when 'premium' then 50 when 'legendary' then 80 else null end;
    if v_cost is null then raise exception 'Invalid case type'; end if;
    if cardinality(v_collection)>=8 then
      v_result:=jsonb_build_object('complete',true,'refunded',true);
    else
      if v_cases_opened>=3 then raise exception 'Дневной лимит кейсов исчерпан.'; end if;
      if v_balance<v_cost then raise exception 'Недостаточно BCoin.'; end if;
      for v_item in
        select id,rarity from (values
          ('carbon','ОБЫЧНЫЙ'),('signal','ОБЫЧНЫЙ'),('frost','РЕДКИЙ'),('ember','РЕДКИЙ'),
          ('royal','ЭПИЧЕСКИЙ'),('nova','ЭПИЧЕСКИЙ'),('phantom','ЛЕГЕНДАРНЫЙ'),('bloodstar','ЛЕГЕНДАРНЫЙ')
        ) as items(id,rarity)
        where not (id=any(v_collection))
      loop
        v_weight:=case v_case_type
          when 'standard' then case v_item.rarity when 'ОБЫЧНЫЙ' then 34 when 'РЕДКИЙ' then 24 when 'ЭПИЧЕСКИЙ' then 12 else 5 end
          when 'premium' then case v_item.rarity when 'ОБЫЧНЫЙ' then 12 when 'РЕДКИЙ' then 25 when 'ЭПИЧЕСКИЙ' then 22 else 14 end
          else case v_item.rarity when 'ОБЫЧНЫЙ' then 3 when 'РЕДКИЙ' then 12 when 'ЭПИЧЕСКИЙ' then 25 else 30 end
        end;
        v_total_weight:=v_total_weight+v_weight;
        v_pool:=v_pool||jsonb_build_array(jsonb_build_object('id',v_item.id,'rarity',v_item.rarity,'weight',v_weight));
      end loop;
      v_pick:=public.bc_casino_random()*v_total_weight;
      for v_item in select value from jsonb_array_elements(v_pool)
      loop
        v_pick:=v_pick-(v_item.value->>'weight')::integer;
        if v_pick<0 then v_chosen_id:=v_item.value->>'id';v_chosen_rarity:=v_item.value->>'rarity';exit;end if;
      end loop;
      v_balance:=v_balance-v_cost;
      v_cases_opened:=v_cases_opened+1;
      v_total_cases:=v_total_cases+1;
      v_collection:=array_append(v_collection,v_chosen_id);
      v_result:=jsonb_build_object('id',v_chosen_id,'rarity',v_chosen_rarity,'case_type',v_case_type);
    end if;
  elsif v_action='blackjack_deal' then
    begin v_bet:=(p_payload->>'bet')::bigint; exception when others then raise exception 'Некорректная ставка.'; end;
    if coalesce((v_blackjack->>'active')::boolean,false) then raise exception 'Сначала заверши текущую раздачу.'; end if;
    if v_bet is null or v_bet<5 or v_bet>v_balance or v_bet%5<>0 then raise exception 'Ставка от 5 BCoin, кратная 5, не больше баланса.'; end if;
    select jsonb_agg(jsonb_build_object('suit',suit,'rank',rank) order by extensions.gen_random_bytes(4))
      into v_deck
    from unnest(array['♠','♥','♦','♣']) as suits(suit)
    cross join unnest(array['A','2','3','4','5','6','7','8','9','10','J','Q','K']) as ranks(rank);
    v_player:='[]'::jsonb;v_dealer:='[]'::jsonb;
    for v_index in 1..4 loop
      v_card:=v_deck->0;v_deck:=v_deck-0;
      if v_index in (1,2) then v_player:=v_player||jsonb_build_array(v_card);
      else v_dealer:=v_dealer||jsonb_build_array(v_card); end if;
    end loop;
    v_balance:=v_balance-v_bet;
    v_total_blackjack:=v_total_blackjack+1;
    v_blackjack:=jsonb_build_object('active',true,'done',false,'bet',v_bet,'deck',v_deck,'player',v_player,'dealer',v_dealer,'result','Раунд начался · выбери действие.');
    v_player_score:=public.bc_casino_hand_score(v_player);
    v_dealer_score:=public.bc_casino_hand_score(v_dealer);
    if v_player_score=21 then
      if v_dealer_score=21 then
        v_payout:=v_bet;v_bj_result:='НИЧЬЯ · BLACKJACK У ОБОИХ';
      else
        v_payout:=floor(v_bet*2.5)::bigint;v_bj_result:='BLACKJACK · 21 ОЧКО';v_blackjack_wins:=v_blackjack_wins+1;
      end if;
      v_profit:=v_payout-v_bet;v_balance:=least(9000000000000000::bigint,v_balance+v_payout);
      if v_profit>0 then v_earned:=v_earned+v_profit;v_best_win:=greatest(v_best_win,least(9000000000000000::bigint,v_profit));end if;
      v_blackjack:=jsonb_set(jsonb_set(v_blackjack,'{active}','false'::jsonb),'{done}','true'::jsonb);
      v_blackjack:=jsonb_set(v_blackjack,'{result}',to_jsonb(v_bj_result),true);
    elsif v_dealer_score=21 then
      v_blackjack:=jsonb_set(jsonb_set(v_blackjack,'{active}','false'::jsonb),'{done}','true'::jsonb);
      v_blackjack:=jsonb_set(v_blackjack,'{result}',to_jsonb('ДИЛЕР ОТКРЫЛ BLACKJACK'::text),true);
    end if;
    v_result:=jsonb_build_object('blackjack_result',v_blackjack->>'result');
  elsif v_action='blackjack_hit' then
    if not coalesce((v_blackjack->>'active')::boolean,false) then raise exception 'Нет активной раздачи.'; end if;
    v_deck:=v_blackjack->'deck';v_player:=v_blackjack->'player';
    if jsonb_array_length(v_deck)=0 then raise exception 'Колода закончилась.'; end if;
    v_card:=v_deck->0;v_deck:=v_deck-0;v_player:=v_player||jsonb_build_array(v_card);
    v_player_score:=public.bc_casino_hand_score(v_player);
    v_blackjack:=jsonb_set(jsonb_set(jsonb_set(v_blackjack,'{deck}',v_deck,true),'{player}',v_player,true),'{result}',to_jsonb('У тебя '||v_player_score||'. Ещё карту или остановиться?'),true);
    if v_player_score>21 then
      v_blackjack:=jsonb_set(jsonb_set(v_blackjack,'{active}','false'::jsonb),'{done}','true'::jsonb);
      v_blackjack:=jsonb_set(v_blackjack,'{result}',to_jsonb('ПЕРЕБОР · '||v_player_score||' ОЧКОВ'),true);
    end if;
    v_result:=jsonb_build_object('blackjack_result',v_blackjack->>'result');
  elsif v_action='blackjack_stand' then
    if not coalesce((v_blackjack->>'active')::boolean,false) then raise exception 'Нет активной раздачи.'; end if;
    v_bet:=(v_blackjack->>'bet')::integer;
    v_deck:=v_blackjack->'deck';v_player:=v_blackjack->'player';v_dealer:=v_blackjack->'dealer';
    v_player_score:=public.bc_casino_hand_score(v_player);v_dealer_score:=public.bc_casino_hand_score(v_dealer);
    while v_dealer_score<17 and jsonb_array_length(v_deck)>0 loop
      v_card:=v_deck->0;v_deck:=v_deck-0;v_dealer:=v_dealer||jsonb_build_array(v_card);
      v_dealer_score:=public.bc_casino_hand_score(v_dealer);
    end loop;
    if v_dealer_score>21 or v_player_score>v_dealer_score then
      v_payout:=v_bet*2;v_bj_result:='ПОБЕДА · '||v_player_score||' ПРОТИВ '||v_dealer_score;v_blackjack_wins:=v_blackjack_wins+1;
    elsif v_player_score=v_dealer_score then
      v_payout:=v_bet;v_bj_result:='НИЧЬЯ · '||v_player_score||' : '||v_dealer_score;
    else
      v_payout:=0;v_bj_result:='ДИЛЕР ПОБЕДИЛ · '||v_dealer_score||' ПРОТИВ '||v_player_score;
    end if;
    v_profit:=v_payout-v_bet;v_balance:=least(9000000000000000::bigint,v_balance+v_payout);
    if v_profit>0 then v_earned:=v_earned+v_profit;v_best_win:=greatest(v_best_win,least(9000000000000000::bigint,v_profit));end if;
    v_blackjack:=jsonb_set(jsonb_set(jsonb_set(jsonb_set(v_blackjack,'{deck}',v_deck,true),'{dealer}',v_dealer,true),'{active}','false'::jsonb),'{done}','true'::jsonb);
    v_blackjack:=jsonb_set(v_blackjack,'{result}',to_jsonb(v_bj_result),true);
    v_result:=jsonb_build_object('blackjack_result',v_bj_result);
  elsif v_action='market_buy' then
    v_market_id:=p_payload->>'item_id';
    v_cost:=case v_market_id when 'crimson_frame' then 350 when 'inferno_aura' then 500 when 'skull_companion' then 750 when 'blood_tycoon' then 450 else null end;
    if v_cost is null then raise exception 'Неизвестный предмет магазина.'; end if;
    if v_market_id=any(v_market_owned) then raise exception 'Предмет уже куплен.'; end if;
    if v_balance<v_cost then raise exception 'Недостаточно BCoin.'; end if;
    v_balance:=v_balance-v_cost;v_market_owned:=array_append(v_market_owned,v_market_id);v_market_equipped:=array_append(v_market_equipped,v_market_id);
    v_result:=jsonb_build_object('item_id',v_market_id,'cost',v_cost);
  elsif v_action='market_toggle' then
    v_market_id:=p_payload->>'item_id';
    if v_market_id is null or not (v_market_id=any(v_market_owned)) then raise exception 'Предмет не куплен.'; end if;
    if v_market_id=any(v_market_equipped) then v_market_equipped:=array_remove(v_market_equipped,v_market_id);
    else v_market_equipped:=array_append(v_market_equipped,v_market_id); end if;
    v_result:=jsonb_build_object('item_id',v_market_id,'equipped',v_market_id=any(v_market_equipped));
  elsif v_action='collection_toggle' then
    v_market_id:=p_payload->>'item_id';
    if v_market_id is null or not (v_market_id=any(v_collection)) then raise exception 'Предмет не найден в коллекции.'; end if;
    if v_market_id=any(v_collection_equipped) then v_collection_equipped:='{}';
    else v_collection_equipped:=array[v_market_id]; end if;
    v_result:=jsonb_build_object('item_id',v_market_id,'equipped',v_market_id=any(v_collection_equipped));
  elsif v_action='market_event' then
    v_effect:=p_payload->>'event';
    v_cost:=case v_effect when 'rain' then 120 when 'skulls' then 180 when 'alert' then 90 else null end;
    if v_cost is null then raise exception 'Неизвестное событие.'; end if;
    if v_balance<v_cost then raise exception 'Недостаточно BCoin.'; end if;
    v_balance:=v_balance-v_cost;
    v_result:=jsonb_build_object('event',v_effect,'cost',v_cost);
  end if;

  -- Server-owned achievements. Client counters and localStorage never decide
  -- whether a reward is granted.
  if not coalesce((v_achievements->>'spin1')::boolean,false) and v_total_spins>=1 then
    v_achievement_id:='spin1';v_achievement_name:='ПЕРВЫЙ ЗАПУСК';v_achievement_reward:=15;
  elsif not coalesce((v_achievements->>'spin5')::boolean,false) and v_total_spins>=5 then
    v_achievement_id:='spin5';v_achievement_name:='НА РАЗГОНЕ';v_achievement_reward:=25;
  else v_achievement_id:=null; end if;
  if v_achievement_id is not null then
    v_achievements:=jsonb_set(v_achievements,ARRAY[v_achievement_id],'true'::jsonb,true);
    v_balance:=least(9000000000000000::bigint,v_balance+v_achievement_reward);v_earned:=v_earned+v_achievement_reward;
    v_new_achievements:=v_new_achievements||jsonb_build_array(jsonb_build_object('id',v_achievement_id,'name',v_achievement_name,'reward',v_achievement_reward));
  end if;

  -- Check each remaining achievement independently.
  if not coalesce((v_achievements->>'spin5')::boolean,false) and v_total_spins>=5 then
    v_achievements:=jsonb_set(v_achievements,'{spin5}','true'::jsonb,true);v_balance:=least(9000000000000000::bigint,v_balance+25);v_earned:=v_earned+25;
    v_new_achievements:=v_new_achievements||jsonb_build_array(jsonb_build_object('id','spin5','name','НА РАЗГОНЕ','reward',25));
  end if;
  if not coalesce((v_achievements->>'wheel1')::boolean,false) and v_total_wheels>=1 then
    v_achievements:=jsonb_set(v_achievements,'{wheel1}','true'::jsonb,true);v_balance:=least(9000000000000000::bigint,v_balance+15);v_earned:=v_earned+15;
    v_new_achievements:=v_new_achievements||jsonb_build_array(jsonb_build_object('id','wheel1','name','УДАЧНОЕ КОЛЕСО','reward',15));
  end if;
  if not coalesce((v_achievements->>'case1')::boolean,false) and v_total_cases>=1 then
    v_achievements:=jsonb_set(v_achievements,'{case1}','true'::jsonb,true);v_balance:=least(9000000000000000::bigint,v_balance+20);v_earned:=v_earned+20;
    v_new_achievements:=v_new_achievements||jsonb_build_array(jsonb_build_object('id','case1','name','ПЕРВАЯ НАХОДКА','reward',20));
  end if;
  if not coalesce((v_achievements->>'case3')::boolean,false) and v_total_cases>=3 then
    v_achievements:=jsonb_set(v_achievements,'{case3}','true'::jsonb,true);v_balance:=least(9000000000000000::bigint,v_balance+35);v_earned:=v_earned+35;
    v_new_achievements:=v_new_achievements||jsonb_build_array(jsonb_build_object('id','case3','name','ОХОТНИК ЗА ЛУТОМ','reward',35));
  end if;
  if not coalesce((v_achievements->>'jackpot')::boolean,false) and v_jackpots>=1 then
    v_achievements:=jsonb_set(v_achievements,'{jackpot}','true'::jsonb,true);v_balance:=least(9000000000000000::bigint,v_balance+75);v_earned:=v_earned+75;
    v_new_achievements:=v_new_achievements||jsonb_build_array(jsonb_build_object('id','jackpot','name','ДЖЕКПОТ','reward',75));
  end if;
  if not coalesce((v_achievements->>'bj1')::boolean,false) and v_total_blackjack>=1 then
    v_achievements:=jsonb_set(v_achievements,'{bj1}','true'::jsonb,true);v_balance:=least(9000000000000000::bigint,v_balance+20);v_earned:=v_earned+20;
    v_new_achievements:=v_new_achievements||jsonb_build_array(jsonb_build_object('id','bj1','name','ПЕРВАЯ РАЗДАЧА','reward',20));
  end if;
  if not coalesce((v_achievements->>'bj5')::boolean,false) and v_total_blackjack>=5 then
    v_achievements:=jsonb_set(v_achievements,'{bj5}','true'::jsonb,true);v_balance:=least(9000000000000000::bigint,v_balance+45);v_earned:=v_earned+45;
    v_new_achievements:=v_new_achievements||jsonb_build_array(jsonb_build_object('id','bj5','name','КАРТОЧНЫЙ СТОЛ','reward',45));
  end if;
  if not coalesce((v_achievements->>'bjwin')::boolean,false) and v_blackjack_wins>=1 then
    v_achievements:=jsonb_set(v_achievements,'{bjwin}','true'::jsonb,true);v_balance:=least(9000000000000000::bigint,v_balance+50);v_earned:=v_earned+50;
    v_new_achievements:=v_new_achievements||jsonb_build_array(jsonb_build_object('id','bjwin','name','21 ОЧКО','reward',50));
  end if;
  if not coalesce((v_achievements->>'rare')::boolean,false) and v_collection && array['royal','nova','phantom','bloodstar'] then
    v_achievements:=jsonb_set(v_achievements,'{rare}','true'::jsonb,true);v_balance:=least(9000000000000000::bigint,v_balance+45);v_earned:=v_earned+45;
    v_new_achievements:=v_new_achievements||jsonb_build_array(jsonb_build_object('id','rare','name','РЕДКИЙ ЭКЗЕМПЛЯР','reward',45));
  end if;
  if not coalesce((v_achievements->>'collector')::boolean,false) and cardinality(v_collection)>=8 then
    v_achievements:=jsonb_set(v_achievements,'{collector}','true'::jsonb,true);v_balance:=least(9000000000000000::bigint,v_balance+100);v_earned:=v_earned+100;
    v_new_achievements:=v_new_achievements||jsonb_build_array(jsonb_build_object('id','collector','name','ПОЛНАЯ КОЛЛЕКЦИЯ','reward',100));
  end if;

  if jsonb_array_length(v_new_achievements)>0 then
    select string_agg(x->>'name'||' +'||(x->>'reward'),' · ') into v_last_achievement
    from jsonb_array_elements(v_new_achievements) x;
  end if;

  v_delta:=v_balance-v_start_balance;
  if v_delta<>0 then
    update public.bc_coin_accounts set balance=v_balance,
      lifetime_earned=lifetime_earned+greatest(v_delta,0),
      lifetime_spent=lifetime_spent+greatest(-v_delta,0),
      daily_earned=case when daily_date=current_date then daily_earned+greatest(v_delta,0) else greatest(v_delta,0) end,
      daily_date=current_date,updated_at=v_now
    where user_id=v_user returning * into v_coin_account;
    insert into public.bc_coin_ledger(user_id,amount,balance_after,kind,source,source_key,description)
    values(v_user,v_delta,v_coin_account.balance,case when v_delta>0 then 'earn' else 'spend' end,
      'casino','casino:'||p_request_id::text,'BLOOD Casino · '||v_action)
    on conflict(user_id,source_key) do nothing;
  end if;

  update public.bc_casino_accounts set
    wheel_spins=v_wheel_spins,cases_opened=v_cases_opened,
    total_spins=v_total_spins,total_wheels=v_total_wheels,total_cases=v_total_cases,
    total_blackjack=v_total_blackjack,blackjack_wins=v_blackjack_wins,jackpots=v_jackpots,
    earned=v_earned,best_win=v_best_win,collection=v_collection,
    collection_equipped=v_collection_equipped,market_owned=v_market_owned,market_equipped=v_market_equipped,
    achievements=v_achievements,last_achievement=v_last_achievement,blackjack=v_blackjack,
    last_action_at=v_now,updated_at=v_now
  where user_id=v_user;

  -- Public state intentionally excludes the remaining deck and dealer hole card.
  v_public_blackjack:=v_blackjack-'deck';
  if coalesce((v_blackjack->>'active')::boolean,false)
     and jsonb_array_length(coalesce(v_blackjack->'dealer','[]'::jsonb))>1 then
    v_public_dealer:=jsonb_build_array(v_blackjack->'dealer'->0,jsonb_build_object('hidden',true,'rank','0','suit',''));
    v_public_blackjack:=jsonb_set(v_public_blackjack,'{dealer}',v_public_dealer,true);
  end if;
  v_state:=jsonb_build_object(
    'date',to_char(current_date,'YYYY-MM-DD'),
    'balance',v_balance,'spins',v_total_spins,'totalSpins',v_total_spins,
    'cases',v_cases_opened,'wheelSpins',v_wheel_spins,'wheelUsed',v_wheel_spins>=5,
    'collection',to_jsonb(v_collection),'earned',v_earned,'foundToday',v_cases_opened,
    'bestWin',v_best_win,'jackpots',v_jackpots,'totalCases',v_total_cases,
    'totalWheels',v_total_wheels,'totalBlackjack',v_total_blackjack,
    'blackjackWins',v_blackjack_wins,'blackjack',v_public_blackjack,
    'achievements',v_achievements,'lastAchievement',v_last_achievement,
    'marketOwned',to_jsonb(v_market_owned),'marketEquipped',to_jsonb(v_market_equipped),
    'collectionEquipped',to_jsonb(v_collection_equipped)
  );
  v_response:=jsonb_build_object('state',v_state,'result',v_result,'new_achievements',v_new_achievements);
  if v_action<>'load' then
    insert into public.bc_casino_requests(user_id,request_id,action,response)
    values(v_user,p_request_id,v_action,v_response);
    -- The AFTER INSERT season trigger may add token rewards and refresh the cached balance.
    -- Return the final cached response so the first client result matches the account balance.
    select response into v_response
    from public.bc_casino_requests
    where user_id=v_user and request_id=p_request_id;
    update public.bc_casino_requests set response=null
    where user_id=v_user and created_at<clock_timestamp()-interval '7 days' and response is not null;
  end if;
  return v_response;
end;
$$;

create or replace function public.bc_casino_import_legacy(p_state jsonb)
returns jsonb language plpgsql security definer set search_path = ''
as $casino_legacy$
declare
  v_user uuid:=auth.uid();
  v_account public.bc_casino_accounts%rowtype;
  v_balance bigint;
  v_total_spins bigint;
  v_total_wheels bigint;
  v_total_cases bigint;
  v_total_blackjack bigint;
  v_blackjack_wins bigint;
  v_jackpots bigint;
  v_earned bigint;
  v_best_win bigint;
  v_wheel_spins integer;
  v_cases_opened integer;
  v_collection text[];
  v_collection_equipped text[];
  v_market_owned text[];
  v_market_equipped text[];
  v_achievements jsonb;
  v_last_achievement text;
begin
  if v_user is null then raise exception 'Нужно войти в аккаунт.' using errcode='42501'; end if;
  perform 1 from public.profiles p where p.id=v_user for update;
  if not found then raise exception 'Профиль командира не найден.'; end if;
  if public.bc_user_is_restricted('account_lock') then raise exception 'Аккаунт ограничен.' using errcode='42501'; end if;
  if p_state is null or jsonb_typeof(p_state)<>'object' or pg_column_size(p_state)>32768 then
    raise exception 'Некорректное или слишком большое старое сохранение казино.';
  end if;

  insert into public.bc_casino_accounts(user_id) values(v_user) on conflict(user_id) do nothing;
  select * into v_account from public.bc_casino_accounts where user_id=v_user for update;
  if v_account.legacy_imported_at is not null then return jsonb_build_object('imported',false,'reason','already_imported'); end if;
  if v_account.last_action_at is not null or v_account.balance<>0 or v_account.legacy_balance<>0
     or v_account.total_spins<>0 or v_account.total_wheels<>0 or v_account.total_cases<>0
     or v_account.total_blackjack<>0 or v_account.blackjack_wins<>0 or v_account.jackpots<>0
     or v_account.earned<>0 or v_account.best_win<>0
     or cardinality(v_account.collection)>0 or cardinality(v_account.collection_equipped)>0
     or cardinality(v_account.market_owned)>0 or cardinality(v_account.market_equipped)>0
     or v_account.achievements<>'{}'::jsonb then
    return jsonb_build_object('imported',false,'reason','server_progress_exists');
  end if;

  v_balance:=least(10000::bigint,greatest(0,case when coalesce(p_state->>'balance','') ~ '^[0-9]{1,18}$' then (p_state->>'balance')::bigint else 100 end));
  v_total_spins:=least(1000000::bigint,greatest(0,case when coalesce(p_state->>'totalSpins',p_state->>'spins','') ~ '^[0-9]{1,18}$' then coalesce(p_state->>'totalSpins',p_state->>'spins')::bigint else 0 end));
  v_total_wheels:=least(1000000::bigint,greatest(0,case when coalesce(p_state->>'totalWheels','') ~ '^[0-9]{1,18}$' then (p_state->>'totalWheels')::bigint else 0 end));
  v_total_cases:=least(1000000::bigint,greatest(0,case when coalesce(p_state->>'totalCases','') ~ '^[0-9]{1,18}$' then (p_state->>'totalCases')::bigint else 0 end));
  v_total_blackjack:=least(1000000::bigint,greatest(0,case when coalesce(p_state->>'totalBlackjack','') ~ '^[0-9]{1,18}$' then (p_state->>'totalBlackjack')::bigint else 0 end));
  v_blackjack_wins:=least(v_total_blackjack,least(1000000::bigint,greatest(0,case when coalesce(p_state->>'blackjackWins','') ~ '^[0-9]{1,18}$' then (p_state->>'blackjackWins')::bigint else 0 end)));
  v_jackpots:=least(v_total_spins,least(1000000::bigint,greatest(0,case when coalesce(p_state->>'jackpots','') ~ '^[0-9]{1,18}$' then (p_state->>'jackpots')::bigint else 0 end)));
  v_earned:=least(1000000000::bigint,greatest(0,case when coalesce(p_state->>'earned','') ~ '^[0-9]{1,18}$' then (p_state->>'earned')::bigint else 0 end));
  v_best_win:=least(10000::bigint,greatest(0,case when coalesce(p_state->>'bestWin','') ~ '^[0-9]{1,18}$' then (p_state->>'bestWin')::bigint else 0 end));
  v_wheel_spins:=case when p_state->>'date'=to_char(current_date,'YYYY-MM-DD') then
    least(5,greatest(0,case when coalesce(p_state->>'wheelSpins','') ~ '^[0-9]{1,4}$' then (p_state->>'wheelSpins')::integer else case when p_state->>'wheelUsed'='true' then 1 else 0 end end))
    else 0 end;
  v_cases_opened:=case when p_state->>'date'=to_char(current_date,'YYYY-MM-DD') then
    least(3,greatest(0,case when coalesce(p_state->>'cases','') ~ '^[0-9]{1,4}$' then (p_state->>'cases')::integer else 0 end))
    else 0 end;

  v_collection:=case when jsonb_typeof(p_state->'collection')='array' then
    array(select distinct x from jsonb_array_elements_text(p_state->'collection') as e(x)
      where x in ('carbon','signal','frost','ember','royal','nova','phantom','bloodstar') order by x limit 8)
    else '{}'::text[] end;
  v_collection_equipped:=case when jsonb_typeof(p_state->'collectionEquipped')='array' then
    array(select distinct x from jsonb_array_elements_text(p_state->'collectionEquipped') as e(x)
      where x=any(v_collection) order by x limit 8)
    else '{}'::text[] end;
  v_market_owned:=case when jsonb_typeof(p_state->'marketOwned')='array' then
    array(select distinct x from jsonb_array_elements_text(p_state->'marketOwned') as e(x)
      where x in ('crimson_frame','inferno_aura','skull_companion','blood_tycoon') order by x limit 4)
    else '{}'::text[] end;
  v_market_equipped:=case when jsonb_typeof(p_state->'marketEquipped')='array' then
    array(select distinct x from jsonb_array_elements_text(p_state->'marketEquipped') as e(x)
      where x=any(v_market_owned) order by x limit 4)
    else '{}'::text[] end;

  select coalesce(jsonb_object_agg(k,true),'{}'::jsonb) into v_achievements
  from unnest(array['spin1','spin5','wheel1','case1','case3','jackpot','bj1','bj5','bjwin','rare','collector']::text[]) as keys(k)
  where p_state->'achievements'->>k='true';
  v_last_achievement:=left(coalesce(p_state->>'lastAchievement',''),120);

  update public.bc_casino_accounts set
    balance=0,legacy_balance=legacy_balance+v_balance,daily_date=current_date,wheel_spins=v_wheel_spins,cases_opened=v_cases_opened,
    total_spins=v_total_spins,total_wheels=v_total_wheels,total_cases=v_total_cases,
    total_blackjack=v_total_blackjack,blackjack_wins=v_blackjack_wins,jackpots=v_jackpots,
    earned=v_earned,best_win=v_best_win,collection=v_collection,collection_equipped=v_collection_equipped,
    market_owned=v_market_owned,market_equipped=v_market_equipped,achievements=v_achievements,
    last_achievement=v_last_achievement,
    blackjack='{"active":false,"done":true,"bet":0,"deck":[],"player":[],"dealer":[],"result":""}'::jsonb,
    legacy_imported_at=clock_timestamp(),updated_at=clock_timestamp()
  where user_id=v_user;
  return jsonb_build_object('imported',true,'reason','imported');
end;
$casino_legacy$;
