-- BLOODCHAOS ONLINE — Supabase SQL setup
-- Run the whole script in Supabase Dashboard > SQL Editor > New query.
create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text not null unique check (char_length(username) between 3 and 20),
  xp integer not null default 0 check (xp >= 0),
  created_at timestamptz not null default now()
);
create table if not exists public.chat_messages (
  id bigint generated always as identity primary key,
  room_id text not null default 'general' check (room_id in ('general','squad','trade','recruit')),
  user_id uuid not null references public.profiles(id) on delete cascade,
  username text not null,
  content text not null check (char_length(content) between 1 and 1000),
  created_at timestamptz not null default now()
);
create index if not exists chat_messages_room_created_idx on public.chat_messages(room_id, created_at desc);
create table if not exists public.direct_messages (
  id bigint generated always as identity primary key,
  sender_id uuid not null references public.profiles(id) on delete cascade,
  recipient_id uuid not null references public.profiles(id) on delete cascade,
  content text not null check (char_length(content) between 1 and 1000),
  created_at timestamptz not null default now(),
  check (sender_id <> recipient_id)
);
create index if not exists direct_messages_pair_created_idx on public.direct_messages(sender_id, recipient_id, created_at);
create table if not exists public.user_blocks (
  blocker_id uuid not null references public.profiles(id) on delete cascade,
  blocked_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key(blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);
create table if not exists public.user_reports (
  id bigint generated always as identity primary key,
  reporter_id uuid not null references public.profiles(id) on delete cascade,
  reported_id uuid not null references public.profiles(id) on delete cascade,
  reason text not null check (char_length(reason) between 1 and 500),
  created_at timestamptz not null default now(),
  status text not null default 'new' check(status in ('new','reviewed','closed')),
  check (reporter_id <> reported_id)
);
create table if not exists public.xp_ledger (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  amount integer not null check(amount between 1 and 100),
  created_at timestamptz not null default now()
);
create index if not exists xp_ledger_user_day_idx on public.xp_ledger(user_id,created_at);

create or replace function public.bc_create_profile()
returns trigger language plpgsql security definer set search_path=public as $$
declare raw_name text; clean_name text; candidate text;
begin
  raw_name := coalesce(new.raw_user_meta_data->>'username', split_part(new.email,'@',1), 'Commander');
  clean_name := regexp_replace(raw_name, '[^A-Za-zА-Яа-яЁё0-9_]', '', 'g');
  clean_name := left(clean_name, 14);
  if char_length(clean_name)<3 then clean_name := 'Tank'; end if;
  candidate := clean_name;
  while exists(select 1 from public.profiles where lower(username)=lower(candidate)) loop
    candidate := left(clean_name,14)||'_'||substr(replace(gen_random_uuid()::text,'-',''),1,4);
  end loop;
  insert into public.profiles(id,username) values(new.id,candidate) on conflict(id) do nothing;
  return new;
end $$;
drop trigger if exists bc_auth_user_created on auth.users;
create trigger bc_auth_user_created after insert on auth.users for each row execute procedure public.bc_create_profile();

create or replace function public.bc_add_xp(p_amount integer)
returns integer language plpgsql security definer set search_path=public as $$
declare uid uuid; accepted integer; total_today integer; current_total integer;
begin
  uid := auth.uid();
  if uid is null then raise exception 'Authentication required'; end if;
  accepted := greatest(0,least(coalesce(p_amount,0),100));
  select coalesce(sum(amount),0) into total_today from public.xp_ledger
    where user_id=uid and created_at >= date_trunc('day',now());
  accepted := least(accepted,greatest(0,100-total_today));
  if accepted>0 then
    insert into public.xp_ledger(user_id,amount) values(uid,accepted);
    update public.profiles set xp=xp+accepted where id=uid returning xp into current_total;
  else
    select xp into current_total from public.profiles where id=uid;
  end if;
  return coalesce(current_total,0);
end $$;

alter table public.profiles enable row level security;
alter table public.chat_messages enable row level security;
alter table public.direct_messages enable row level security;
alter table public.user_blocks enable row level security;
alter table public.user_reports enable row level security;
alter table public.xp_ledger enable row level security;

drop policy if exists "profiles readable by authenticated" on public.profiles;
create policy "profiles readable by authenticated" on public.profiles for select to authenticated using (true);
drop policy if exists "users update own profile" on public.profiles;
create policy "users update own profile" on public.profiles for update to authenticated using (auth.uid()=id) with check (auth.uid()=id and xp >= 0);
drop policy if exists "authenticated read general chat" on public.chat_messages;
create policy "authenticated read general chat" on public.chat_messages for select to authenticated using (room_id in ('general','squad','trade','recruit'));
drop policy if exists "authenticated send general chat" on public.chat_messages;
create policy "authenticated send general chat" on public.chat_messages for insert to authenticated with check (auth.uid()=user_id and room_id in ('general','squad','trade','recruit') and char_length(content) between 1 and 1000 and username=(select p.username from public.profiles p where p.id=auth.uid()));
drop policy if exists "participants read direct messages" on public.direct_messages;
create policy "participants read direct messages" on public.direct_messages for select to authenticated using ((auth.uid()=sender_id or auth.uid()=recipient_id) and not exists(select 1 from public.user_blocks b where (b.blocker_id=auth.uid() and b.blocked_id=case when auth.uid()=sender_id then recipient_id else sender_id end) or (b.blocker_id=case when auth.uid()=sender_id then recipient_id else sender_id end and b.blocked_id=auth.uid())));
drop policy if exists "send direct messages" on public.direct_messages;
create policy "send direct messages" on public.direct_messages for insert to authenticated with check (auth.uid()=sender_id and not exists(select 1 from public.user_blocks b where (b.blocker_id=sender_id and b.blocked_id=recipient_id) or (b.blocker_id=recipient_id and b.blocked_id=sender_id)));
drop policy if exists "users read own blocks" on public.user_blocks;
create policy "users read own blocks" on public.user_blocks for select to authenticated using (auth.uid()=blocker_id);
drop policy if exists "users create own blocks" on public.user_blocks;
create policy "users create own blocks" on public.user_blocks for insert to authenticated with check (auth.uid()=blocker_id and blocker_id<>blocked_id);
drop policy if exists "users submit reports" on public.user_reports;
create policy "users submit reports" on public.user_reports for insert to authenticated with check (auth.uid()=reporter_id and reporter_id<>reported_id);
drop policy if exists "users read own reports" on public.user_reports;
create policy "users read own reports" on public.user_reports for select to authenticated using (auth.uid()=reporter_id);
drop policy if exists "users read own xp ledger" on public.xp_ledger;
create policy "users read own xp ledger" on public.xp_ledger for select to authenticated using (auth.uid()=user_id);

revoke all on public.xp_ledger from anon, authenticated;
grant select on public.profiles,public.chat_messages,public.direct_messages,public.user_blocks,public.user_reports to authenticated;
grant insert on public.chat_messages,public.direct_messages,public.user_blocks,public.user_reports to authenticated;
grant update(username) on public.profiles to authenticated;
grant execute on function public.bc_add_xp(integer) to authenticated;
grant usage,select on sequence public.chat_messages_id_seq,public.direct_messages_id_seq,public.user_reports_id_seq to authenticated;

-- Enable realtime updates for chat and private messages.
do $$ begin
  alter publication supabase_realtime add table public.chat_messages;
exception when duplicate_object then null;
when undefined_object then null;
end $$;
do $$ begin
  alter publication supabase_realtime add table public.direct_messages;
exception when duplicate_object then null;
when undefined_object then null;
end $$;


-- BLOODCHAOS server-authoritative casino wallet and game actions
-- BLOODCHAOS casino economy: server-owned wallet, game outcomes and idempotent actions.
create extension if not exists pgcrypto;

create table if not exists public.bc_casino_accounts (
  user_id uuid primary key references auth.users(id) on delete cascade,
  balance bigint not null default 100 check (balance between 0 and 9000000000000000),
  daily_date date not null default current_date,
  wheel_spins integer not null default 0 check (wheel_spins between 0 and 5),
  cases_opened integer not null default 0 check (cases_opened between 0 and 3),
  total_spins bigint not null default 0 check (total_spins >= 0),
  total_wheels bigint not null default 0 check (total_wheels >= 0),
  total_cases bigint not null default 0 check (total_cases >= 0),
  total_blackjack bigint not null default 0 check (total_blackjack >= 0),
  blackjack_wins bigint not null default 0 check (blackjack_wins >= 0),
  jackpots bigint not null default 0 check (jackpots >= 0),
  earned bigint not null default 0 check (earned >= 0),
  best_win bigint not null default 0 check (best_win >= 0),
  collection text[] not null default '{}',
  collection_equipped text[] not null default '{}',
  market_owned text[] not null default '{}',
  market_equipped text[] not null default '{}',
  achievements jsonb not null default '{}'::jsonb check (jsonb_typeof(achievements)='object'),
  last_achievement text not null default '',
  blackjack jsonb not null default '{"active":false,"done":true,"bet":0,"deck":[],"player":[],"dealer":[],"result":""}'::jsonb
    check (jsonb_typeof(blackjack)='object'),
  last_action_at timestamptz,
  updated_at timestamptz not null default clock_timestamp()
);
alter table public.bc_casino_accounts enable row level security;
revoke all on public.bc_casino_accounts from public, anon, authenticated;

create table if not exists public.bc_casino_requests (
  user_id uuid not null references auth.users(id) on delete cascade,
  request_id uuid not null,
  action text not null,
  response jsonb,
  created_at timestamptz not null default clock_timestamp(),
  primary key(user_id,request_id)
);
alter table public.bc_casino_requests enable row level security;
revoke all on public.bc_casino_requests from public, anon, authenticated;

create or replace function public.bc_casino_random()
returns double precision
language plpgsql
volatile
set search_path = public, extensions, pg_temp
as $$
declare
  b bytea := gen_random_bytes(4);
begin
  return (
    get_byte(b,0)::numeric*16777216 +
    get_byte(b,1)::numeric*65536 +
    get_byte(b,2)::numeric*256 +
    get_byte(b,3)::numeric
  )::double precision / 4294967296.0;
end;
$$;
revoke all on function public.bc_casino_random() from public, anon, authenticated;

create or replace function public.bc_casino_hand_score(p_hand jsonb)
returns integer
language plpgsql
immutable
set search_path = pg_temp
as $$
declare
  v_card jsonb;
  v_rank text;
  v_total integer := 0;
  v_aces integer := 0;
begin
  for v_card in select value from jsonb_array_elements(coalesce(p_hand,'[]'::jsonb))
  loop
    v_rank:=v_card->>'rank';
    if v_rank='A' then v_total:=v_total+11; v_aces:=v_aces+1;
    elsif v_rank in ('K','Q','J','10') then v_total:=v_total+10;
    else v_total:=v_total+v_rank::integer;
    end if;
  end loop;
  while v_total>21 and v_aces>0 loop
    v_total:=v_total-10; v_aces:=v_aces-1;
  end loop;
  return v_total;
end;
$$;
revoke all on function public.bc_casino_hand_score(jsonb) from public, anon, authenticated;

create or replace function public.bc_casino_action(
  p_action text,
  p_payload jsonb default '{}'::jsonb,
  p_request_id uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions, pg_temp
as $$
declare
  v_user uuid := auth.uid();
  v_now timestamptz := clock_timestamp();
  v_action text := lower(trim(coalesce(p_action,'')));
  v_account public.bc_casino_accounts;
  v_cached jsonb;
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
  v_prizes integer[] := array[10,20,0,50,15,100,25,5,75,0,30,200];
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
  select response into v_cached from public.bc_casino_requests
  where user_id=v_user and request_id=p_request_id;
  if found then
    if v_cached is null then raise exception 'Этот запрос уже обработан. Обнови состояние казино.'; end if;
    return v_cached;
  end if;

  if v_account.daily_date<>current_date then
    update public.bc_casino_accounts
      set daily_date=current_date,
          balance=greatest(balance,100),
          wheel_spins=0,
          cases_opened=0,
          earned=0,
          last_achievement=''
    where user_id=v_user;
    select * into v_account from public.bc_casino_accounts where user_id=v_user for update;
  end if;

  if v_action<>'load' and v_account.last_action_at is not null
     and v_now-v_account.last_action_at<interval '100 milliseconds' then
    raise exception 'Слишком частые действия. Подожди немного.';
  end if;

  v_balance:=v_account.balance;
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
    return jsonb_build_object('state',v_state,'result','{}'::jsonb,'new_achievements','[]'::jsonb);
  end if;

  if v_action='slot' then
    if v_balance<10 then raise exception 'Недостаточно жетонов.'; end if;
    v_balance:=v_balance-10;
    v_total_spins:=v_total_spins+1;
    v_random:=public.bc_casino_random();
    if v_random<0.05 then
      v_roll:=array['☼','☼','☼']; v_payout:=100; v_jackpots:=v_jackpots+1;
      v_result:=jsonb_build_object('triple',true,'pair',false,'payout',v_payout,'roll',to_jsonb(v_roll),
        'message','Три одинаковых символа · +100 жетонов');
    elsif v_random<0.30 then
      v_symbol_index:=floor(public.bc_casino_random()*array_length(v_symbols,1))::integer+1;
      v_other_index:=(v_symbol_index % array_length(v_symbols,1))+1;
      v_roll:=array[v_symbols[v_symbol_index],v_symbols[v_symbol_index],v_symbols[v_other_index]];
      v_payout:=20;
      v_result:=jsonb_build_object('triple',false,'pair',true,'payout',v_payout,'roll',to_jsonb(v_roll),
        'message','Пара символов · +20 жетонов');
    else
      v_symbol_index:=floor(public.bc_casino_random()*array_length(v_symbols,1))::integer+1;
      v_other_index:=(v_symbol_index % array_length(v_symbols,1))+1;
      v_roll:=array[v_symbols[v_symbol_index],v_symbols[v_other_index],v_symbols[(v_other_index % array_length(v_symbols,1))+1]];
      v_result:=jsonb_build_object('triple',false,'pair',false,'payout',0,'roll',to_jsonb(v_roll),
        'message','Совпадений нет · 0 жетонов');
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
      if v_balance<v_cost then raise exception 'Недостаточно жетонов.'; end if;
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
    if v_bet is null or v_bet<5 or v_bet>v_balance or v_bet%5<>0 then raise exception 'Ставка от 5 жетонов, кратная 5, не больше баланса.'; end if;
    select jsonb_agg(jsonb_build_object('suit',suit,'rank',rank) order by gen_random_bytes(4))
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
      v_blackjack:=jsonb_set(v_blackjack,'{result}',to_jsonb('ДИЛЕР ОТКРЫЛ BLACKJACK'),true);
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
    if v_balance<v_cost then raise exception 'Недостаточно жетонов.'; end if;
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
    if v_balance<v_cost then raise exception 'Недостаточно жетонов.'; end if;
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

  update public.bc_casino_accounts set
    balance=v_balance,wheel_spins=v_wheel_spins,cases_opened=v_cases_opened,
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
  insert into public.bc_casino_requests(user_id,request_id,action,response)
  values(v_user,p_request_id,v_action,v_response);
  update public.bc_casino_requests set response=null
  where user_id=v_user and created_at<clock_timestamp()-interval '7 days' and response is not null;
  return v_response;
end;
$$;

revoke all on function public.bc_casino_action(text,jsonb,uuid) from public, anon, authenticated;
grant execute on function public.bc_casino_action(text,jsonb,uuid) to authenticated;



-- BLOODCHAOS pet progression server authority (2026-12-14)
-- BLOODCHAOS pet progression: server-owned XP, rations, energy, cooldowns and daily rewards.
create extension if not exists pgcrypto;

create table if not exists public.bc_pet_accounts (
  user_id uuid primary key references auth.users(id) on delete cascade,
  level integer not null default 1 check (level between 1 and 50),
  xp integer not null default 0 check (xp between 0 and 99),
  rations integer not null default 25 check (rations between 0 and 9999),
  bond integer not null default 0 check (bond >= 0),
  happiness integer not null default 82 check (happiness between 0 and 100),
  energy integer not null default 100 check (energy between 0 and 100),
  energy_updated_at timestamptz not null default clock_timestamp(),
  plays bigint not null default 0 check (plays >= 0),
  feeds bigint not null default 0 check (feeds >= 0),
  dances bigint not null default 0 check (dances >= 0),
  tricks bigint not null default 0 check (tricks >= 0),
  skin text not null default 'standard' check (skin in ('standard','carbon','frost','inferno','royal')),
  accessory text not null default 'none' check (accessory in ('none','crown','glasses','armor','santa')),
  daily_gift_date date,
  play_at timestamptz,
  social_at timestamptz,
  secret_events bigint not null default 0 check (secret_events >= 0),
  secret_at timestamptz,
  patrol_at timestamptz,
  patrols bigint not null default 0 check (patrols >= 0),
  routine_date date not null default current_date,
  routine_actions text[] not null default '{}',
  routine_claimed boolean not null default false,
  training_date date not null default current_date,
  training_active boolean not null default false,
  training_round integer not null default 0 check (training_round between 0 and 3),
  training_hits integer not null default 0 check (training_hits between 0 and 3),
  training_target integer not null default -1 check (training_target between -1 and 2),
  training_claimed boolean not null default false,
  expedition_date date not null default current_date,
  expedition_active boolean not null default false,
  expedition_step integer not null default 0 check (expedition_step between 0 and 3),
  expedition_score integer not null default 0 check (expedition_score between 0 and 6),
  expedition_log jsonb not null default '[]'::jsonb check (jsonb_typeof(expedition_log)='array'),
  expedition_claimed boolean not null default false,
  achievements text[] not null default '{}',
  last_action_at timestamptz,
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default clock_timestamp()
);
alter table public.bc_pet_accounts enable row level security;
revoke all on public.bc_pet_accounts from public, anon, authenticated;

create table if not exists public.bc_pet_requests (
  user_id uuid not null references auth.users(id) on delete cascade,
  request_id uuid not null,
  action text not null,
  response jsonb,
  created_at timestamptz not null default clock_timestamp(),
  primary key(user_id,request_id)
);
alter table public.bc_pet_requests enable row level security;
revoke all on public.bc_pet_requests from public, anon, authenticated;

create or replace function public.bc_pet_random()
returns double precision
language plpgsql
volatile
set search_path = ''
as $pet$
declare b bytea := extensions.gen_random_bytes(4);
begin
  return (
    get_byte(b,0)::numeric*16777216 +
    get_byte(b,1)::numeric*65536 +
    get_byte(b,2)::numeric*256 +
    get_byte(b,3)::numeric
  )::double precision / 4294967296.0;
end;
$pet$;
revoke all on function public.bc_pet_random() from public, anon, authenticated;

create or replace function public.bc_pet_action(
  p_action text,
  p_payload jsonb default '{}'::jsonb,
  p_request_id uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $pet$
declare
  v_user uuid := auth.uid();
  v_now timestamptz := clock_timestamp();
  v_action text := lower(trim(coalesce(p_action,'')));
  v_account public.bc_pet_accounts;
  v_cached jsonb;
  v_regen_points integer;
  v_energy integer;
  v_energy_updated_at timestamptz;
  v_level integer;
  v_xp integer;
  v_rations integer;
  v_bond integer;
  v_happiness integer;
  v_plays bigint;
  v_feeds bigint;
  v_dances bigint;
  v_tricks bigint;
  v_skin text;
  v_accessory text;
  v_daily_gift_date date;
  v_play_at timestamptz;
  v_social_at timestamptz;
  v_secret_events bigint;
  v_secret_at timestamptz;
  v_patrol_at timestamptz;
  v_patrols bigint;
  v_routine_date date;
  v_routine_actions text[];
  v_routine_claimed boolean;
  v_training_date date;
  v_training_active boolean;
  v_training_round integer;
  v_training_hits integer;
  v_training_target integer;
  v_training_claimed boolean;
  v_training_hit boolean;
  v_expedition_date date;
  v_expedition_active boolean;
  v_expedition_step integer;
  v_expedition_score integer;
  v_expedition_log jsonb;
  v_expedition_claimed boolean;
  v_achievements text[];
  v_result jsonb := '{}'::jsonb;
  v_response jsonb;
  v_roll double precision;
  v_amount integer;
  v_choice text;
  v_target integer;
  v_action_key text;
  v_xp_gain integer := 0;
  v_ration_gain integer := 0;
  v_bond_gain integer := 0;
  v_happiness_gain integer := 0;
  v_energy_gain integer := 0;
  v_routine_reward boolean := false;
  v_state jsonb;
begin
  if v_user is null then raise exception 'Нужно войти в аккаунт.'; end if;
  if p_request_id is null then raise exception 'Missing pet request id'; end if;
  if p_payload is null or jsonb_typeof(p_payload)<>'object' then raise exception 'Invalid pet payload'; end if;
  if v_action not in ('load','feed','play','dance','sing','trick','gift','secret_event','patrol',
                      'training_start','training_shoot','expedition_start','expedition_choose','cosmetic_update') then
    raise exception 'Unknown pet action';
  end if;

  insert into public.bc_pet_accounts(user_id) values(v_user)
  on conflict(user_id) do nothing;
  select * into v_account from public.bc_pet_accounts where user_id=v_user for update;

  if v_action<>'load' then
    select response into v_cached from public.bc_pet_requests
    where user_id=v_user and request_id=p_request_id;
    if found then
      if v_cached is null then raise exception 'Этот запрос уже обработан. Обнови состояние питомца.'; end if;
      return v_cached;
    end if;
  end if;

  v_level:=v_account.level; v_xp:=v_account.xp; v_rations:=v_account.rations;
  v_bond:=v_account.bond; v_happiness:=v_account.happiness;
  v_energy:=v_account.energy; v_energy_updated_at:=v_account.energy_updated_at;
  v_plays:=v_account.plays; v_feeds:=v_account.feeds; v_dances:=v_account.dances; v_tricks:=v_account.tricks;
  v_skin:=v_account.skin; v_accessory:=v_account.accessory; v_daily_gift_date:=v_account.daily_gift_date;
  v_play_at:=v_account.play_at; v_social_at:=v_account.social_at; v_secret_events:=v_account.secret_events; v_secret_at:=v_account.secret_at;
  v_patrol_at:=v_account.patrol_at; v_patrols:=v_account.patrols;
  v_routine_date:=v_account.routine_date; v_routine_actions:=v_account.routine_actions;
  v_routine_claimed:=v_account.routine_claimed;
  v_training_date:=v_account.training_date; v_training_active:=v_account.training_active;
  v_training_round:=v_account.training_round; v_training_hits:=v_account.training_hits;
  v_training_target:=v_account.training_target; v_training_claimed:=v_account.training_claimed;
  v_expedition_date:=v_account.expedition_date; v_expedition_active:=v_account.expedition_active;
  v_expedition_step:=v_account.expedition_step; v_expedition_score:=v_account.expedition_score;
  v_expedition_log:=v_account.expedition_log; v_expedition_claimed:=v_account.expedition_claimed;
  v_achievements:=v_account.achievements;

  -- Energy regenerates only from server time: one point every five minutes.
  v_regen_points:=greatest(0,floor(extract(epoch from (v_now-v_energy_updated_at))/300)::integer);
  if v_regen_points>0 then
    v_energy:=least(100,v_energy+v_regen_points);
    v_energy_updated_at:=v_energy_updated_at+make_interval(secs=>v_regen_points*300);
    if v_energy=100 then v_energy_updated_at:=v_now; end if;
  end if;

  if v_routine_date<>current_date then
    v_routine_date:=current_date; v_routine_actions:='{}'; v_routine_claimed:=false;
  end if;
  if v_training_date<>current_date then
    v_training_date:=current_date; v_training_active:=false; v_training_round:=0;
    v_training_hits:=0; v_training_target:=-1; v_training_claimed:=false;
  end if;
  if v_expedition_date<>current_date then
    v_expedition_date:=current_date; v_expedition_active:=false; v_expedition_step:=0;
    v_expedition_score:=0; v_expedition_log:='[]'::jsonb; v_expedition_claimed:=false;
  end if;

  if v_action<>'load' then
    if v_account.last_action_at is not null and v_now-v_account.last_action_at<interval '100 milliseconds' then
      raise exception 'Слишком частые действия. Подожди немного.';
    end if;

    if v_action in ('dance','sing','trick') then
      if v_social_at is not null and v_now-v_social_at<interval '3 seconds' then raise exception 'Небольшая пауза между действиями питомца.'; end if;
      v_social_at:=v_now;
    end if;

    if v_action='feed' then
      if v_rations<10 then raise exception 'Недостаточно пайков.'; end if;
      v_rations:=v_rations-10; v_feeds:=v_feeds+1; v_xp_gain:=20; v_happiness_gain:=16; v_energy_gain:=5; v_bond_gain:=2;
      v_achievements:=array(select distinct x from unnest(v_achievements||array['first','friend']) x);
      v_action_key:='feed';
    elsif v_action='play' then
      if v_energy<10 then raise exception 'Недостаточно энергии.'; end if;
      if v_play_at is not null and v_now-v_play_at<interval '45 seconds' then raise exception 'Нужно немного передохнуть перед следующей игрой.'; end if;
      v_energy:=v_energy-10; v_energy_updated_at:=v_now; v_plays:=v_plays+1;
      v_happiness_gain:=8; v_bond_gain:=4; v_xp_gain:=12; v_play_at:=v_now; v_action_key:='play';
      if v_plays>=10 then v_achievements:=array(select distinct x from unnest(v_achievements||array['plays10']) x); end if;
    elsif v_action='dance' then
      v_dances:=v_dances+1; v_happiness_gain:=4; v_bond_gain:=1; v_action_key:='dance';
    elsif v_action='sing' then
      v_dances:=v_dances+1; v_happiness_gain:=3; v_action_key:='sing';
    elsif v_action='trick' then
      v_tricks:=v_tricks+1; v_bond_gain:=2; v_happiness_gain:=5; v_action_key:='trick';
    elsif v_action='gift' then
      if v_daily_gift_date=current_date then raise exception 'Сегодня подарок уже получен.'; end if;
      v_daily_gift_date:=current_date; v_ration_gain:=12; v_happiness_gain:=5; v_action_key:='gift';
    elsif v_action='secret_event' then
      if v_secret_at is not null and v_now-v_secret_at<interval '10 minutes' then raise exception 'Секретное событие скоро восстановится. Загляни позже.'; end if;
      v_secret_at:=v_now; v_secret_events:=v_secret_events+1; v_roll:=public.bc_pet_random();
      if v_roll<0.20 then v_ration_gain:=8;
      elsif v_roll<0.40 then v_happiness_gain:=12;
      elsif v_roll<0.60 then v_xp_gain:=10;
      elsif v_roll<0.80 then v_bond_gain:=3;
      end if;
      v_action_key:='secret';
      if v_secret_events>=5 then v_achievements:=array(select distinct x from unnest(v_achievements||array['secret5']) x); end if;
    elsif v_action='patrol' then
      if v_patrol_at is not null and v_now-v_patrol_at<interval '2 hours' then raise exception 'Патруль ещё не вернулся.'; end if;
      v_patrol_at:=v_now; v_patrols:=v_patrols+1; v_roll:=public.bc_pet_random();
      if v_roll<0.25 then v_ration_gain:=5+floor(public.bc_pet_random()*6)::integer;
      elsif v_roll<0.50 then v_xp_gain:=12+floor(public.bc_pet_random()*9)::integer;
      elsif v_roll<0.75 then v_bond_gain:=2+floor(public.bc_pet_random()*3)::integer; v_happiness_gain:=8;
      else v_ration_gain:=4+floor(public.bc_pet_random()*5)::integer; v_happiness_gain:=5;
      end if;
      v_action_key:='patrol';
      if v_patrols>=10 then v_achievements:=array(select distinct x from unnest(v_achievements||array['patrol10']) x); end if;
    elsif v_action='training_start' then
      if v_training_claimed or v_training_active then raise exception 'Сегодняшняя тренировка уже начата или завершена.'; end if;
      v_training_active:=true; v_training_round:=0; v_training_hits:=0;
      v_training_target:=floor(public.bc_pet_random()*3)::integer; v_action_key:=null;
    elsif v_action='training_shoot' then
      if not v_training_active or v_training_round>=3 then raise exception 'Сначала начни тренировку.'; end if;
      v_target:=coalesce((p_payload->>'target')::integer,-1);
      if v_target<0 or v_target>2 then raise exception 'Некорректная мишень.'; end if;
      v_training_hit:=v_target=v_training_target;
      if v_training_hit then v_training_hits:=v_training_hits+1; end if;
      v_training_round:=v_training_round+1;
      if v_training_round>=3 then
        v_training_active:=false; v_training_claimed:=true;
        v_xp_gain:=v_training_hits*8+case when v_training_hits=3 then 15 else 0 end;
        v_ration_gain:=v_training_hits*4+case when v_training_hits=3 then 10 else 0 end;
        v_bond_gain:=v_training_hits*2;
        if v_training_hits=3 then v_achievements:=array(select distinct x from unnest(v_achievements||array['marksman']) x); end if;
      else
        v_training_target:=floor(public.bc_pet_random()*3)::integer;
        while v_training_target=v_target loop v_training_target:=(v_training_target+1+floor(public.bc_pet_random()*2)::integer)%3; end loop;
      end if;
      v_action_key:=null;
    elsif v_action='expedition_start' then
      if v_expedition_claimed or v_expedition_active then raise exception 'Операция на сегодня уже начата или завершена.'; end if;
      if v_energy<12 then raise exception 'Недостаточно энергии.'; end if;
      v_energy:=v_energy-12; v_energy_updated_at:=v_now; v_expedition_active:=true;
      v_expedition_step:=0; v_expedition_score:=0; v_expedition_log:='[]'::jsonb; v_action_key:=null;
    elsif v_action='expedition_choose' then
      if not v_expedition_active or v_expedition_step>=3 then raise exception 'Сначала начни операцию.'; end if;
      v_choice:=coalesce(p_payload->>'choice','');
      if v_choice not in ('stealth','scout','rush') then raise exception 'Некорректная тактика.'; end if;
      v_roll:=public.bc_pet_random();
      if v_expedition_step=0 then
        v_amount:=case v_choice when 'stealth' then 82 when 'scout' then 66 else 48 end;
      elsif v_expedition_step=1 then
        v_amount:=case v_choice when 'stealth' then 57 when 'scout' then 84 else 55 end;
      else
        v_amount:=case v_choice when 'stealth' then 58 when 'scout' then 68 else 78 end;
      end if;
      if v_roll<v_amount/100.0 then v_target:=2;
      elsif v_roll<(v_amount+13)/100.0 then v_target:=1;
      else v_target:=0;
      end if;
      v_expedition_score:=v_expedition_score+v_target;
      v_expedition_log:=v_expedition_log||jsonb_build_array(jsonb_build_object('step',v_expedition_step+1,'choice',v_choice,'points',v_target));
      v_expedition_step:=v_expedition_step+1;
      if v_expedition_step>=3 then
        v_expedition_active:=false; v_expedition_claimed:=true;
        v_xp_gain:=18+v_expedition_score*7; v_ration_gain:=8+v_expedition_score*3;
        v_bond_gain:=1+v_expedition_score; v_happiness_gain:=4;
        v_achievements:=array(select distinct x from unnest(v_achievements||array['expedition1']) x);
      end if;
      v_action_key:=null;
    elsif v_action='cosmetic_update' then
      v_choice:=coalesce(p_payload->>'skin',v_skin);
      if v_choice not in ('standard','carbon','frost','inferno','royal') then raise exception 'Некорректный камуфляж.'; end if;
      if v_level<case v_choice when 'standard' then 1 when 'carbon' then 5 when 'frost' then 12 when 'inferno' then 20 else 30 end then raise exception 'Этот камуфляж ещё закрыт.'; end if;
      v_skin:=v_choice;
      v_choice:=coalesce(p_payload->>'accessory',v_accessory);
      if v_choice not in ('none','crown','glasses','armor','santa') then raise exception 'Некорректный аксессуар.'; end if;
      if v_level<case v_choice when 'none' then 1 when 'crown' then 6 when 'glasses' then 11 when 'armor' then 21 else 1 end then raise exception 'Этот аксессуар ещё закрыт.'; end if;
      v_accessory:=v_choice; v_action_key:=null;
    end if;

    v_xp:=v_xp+v_xp_gain;
    while v_xp>=100 and v_level<50 loop v_xp:=v_xp-100; v_level:=v_level+1; v_happiness:=least(100,v_happiness+5); end loop;
    if v_level>=50 then v_xp:=least(99,v_xp); end if;
    if v_level>=5 then v_achievements:=array(select distinct x from unnest(v_achievements||array['level5']) x); end if;
    if v_level>=12 then v_achievements:=array(select distinct x from unnest(v_achievements||array['level12']) x); end if;
    if v_level>=20 then v_achievements:=array(select distinct x from unnest(v_achievements||array['level20']) x); end if;
    if v_level>=36 then v_achievements:=array(select distinct x from unnest(v_achievements||array['level36']) x); end if;
    v_rations:=least(9999,v_rations+v_ration_gain);
    v_bond:=v_bond+v_bond_gain;
    v_happiness:=least(100,greatest(0,v_happiness+v_happiness_gain));
    v_energy:=least(100,greatest(0,v_energy+v_energy_gain));

    if v_action_key is not null then
      if v_routine_actions is null then v_routine_actions:='{}'; end if;
      if not (v_action_key=any(v_routine_actions)) then v_routine_actions:=array_append(v_routine_actions,v_action_key); end if;
      if cardinality(v_routine_actions)>=3 and not v_routine_claimed then
        v_routine_claimed:=true; v_routine_reward:=true;
        v_xp:=v_xp+25;
        while v_xp>=100 and v_level<50 loop v_xp:=v_xp-100; v_level:=v_level+1; v_happiness:=least(100,v_happiness+5); end loop;
        if v_level>=50 then v_xp:=least(99,v_xp); end if;
        if v_level>=5 then v_achievements:=array(select distinct x from unnest(v_achievements||array['level5']) x); end if;
        if v_level>=12 then v_achievements:=array(select distinct x from unnest(v_achievements||array['level12']) x); end if;
        if v_level>=20 then v_achievements:=array(select distinct x from unnest(v_achievements||array['level20']) x); end if;
        if v_level>=36 then v_achievements:=array(select distinct x from unnest(v_achievements||array['level36']) x); end if;
        v_rations:=least(9999,v_rations+10); v_bond:=v_bond+3;
        v_achievements:=array(select distinct x from unnest(v_achievements||array['routine3']) x);
      end if;
    end if;
  end if;

  update public.bc_pet_accounts set
    level=v_level,xp=v_xp,rations=v_rations,bond=v_bond,happiness=v_happiness,
    energy=v_energy,energy_updated_at=v_energy_updated_at,plays=v_plays,feeds=v_feeds,dances=v_dances,tricks=v_tricks,
    skin=v_skin,accessory=v_accessory,daily_gift_date=v_daily_gift_date,play_at=v_play_at,social_at=v_social_at,
    secret_events=v_secret_events,secret_at=v_secret_at,patrol_at=v_patrol_at,patrols=v_patrols,
    routine_date=v_routine_date,routine_actions=v_routine_actions,routine_claimed=v_routine_claimed,
    training_date=v_training_date,training_active=v_training_active,training_round=v_training_round,
    training_hits=v_training_hits,training_target=v_training_target,training_claimed=v_training_claimed,
    expedition_date=v_expedition_date,expedition_active=v_expedition_active,expedition_step=v_expedition_step,
    expedition_score=v_expedition_score,expedition_log=v_expedition_log,expedition_claimed=v_expedition_claimed,
    achievements=v_achievements,last_action_at=case when v_action='load' then v_account.last_action_at else v_now end,
    updated_at=v_now
  where user_id=v_user;

  v_state:=jsonb_build_object(
    'level',v_level,'xp',v_xp,'rations',v_rations,'bond',v_bond,'happiness',v_happiness,
    'energy',v_energy,'energyAt',extract(epoch from v_energy_updated_at)*1000,
    'plays',v_plays,'feeds',v_feeds,'dances',v_dances,'tricks',v_tricks,
    'skin',v_skin,'accessory',v_accessory,'dailyGift',case when v_daily_gift_date=current_date then to_char(current_date,'YYYY-MM-DD') else '' end,
    'missionDate',to_char(current_date,'YYYY-MM-DD'),'missionPlays',0,
    'secretEvents',v_secret_events,'secretAt',coalesce(extract(epoch from v_secret_at)*1000,0),'patrolAt',coalesce(extract(epoch from v_patrol_at)*1000,0),'patrols',v_patrols,
    'routineDate',to_char(v_routine_date,'YYYY-MM-DD'),'routineActions',to_jsonb(v_routine_actions),'routineClaimed',v_routine_claimed,
    'trainingDate',to_char(v_training_date,'YYYY-MM-DD'),'trainingActive',v_training_active,
    'trainingRound',v_training_round,'trainingHits',v_training_hits,'trainingTarget',-1,'trainingClaimed',v_training_claimed,
    'expeditionDate',to_char(v_expedition_date,'YYYY-MM-DD'),'expeditionActive',v_expedition_active,
    'expeditionStep',v_expedition_step,'expeditionScore',v_expedition_score,'expeditionLog',v_expedition_log,'expeditionClaimed',v_expedition_claimed,
    'achievements',to_jsonb(v_achievements)
  );
  v_result:=jsonb_build_object('routineReward',v_routine_reward,'xpGain',v_xp_gain,'rationsGain',v_ration_gain,
    'bondGain',v_bond_gain,'happinessGain',v_happiness_gain,'energyGain',v_energy_gain,
    'trainingHit',case when v_action='training_shoot' then v_training_hit else null end,
    'trainingFinished',v_action='training_shoot' and v_training_claimed,
    'expeditionFinished',v_action='expedition_choose' and v_expedition_claimed);
  v_response:=jsonb_build_object('state',v_state,'result',v_result);
  if v_action<>'load' then
    insert into public.bc_pet_requests(user_id,request_id,action,response) values(v_user,p_request_id,v_action,v_response);
    update public.bc_pet_requests set response=null
    where user_id=v_user and created_at<clock_timestamp()-interval '7 days' and response is not null;
  end if;
  return v_response;
end;
$pet$;

revoke all on function public.bc_pet_action(text,jsonb,uuid) from public, anon, authenticated;
grant execute on function public.bc_pet_action(text,jsonb,uuid) to authenticated;










-- BLOODCHAOS final security migration sync 2026-12-14

-- BLOODCHAOS casino economy: server-owned wallet, game outcomes and idempotent actions.
create extension if not exists pgcrypto;

create table if not exists public.bc_casino_accounts (
  user_id uuid primary key references auth.users(id) on delete cascade,
  balance bigint not null default 100 check (balance between 0 and 9000000000000000),
  daily_date date not null default current_date,
  wheel_spins integer not null default 0 check (wheel_spins between 0 and 5),
  cases_opened integer not null default 0 check (cases_opened between 0 and 3),
  total_spins bigint not null default 0 check (total_spins >= 0),
  total_wheels bigint not null default 0 check (total_wheels >= 0),
  total_cases bigint not null default 0 check (total_cases >= 0),
  total_blackjack bigint not null default 0 check (total_blackjack >= 0),
  blackjack_wins bigint not null default 0 check (blackjack_wins >= 0),
  jackpots bigint not null default 0 check (jackpots >= 0),
  earned bigint not null default 0 check (earned >= 0),
  best_win bigint not null default 0 check (best_win >= 0),
  collection text[] not null default '{}',
  collection_equipped text[] not null default '{}',
  market_owned text[] not null default '{}',
  market_equipped text[] not null default '{}',
  achievements jsonb not null default '{}'::jsonb check (jsonb_typeof(achievements)='object'),
  last_achievement text not null default '',
  blackjack jsonb not null default '{"active":false,"done":true,"bet":0,"deck":[],"player":[],"dealer":[],"result":""}'::jsonb
    check (jsonb_typeof(blackjack)='object'),
  last_action_at timestamptz,
  updated_at timestamptz not null default clock_timestamp()
);
alter table public.bc_casino_accounts enable row level security;
revoke all on public.bc_casino_accounts from public, anon, authenticated;

create table if not exists public.bc_casino_requests (
  user_id uuid not null references auth.users(id) on delete cascade,
  request_id uuid not null,
  action text not null,
  response jsonb,
  created_at timestamptz not null default clock_timestamp(),
  primary key(user_id,request_id)
);
alter table public.bc_casino_requests enable row level security;
revoke all on public.bc_casino_requests from public, anon, authenticated;

create or replace function public.bc_casino_random()
returns double precision
language plpgsql
volatile
set search_path = public, extensions, pg_temp
as $$
declare
  b bytea := gen_random_bytes(4);
begin
  return (
    get_byte(b,0)::numeric*16777216 +
    get_byte(b,1)::numeric*65536 +
    get_byte(b,2)::numeric*256 +
    get_byte(b,3)::numeric
  )::double precision / 4294967296.0;
end;
$$;
revoke all on function public.bc_casino_random() from public, anon, authenticated;

create or replace function public.bc_casino_hand_score(p_hand jsonb)
returns integer
language plpgsql
immutable
set search_path = pg_temp
as $$
declare
  v_card jsonb;
  v_rank text;
  v_total integer := 0;
  v_aces integer := 0;
begin
  for v_card in select value from jsonb_array_elements(coalesce(p_hand,'[]'::jsonb))
  loop
    v_rank:=v_card->>'rank';
    if v_rank='A' then v_total:=v_total+11; v_aces:=v_aces+1;
    elsif v_rank in ('K','Q','J','10') then v_total:=v_total+10;
    else v_total:=v_total+v_rank::integer;
    end if;
  end loop;
  while v_total>21 and v_aces>0 loop
    v_total:=v_total-10; v_aces:=v_aces-1;
  end loop;
  return v_total;
end;
$$;
revoke all on function public.bc_casino_hand_score(jsonb) from public, anon, authenticated;

create or replace function public.bc_casino_action(
  p_action text,
  p_payload jsonb default '{}'::jsonb,
  p_request_id uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions, pg_temp
as $$
declare
  v_user uuid := auth.uid();
  v_now timestamptz := clock_timestamp();
  v_action text := lower(trim(coalesce(p_action,'')));
  v_account public.bc_casino_accounts;
  v_cached jsonb;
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
  v_prizes integer[] := array[10,20,0,50,15,100,25,5,75,0,30,200];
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
  perform public.bc_assert_account_active();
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
  select response into v_cached from public.bc_casino_requests
  where user_id=v_user and request_id=p_request_id;
  if found then
    if v_cached is null then raise exception 'Этот запрос уже обработан. Обнови состояние казино.'; end if;
    return v_cached;
  end if;

  if v_account.daily_date<>current_date then
    update public.bc_casino_accounts
      set daily_date=current_date,
          balance=greatest(balance,100),
          wheel_spins=0,
          cases_opened=0,
          earned=0,
          last_achievement=''
    where user_id=v_user;
    select * into v_account from public.bc_casino_accounts where user_id=v_user for update;
  end if;

  if v_action<>'load' and v_account.last_action_at is not null
     and v_now-v_account.last_action_at<interval '100 milliseconds' then
    raise exception 'Слишком частые действия. Подожди немного.';
  end if;

  v_balance:=v_account.balance;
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
    return jsonb_build_object('state',v_state,'result','{}'::jsonb,'new_achievements','[]'::jsonb);
  end if;

  if v_action='slot' then
    if v_balance<10 then raise exception 'Недостаточно жетонов.'; end if;
    v_balance:=v_balance-10;
    v_total_spins:=v_total_spins+1;
    v_random:=public.bc_casino_random();
    if v_random<0.05 then
      v_roll:=array['☼','☼','☼']; v_payout:=100; v_jackpots:=v_jackpots+1;
      v_result:=jsonb_build_object('triple',true,'pair',false,'payout',v_payout,'roll',to_jsonb(v_roll),
        'message','Три одинаковых символа · +100 жетонов');
    elsif v_random<0.30 then
      v_symbol_index:=floor(public.bc_casino_random()*array_length(v_symbols,1))::integer+1;
      v_other_index:=(v_symbol_index % array_length(v_symbols,1))+1;
      v_roll:=array[v_symbols[v_symbol_index],v_symbols[v_symbol_index],v_symbols[v_other_index]];
      v_payout:=20;
      v_result:=jsonb_build_object('triple',false,'pair',true,'payout',v_payout,'roll',to_jsonb(v_roll),
        'message','Пара символов · +20 жетонов');
    else
      v_symbol_index:=floor(public.bc_casino_random()*array_length(v_symbols,1))::integer+1;
      v_other_index:=(v_symbol_index % array_length(v_symbols,1))+1;
      v_roll:=array[v_symbols[v_symbol_index],v_symbols[v_other_index],v_symbols[(v_other_index % array_length(v_symbols,1))+1]];
      v_result:=jsonb_build_object('triple',false,'pair',false,'payout',0,'roll',to_jsonb(v_roll),
        'message','Совпадений нет · 0 жетонов');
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
      if v_balance<v_cost then raise exception 'Недостаточно жетонов.'; end if;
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
    if v_bet is null or v_bet<5 or v_bet>v_balance or v_bet%5<>0 then raise exception 'Ставка от 5 жетонов, кратная 5, не больше баланса.'; end if;
    select jsonb_agg(jsonb_build_object('suit',suit,'rank',rank) order by gen_random_bytes(4))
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
      v_blackjack:=jsonb_set(v_blackjack,'{result}',to_jsonb('ДИЛЕР ОТКРЫЛ BLACKJACK'),true);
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
    if v_balance<v_cost then raise exception 'Недостаточно жетонов.'; end if;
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
    if v_balance<v_cost then raise exception 'Недостаточно жетонов.'; end if;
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

  update public.bc_casino_accounts set
    balance=v_balance,wheel_spins=v_wheel_spins,cases_opened=v_cases_opened,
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
  insert into public.bc_casino_requests(user_id,request_id,action,response)
  values(v_user,p_request_id,v_action,v_response);
  update public.bc_casino_requests set response=null
  where user_id=v_user and created_at<clock_timestamp()-interval '7 days' and response is not null;
  return v_response;
end;
$$;

revoke all on function public.bc_casino_action(text,jsonb,uuid) from public, anon, authenticated;
grant execute on function public.bc_casino_action(text,jsonb,uuid) to authenticated;


-- BLOODCHAOS pet progression: server-owned XP, rations, energy, cooldowns and daily rewards.
create extension if not exists pgcrypto;

create table if not exists public.bc_pet_accounts (
  user_id uuid primary key references auth.users(id) on delete cascade,
  level integer not null default 1 check (level between 1 and 50),
  xp integer not null default 0 check (xp between 0 and 99),
  rations integer not null default 25 check (rations between 0 and 9999),
  bond integer not null default 0 check (bond >= 0),
  happiness integer not null default 82 check (happiness between 0 and 100),
  energy integer not null default 100 check (energy between 0 and 100),
  energy_updated_at timestamptz not null default clock_timestamp(),
  plays bigint not null default 0 check (plays >= 0),
  feeds bigint not null default 0 check (feeds >= 0),
  dances bigint not null default 0 check (dances >= 0),
  tricks bigint not null default 0 check (tricks >= 0),
  skin text not null default 'standard' check (skin in ('standard','carbon','frost','inferno','royal')),
  accessory text not null default 'none' check (accessory in ('none','crown','glasses','armor','santa')),
  daily_gift_date date,
  play_at timestamptz,
  social_at timestamptz,
  secret_events bigint not null default 0 check (secret_events >= 0),
  secret_at timestamptz,
  patrol_at timestamptz,
  patrols bigint not null default 0 check (patrols >= 0),
  routine_date date not null default current_date,
  routine_actions text[] not null default '{}',
  routine_claimed boolean not null default false,
  training_date date not null default current_date,
  training_active boolean not null default false,
  training_round integer not null default 0 check (training_round between 0 and 3),
  training_hits integer not null default 0 check (training_hits between 0 and 3),
  training_target integer not null default -1 check (training_target between -1 and 2),
  training_claimed boolean not null default false,
  expedition_date date not null default current_date,
  expedition_active boolean not null default false,
  expedition_step integer not null default 0 check (expedition_step between 0 and 3),
  expedition_score integer not null default 0 check (expedition_score between 0 and 6),
  expedition_log jsonb not null default '[]'::jsonb check (jsonb_typeof(expedition_log)='array'),
  expedition_claimed boolean not null default false,
  achievements text[] not null default '{}',
  last_action_at timestamptz,
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default clock_timestamp()
);
alter table public.bc_pet_accounts enable row level security;
revoke all on public.bc_pet_accounts from public, anon, authenticated;

create table if not exists public.bc_pet_requests (
  user_id uuid not null references auth.users(id) on delete cascade,
  request_id uuid not null,
  action text not null,
  response jsonb,
  created_at timestamptz not null default clock_timestamp(),
  primary key(user_id,request_id)
);
alter table public.bc_pet_requests enable row level security;
revoke all on public.bc_pet_requests from public, anon, authenticated;

create or replace function public.bc_pet_random()
returns double precision
language plpgsql
volatile
set search_path = ''
as $pet$
declare b bytea := extensions.gen_random_bytes(4);
begin
  return (
    get_byte(b,0)::numeric*16777216 +
    get_byte(b,1)::numeric*65536 +
    get_byte(b,2)::numeric*256 +
    get_byte(b,3)::numeric
  )::double precision / 4294967296.0;
end;
$pet$;
revoke all on function public.bc_pet_random() from public, anon, authenticated;

create or replace function public.bc_pet_action(
  p_action text,
  p_payload jsonb default '{}'::jsonb,
  p_request_id uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $pet$
declare
  v_user uuid := auth.uid();
  v_now timestamptz := clock_timestamp();
  v_action text := lower(trim(coalesce(p_action,'')));
  v_account public.bc_pet_accounts;
  v_cached jsonb;
  v_regen_points integer;
  v_energy integer;
  v_energy_updated_at timestamptz;
  v_level integer;
  v_xp integer;
  v_rations integer;
  v_bond integer;
  v_happiness integer;
  v_plays bigint;
  v_feeds bigint;
  v_dances bigint;
  v_tricks bigint;
  v_skin text;
  v_accessory text;
  v_daily_gift_date date;
  v_play_at timestamptz;
  v_social_at timestamptz;
  v_secret_events bigint;
  v_secret_at timestamptz;
  v_patrol_at timestamptz;
  v_patrols bigint;
  v_routine_date date;
  v_routine_actions text[];
  v_routine_claimed boolean;
  v_training_date date;
  v_training_active boolean;
  v_training_round integer;
  v_training_hits integer;
  v_training_target integer;
  v_training_claimed boolean;
  v_training_hit boolean;
  v_expedition_date date;
  v_expedition_active boolean;
  v_expedition_step integer;
  v_expedition_score integer;
  v_expedition_log jsonb;
  v_expedition_claimed boolean;
  v_achievements text[];
  v_result jsonb := '{}'::jsonb;
  v_response jsonb;
  v_roll double precision;
  v_amount integer;
  v_choice text;
  v_target integer;
  v_action_key text;
  v_xp_gain integer := 0;
  v_ration_gain integer := 0;
  v_bond_gain integer := 0;
  v_happiness_gain integer := 0;
  v_energy_gain integer := 0;
  v_routine_reward boolean := false;
  v_state jsonb;
begin
  if v_user is null then raise exception 'Нужно войти в аккаунт.'; end if;
  perform public.bc_assert_account_active();
  if p_request_id is null then raise exception 'Missing pet request id'; end if;
  if p_payload is null or jsonb_typeof(p_payload)<>'object' then raise exception 'Invalid pet payload'; end if;
  if v_action not in ('load','feed','play','dance','sing','trick','gift','secret_event','patrol',
                      'training_start','training_shoot','expedition_start','expedition_choose','cosmetic_update') then
    raise exception 'Unknown pet action';
  end if;

  insert into public.bc_pet_accounts(user_id) values(v_user)
  on conflict(user_id) do nothing;
  select * into v_account from public.bc_pet_accounts where user_id=v_user for update;

  if v_action<>'load' then
    select response into v_cached from public.bc_pet_requests
    where user_id=v_user and request_id=p_request_id;
    if found then
      if v_cached is null then raise exception 'Этот запрос уже обработан. Обнови состояние питомца.'; end if;
      return v_cached;
    end if;
  end if;

  v_level:=v_account.level; v_xp:=v_account.xp; v_rations:=v_account.rations;
  v_bond:=v_account.bond; v_happiness:=v_account.happiness;
  v_energy:=v_account.energy; v_energy_updated_at:=v_account.energy_updated_at;
  v_plays:=v_account.plays; v_feeds:=v_account.feeds; v_dances:=v_account.dances; v_tricks:=v_account.tricks;
  v_skin:=v_account.skin; v_accessory:=v_account.accessory; v_daily_gift_date:=v_account.daily_gift_date;
  v_play_at:=v_account.play_at; v_social_at:=v_account.social_at; v_secret_events:=v_account.secret_events; v_secret_at:=v_account.secret_at;
  v_patrol_at:=v_account.patrol_at; v_patrols:=v_account.patrols;
  v_routine_date:=v_account.routine_date; v_routine_actions:=v_account.routine_actions;
  v_routine_claimed:=v_account.routine_claimed;
  v_training_date:=v_account.training_date; v_training_active:=v_account.training_active;
  v_training_round:=v_account.training_round; v_training_hits:=v_account.training_hits;
  v_training_target:=v_account.training_target; v_training_claimed:=v_account.training_claimed;
  v_expedition_date:=v_account.expedition_date; v_expedition_active:=v_account.expedition_active;
  v_expedition_step:=v_account.expedition_step; v_expedition_score:=v_account.expedition_score;
  v_expedition_log:=v_account.expedition_log; v_expedition_claimed:=v_account.expedition_claimed;
  v_achievements:=v_account.achievements;

  -- Energy regenerates only from server time: one point every five minutes.
  v_regen_points:=greatest(0,floor(extract(epoch from (v_now-v_energy_updated_at))/300)::integer);
  if v_regen_points>0 then
    v_energy:=least(100,v_energy+v_regen_points);
    v_energy_updated_at:=v_energy_updated_at+make_interval(secs=>v_regen_points*300);
    if v_energy=100 then v_energy_updated_at:=v_now; end if;
  end if;

  if v_routine_date<>current_date then
    v_routine_date:=current_date; v_routine_actions:='{}'; v_routine_claimed:=false;
  end if;
  if v_training_date<>current_date then
    v_training_date:=current_date; v_training_active:=false; v_training_round:=0;
    v_training_hits:=0; v_training_target:=-1; v_training_claimed:=false;
  end if;
  if v_expedition_date<>current_date then
    v_expedition_date:=current_date; v_expedition_active:=false; v_expedition_step:=0;
    v_expedition_score:=0; v_expedition_log:='[]'::jsonb; v_expedition_claimed:=false;
  end if;

  if v_action<>'load' then
    if v_account.last_action_at is not null and v_now-v_account.last_action_at<interval '100 milliseconds' then
      raise exception 'Слишком частые действия. Подожди немного.';
    end if;

    if v_action in ('dance','sing','trick') then
      if v_social_at is not null and v_now-v_social_at<interval '3 seconds' then raise exception 'Небольшая пауза между действиями питомца.'; end if;
      v_social_at:=v_now;
    end if;

    if v_action='feed' then
      if v_rations<10 then raise exception 'Недостаточно пайков.'; end if;
      v_rations:=v_rations-10; v_feeds:=v_feeds+1; v_xp_gain:=20; v_happiness_gain:=16; v_energy_gain:=5; v_bond_gain:=2;
      v_achievements:=array(select distinct x from unnest(v_achievements||array['first','friend']) x);
      v_action_key:='feed';
    elsif v_action='play' then
      if v_energy<10 then raise exception 'Недостаточно энергии.'; end if;
      if v_play_at is not null and v_now-v_play_at<interval '45 seconds' then raise exception 'Нужно немного передохнуть перед следующей игрой.'; end if;
      v_energy:=v_energy-10; v_energy_updated_at:=v_now; v_plays:=v_plays+1;
      v_happiness_gain:=8; v_bond_gain:=4; v_xp_gain:=12; v_play_at:=v_now; v_action_key:='play';
      if v_plays>=10 then v_achievements:=array(select distinct x from unnest(v_achievements||array['plays10']) x); end if;
    elsif v_action='dance' then
      v_dances:=v_dances+1; v_happiness_gain:=4; v_bond_gain:=1; v_action_key:='dance';
    elsif v_action='sing' then
      v_dances:=v_dances+1; v_happiness_gain:=3; v_action_key:='sing';
    elsif v_action='trick' then
      v_tricks:=v_tricks+1; v_bond_gain:=2; v_happiness_gain:=5; v_action_key:='trick';
    elsif v_action='gift' then
      if v_daily_gift_date=current_date then raise exception 'Сегодня подарок уже получен.'; end if;
      v_daily_gift_date:=current_date; v_ration_gain:=12; v_happiness_gain:=5; v_action_key:='gift';
    elsif v_action='secret_event' then
      if v_secret_at is not null and v_now-v_secret_at<interval '10 minutes' then raise exception 'Секретное событие скоро восстановится. Загляни позже.'; end if;
      v_secret_at:=v_now; v_secret_events:=v_secret_events+1; v_roll:=public.bc_pet_random();
      if v_roll<0.20 then v_ration_gain:=8;
      elsif v_roll<0.40 then v_happiness_gain:=12;
      elsif v_roll<0.60 then v_xp_gain:=10;
      elsif v_roll<0.80 then v_bond_gain:=3;
      end if;
      v_action_key:='secret';
      if v_secret_events>=5 then v_achievements:=array(select distinct x from unnest(v_achievements||array['secret5']) x); end if;
    elsif v_action='patrol' then
      if v_patrol_at is not null and v_now-v_patrol_at<interval '2 hours' then raise exception 'Патруль ещё не вернулся.'; end if;
      v_patrol_at:=v_now; v_patrols:=v_patrols+1; v_roll:=public.bc_pet_random();
      if v_roll<0.25 then v_ration_gain:=5+floor(public.bc_pet_random()*6)::integer;
      elsif v_roll<0.50 then v_xp_gain:=12+floor(public.bc_pet_random()*9)::integer;
      elsif v_roll<0.75 then v_bond_gain:=2+floor(public.bc_pet_random()*3)::integer; v_happiness_gain:=8;
      else v_ration_gain:=4+floor(public.bc_pet_random()*5)::integer; v_happiness_gain:=5;
      end if;
      v_action_key:='patrol';
      if v_patrols>=10 then v_achievements:=array(select distinct x from unnest(v_achievements||array['patrol10']) x); end if;
    elsif v_action='training_start' then
      if v_training_claimed or v_training_active then raise exception 'Сегодняшняя тренировка уже начата или завершена.'; end if;
      v_training_active:=true; v_training_round:=0; v_training_hits:=0;
      v_training_target:=floor(public.bc_pet_random()*3)::integer; v_action_key:=null;
    elsif v_action='training_shoot' then
      if not v_training_active or v_training_round>=3 then raise exception 'Сначала начни тренировку.'; end if;
      v_target:=coalesce((p_payload->>'target')::integer,-1);
      if v_target<0 or v_target>2 then raise exception 'Некорректная мишень.'; end if;
      v_training_hit:=v_target=v_training_target;
      if v_training_hit then v_training_hits:=v_training_hits+1; end if;
      v_training_round:=v_training_round+1;
      if v_training_round>=3 then
        v_training_active:=false; v_training_claimed:=true;
        v_xp_gain:=v_training_hits*8+case when v_training_hits=3 then 15 else 0 end;
        v_ration_gain:=v_training_hits*4+case when v_training_hits=3 then 10 else 0 end;
        v_bond_gain:=v_training_hits*2;
        if v_training_hits=3 then v_achievements:=array(select distinct x from unnest(v_achievements||array['marksman']) x); end if;
      else
        v_training_target:=floor(public.bc_pet_random()*3)::integer;
        while v_training_target=v_target loop v_training_target:=(v_training_target+1+floor(public.bc_pet_random()*2)::integer)%3; end loop;
      end if;
      v_action_key:=null;
    elsif v_action='expedition_start' then
      if v_expedition_claimed or v_expedition_active then raise exception 'Операция на сегодня уже начата или завершена.'; end if;
      if v_energy<12 then raise exception 'Недостаточно энергии.'; end if;
      v_energy:=v_energy-12; v_energy_updated_at:=v_now; v_expedition_active:=true;
      v_expedition_step:=0; v_expedition_score:=0; v_expedition_log:='[]'::jsonb; v_action_key:=null;
    elsif v_action='expedition_choose' then
      if not v_expedition_active or v_expedition_step>=3 then raise exception 'Сначала начни операцию.'; end if;
      v_choice:=coalesce(p_payload->>'choice','');
      if v_choice not in ('stealth','scout','rush') then raise exception 'Некорректная тактика.'; end if;
      v_roll:=public.bc_pet_random();
      if v_expedition_step=0 then
        v_amount:=case v_choice when 'stealth' then 82 when 'scout' then 66 else 48 end;
      elsif v_expedition_step=1 then
        v_amount:=case v_choice when 'stealth' then 57 when 'scout' then 84 else 55 end;
      else
        v_amount:=case v_choice when 'stealth' then 58 when 'scout' then 68 else 78 end;
      end if;
      if v_roll<v_amount/100.0 then v_target:=2;
      elsif v_roll<(v_amount+13)/100.0 then v_target:=1;
      else v_target:=0;
      end if;
      v_expedition_score:=v_expedition_score+v_target;
      v_expedition_log:=v_expedition_log||jsonb_build_array(jsonb_build_object('step',v_expedition_step+1,'choice',v_choice,'points',v_target));
      v_expedition_step:=v_expedition_step+1;
      if v_expedition_step>=3 then
        v_expedition_active:=false; v_expedition_claimed:=true;
        v_xp_gain:=18+v_expedition_score*7; v_ration_gain:=8+v_expedition_score*3;
        v_bond_gain:=1+v_expedition_score; v_happiness_gain:=4;
        v_achievements:=array(select distinct x from unnest(v_achievements||array['expedition1']) x);
      end if;
      v_action_key:=null;
    elsif v_action='cosmetic_update' then
      v_choice:=coalesce(p_payload->>'skin',v_skin);
      if v_choice not in ('standard','carbon','frost','inferno','royal') then raise exception 'Некорректный камуфляж.'; end if;
      if v_level<case v_choice when 'standard' then 1 when 'carbon' then 5 when 'frost' then 12 when 'inferno' then 20 else 30 end then raise exception 'Этот камуфляж ещё закрыт.'; end if;
      v_skin:=v_choice;
      v_choice:=coalesce(p_payload->>'accessory',v_accessory);
      if v_choice not in ('none','crown','glasses','armor','santa') then raise exception 'Некорректный аксессуар.'; end if;
      if v_level<case v_choice when 'none' then 1 when 'crown' then 6 when 'glasses' then 11 when 'armor' then 21 else 1 end then raise exception 'Этот аксессуар ещё закрыт.'; end if;
      v_accessory:=v_choice; v_action_key:=null;
    end if;

    v_xp:=v_xp+v_xp_gain;
    while v_xp>=100 and v_level<50 loop v_xp:=v_xp-100; v_level:=v_level+1; v_happiness:=least(100,v_happiness+5); end loop;
    if v_level>=50 then v_xp:=least(99,v_xp); end if;
    if v_level>=5 then v_achievements:=array(select distinct x from unnest(v_achievements||array['level5']) x); end if;
    if v_level>=12 then v_achievements:=array(select distinct x from unnest(v_achievements||array['level12']) x); end if;
    if v_level>=20 then v_achievements:=array(select distinct x from unnest(v_achievements||array['level20']) x); end if;
    if v_level>=36 then v_achievements:=array(select distinct x from unnest(v_achievements||array['level36']) x); end if;
    v_rations:=least(9999,v_rations+v_ration_gain);
    v_bond:=v_bond+v_bond_gain;
    v_happiness:=least(100,greatest(0,v_happiness+v_happiness_gain));
    v_energy:=least(100,greatest(0,v_energy+v_energy_gain));

    if v_action_key is not null then
      if v_routine_actions is null then v_routine_actions:='{}'; end if;
      if not (v_action_key=any(v_routine_actions)) then v_routine_actions:=array_append(v_routine_actions,v_action_key); end if;
      if cardinality(v_routine_actions)>=3 and not v_routine_claimed then
        v_routine_claimed:=true; v_routine_reward:=true;
        v_xp:=v_xp+25;
        while v_xp>=100 and v_level<50 loop v_xp:=v_xp-100; v_level:=v_level+1; v_happiness:=least(100,v_happiness+5); end loop;
        if v_level>=50 then v_xp:=least(99,v_xp); end if;
        if v_level>=5 then v_achievements:=array(select distinct x from unnest(v_achievements||array['level5']) x); end if;
        if v_level>=12 then v_achievements:=array(select distinct x from unnest(v_achievements||array['level12']) x); end if;
        if v_level>=20 then v_achievements:=array(select distinct x from unnest(v_achievements||array['level20']) x); end if;
        if v_level>=36 then v_achievements:=array(select distinct x from unnest(v_achievements||array['level36']) x); end if;
        v_rations:=least(9999,v_rations+10); v_bond:=v_bond+3;
        v_achievements:=array(select distinct x from unnest(v_achievements||array['routine3']) x);
      end if;
    end if;
  end if;

  update public.bc_pet_accounts set
    level=v_level,xp=v_xp,rations=v_rations,bond=v_bond,happiness=v_happiness,
    energy=v_energy,energy_updated_at=v_energy_updated_at,plays=v_plays,feeds=v_feeds,dances=v_dances,tricks=v_tricks,
    skin=v_skin,accessory=v_accessory,daily_gift_date=v_daily_gift_date,play_at=v_play_at,social_at=v_social_at,
    secret_events=v_secret_events,secret_at=v_secret_at,patrol_at=v_patrol_at,patrols=v_patrols,
    routine_date=v_routine_date,routine_actions=v_routine_actions,routine_claimed=v_routine_claimed,
    training_date=v_training_date,training_active=v_training_active,training_round=v_training_round,
    training_hits=v_training_hits,training_target=v_training_target,training_claimed=v_training_claimed,
    expedition_date=v_expedition_date,expedition_active=v_expedition_active,expedition_step=v_expedition_step,
    expedition_score=v_expedition_score,expedition_log=v_expedition_log,expedition_claimed=v_expedition_claimed,
    achievements=v_achievements,last_action_at=case when v_action='load' then v_account.last_action_at else v_now end,
    updated_at=v_now
  where user_id=v_user;

  v_state:=jsonb_build_object(
    'level',v_level,'xp',v_xp,'rations',v_rations,'bond',v_bond,'happiness',v_happiness,
    'energy',v_energy,'energyAt',extract(epoch from v_energy_updated_at)*1000,
    'plays',v_plays,'feeds',v_feeds,'dances',v_dances,'tricks',v_tricks,
    'skin',v_skin,'accessory',v_accessory,'dailyGift',case when v_daily_gift_date=current_date then to_char(current_date,'YYYY-MM-DD') else '' end,
    'missionDate',to_char(current_date,'YYYY-MM-DD'),'missionPlays',0,
    'secretEvents',v_secret_events,'secretAt',coalesce(extract(epoch from v_secret_at)*1000,0),'patrolAt',coalesce(extract(epoch from v_patrol_at)*1000,0),'patrols',v_patrols,
    'routineDate',to_char(v_routine_date,'YYYY-MM-DD'),'routineActions',to_jsonb(v_routine_actions),'routineClaimed',v_routine_claimed,
    'trainingDate',to_char(v_training_date,'YYYY-MM-DD'),'trainingActive',v_training_active,
    'trainingRound',v_training_round,'trainingHits',v_training_hits,'trainingTarget',-1,'trainingClaimed',v_training_claimed,
    'expeditionDate',to_char(v_expedition_date,'YYYY-MM-DD'),'expeditionActive',v_expedition_active,
    'expeditionStep',v_expedition_step,'expeditionScore',v_expedition_score,'expeditionLog',v_expedition_log,'expeditionClaimed',v_expedition_claimed,
    'achievements',to_jsonb(v_achievements)
  );
  v_result:=jsonb_build_object('routineReward',v_routine_reward,'xpGain',v_xp_gain,'rationsGain',v_ration_gain,
    'bondGain',v_bond_gain,'happinessGain',v_happiness_gain,'energyGain',v_energy_gain,
    'trainingHit',case when v_action='training_shoot' then v_training_hit else null end,
    'trainingFinished',v_action='training_shoot' and v_training_claimed,
    'expeditionFinished',v_action='expedition_choose' and v_expedition_claimed);
  v_response:=jsonb_build_object('state',v_state,'result',v_result);
  if v_action<>'load' then
    insert into public.bc_pet_requests(user_id,request_id,action,response) values(v_user,p_request_id,v_action,v_response);
    update public.bc_pet_requests set response=null
    where user_id=v_user and created_at<clock_timestamp()-interval '7 days' and response is not null;
  end if;
  return v_response;
end;
$pet$;

revoke all on function public.bc_pet_action(text,jsonb,uuid) from public, anon, authenticated;
grant execute on function public.bc_pet_action(text,jsonb,uuid) to authenticated;


-- BLOODCHAOS online, chat, moderation and admin RPC hardening.
create extension if not exists pgcrypto;

create table if not exists public.bc_admin_roles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null check (role in ('owner','admin','moderator')),
  created_at timestamptz not null default now()
);
alter table public.bc_admin_roles enable row level security;
revoke all on public.bc_admin_roles from public, anon, authenticated;

create table if not exists public.bc_sanctions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('account_lock','chat_mute')),
  reason text not null check (char_length(reason) between 1 and 500),
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  expires_at timestamptz,
  revoked_by uuid references auth.users(id),
  revoked_at timestamptz
);
create index if not exists bc_sanctions_user_active_idx on public.bc_sanctions(user_id,kind,expires_at) where revoked_at is null;
alter table public.bc_sanctions enable row level security;
revoke all on public.bc_sanctions from public, anon, authenticated;

create table if not exists public.bc_admin_audit_log (
  id bigint generated always as identity primary key,
  actor_id uuid references auth.users(id) on delete set null,
  action text not null check (char_length(action) between 1 and 100),
  target_id text,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists bc_admin_audit_created_idx on public.bc_admin_audit_log(created_at desc);
alter table public.bc_admin_audit_log enable row level security;
revoke all on public.bc_admin_audit_log from public, anon, authenticated;

create table if not exists public.bc_notifications (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 120),
  body text not null default '' check (char_length(body) <= 1000),
  kind text not null default 'system' check (kind in ('reward','warning','update','system','admin','info')),
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists bc_notifications_user_created_idx on public.bc_notifications(user_id,created_at desc);
do $social$
begin
  alter publication supabase_realtime add table public.bc_notifications;
exception
  when duplicate_object then null;
  when undefined_object then null;
end;
$social$;
alter table public.bc_notifications enable row level security;
revoke all on public.bc_notifications from public, anon, authenticated;

create table if not exists public.bc_social_rate_limits (
  user_id uuid not null references auth.users(id) on delete cascade,
  action text not null,
  window_started_at timestamptz not null,
  request_count integer not null default 0 check (request_count >= 0),
  primary key(user_id,action)
);
alter table public.bc_social_rate_limits enable row level security;
revoke all on public.bc_social_rate_limits from public, anon, authenticated;

create table if not exists public.user_reports (
  id bigint generated always as identity primary key,
  reporter_id uuid not null references public.profiles(id) on delete cascade,
  reported_id uuid not null references public.profiles(id) on delete cascade,
  reason text not null check (char_length(reason) between 1 and 500),
  created_at timestamptz not null default now(),
  status text not null default 'new',
  check (reporter_id <> reported_id)
);

alter table public.user_reports add column if not exists status text not null default 'new';
do $social$
declare c record;
begin
  for c in
    select conname from pg_constraint
    where conrelid='public.user_reports'::regclass
      and contype='c'
      and pg_get_constraintdef(oid) ilike '%status%'
  loop
    execute format('alter table public.user_reports drop constraint %I',c.conname);
  end loop;
end;
$social$;
update public.user_reports
set status=case when status in ('closed','resolved') then 'closed'
                when status='reviewed' then 'reviewed'
                else 'new' end;
alter table public.user_reports alter column status set default 'new';
alter table public.user_reports add constraint user_reports_status_allowed_check check(status in ('new','reviewed','closed'));
alter table public.chat_messages enable row level security;
alter table public.direct_messages enable row level security;
alter table public.user_blocks enable row level security;
alter table public.user_reports enable row level security;

-- Remove older permissive policies before installing the authoritative set.
do $social$
declare p record;
begin
  for p in
    select schemaname,tablename,policyname
    from pg_policies
    where schemaname='public'
      and tablename in ('chat_messages','direct_messages','user_blocks','user_reports','bc_notifications')
  loop
    execute format('drop policy if exists %I on %I.%I',p.policyname,p.schemaname,p.tablename);
  end loop;
end;
$social$;

create or replace function public.bc_account_is_locked()
returns boolean
language sql
stable
security definer
set search_path = ''
as $social$
  select exists(
    select 1 from public.bc_sanctions s
    where s.user_id=(select auth.uid()) and s.kind='account_lock'
      and s.revoked_at is null and (s.expires_at is null or s.expires_at>now())
  );
$social$;
revoke all on function public.bc_account_is_locked() from public,anon;
grant execute on function public.bc_account_is_locked() to authenticated;

create or replace function public.bc_dm_pair_allowed(p_other_id uuid)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $social$
declare v_user uuid:=auth.uid();
begin
  if v_user is null or p_other_id is null or p_other_id=v_user then return false; end if;
  return not exists(
    select 1 from public.user_blocks b
    where (b.blocker_id=v_user and b.blocked_id=p_other_id)
       or (b.blocker_id=p_other_id and b.blocked_id=v_user)
  );
end;
$social$;
revoke all on function public.bc_dm_pair_allowed(uuid) from public,anon;
grant execute on function public.bc_dm_pair_allowed(uuid) to authenticated;

create policy "bc_chat_read_unblocked" on public.chat_messages
for select to authenticated
using (
  room_id in ('general','squad','trade','recruit')
  and not public.bc_account_is_locked()
  and not exists (
    select 1 from public.user_blocks b
    where b.blocker_id=(select auth.uid()) and b.blocked_id=chat_messages.user_id
  )
);
create policy "bc_dm_read_participants_unblocked" on public.direct_messages
for select to authenticated
using (
  ((select auth.uid())=sender_id or (select auth.uid())=recipient_id)
  and not public.bc_account_is_locked()
  and public.bc_dm_pair_allowed(case when (select auth.uid())=sender_id then recipient_id else sender_id end)
);
create policy "bc_blocks_read_own" on public.user_blocks
for select to authenticated using ((select auth.uid())=blocker_id);
create policy "bc_reports_read_own" on public.user_reports
for select to authenticated using ((select auth.uid())=reporter_id);
create policy "bc_chat_insert_own" on public.chat_messages
for insert to authenticated
with check (
  user_id=(select auth.uid())
  and room_id in ('general','squad','trade','recruit')
  and char_length(btrim(content)) between 1 and 1000
);
create policy "bc_dm_insert_own" on public.direct_messages
for insert to authenticated
with check (
  sender_id=(select auth.uid())
  and recipient_id<>(select auth.uid())
  and public.bc_dm_pair_allowed(recipient_id)
  and char_length(btrim(content)) between 1 and 1000
);
create policy "bc_blocks_insert_own" on public.user_blocks
for insert to authenticated
with check (
  blocker_id=(select auth.uid())
  and blocked_id<>(select auth.uid())
);
create policy "bc_reports_insert_own" on public.user_reports
for insert to authenticated
with check (
  reporter_id=(select auth.uid())
  and reported_id<>(select auth.uid())
  and char_length(btrim(reason)) between 1 and 500
);
create policy "bc_notifications_read_own" on public.bc_notifications
for select to authenticated using ((select auth.uid())=user_id);
create policy "bc_notifications_mark_own_read" on public.bc_notifications
for update to authenticated
using ((select auth.uid())=user_id)
with check ((select auth.uid())=user_id and read_at is not null);

revoke all on public.chat_messages from public, anon, authenticated;
revoke all on public.direct_messages from public, anon, authenticated;
revoke all on public.user_blocks from public, anon, authenticated;
revoke all on public.user_reports from public, anon, authenticated;
grant select,insert on public.chat_messages,public.direct_messages,public.user_blocks,public.user_reports to authenticated;
grant select on public.bc_notifications to authenticated;
grant update(read_at) on public.bc_notifications to authenticated;

create or replace function public.bc_assert_account_active()
returns void
language plpgsql
stable
security definer
set search_path = ''
as $social$
declare v_user uuid:=auth.uid();
begin
  if v_user is null then raise exception 'Нужно войти в аккаунт.'; end if;
  if exists(
    select 1 from public.bc_sanctions s
    where s.user_id=v_user and s.kind='account_lock'
      and s.revoked_at is null and (s.expires_at is null or s.expires_at>now())
  ) then raise exception 'Доступ к аккаунту ограничен администрацией.'; end if;
end;
$social$;
revoke all on function public.bc_assert_account_active() from public,anon,authenticated;

create or replace function public.bc_current_admin_role()
returns text
language sql
stable
security definer
set search_path = ''
as $social$
  select r.role from public.bc_admin_roles r
  where r.user_id=(select auth.uid())
  limit 1;
$social$;
revoke all on function public.bc_current_admin_role() from public,anon;
grant execute on function public.bc_current_admin_role() to authenticated;

create or replace function public.bc_admin_require_owner()
returns void
language plpgsql
stable
security definer
set search_path = ''
as $social$
begin
  perform public.bc_assert_account_active();
  if coalesce(public.bc_current_admin_role(),'') not in ('owner','admin') then
    raise exception 'Недостаточно прав: требуется owner/admin.';
  end if;
end;
$social$;
revoke all on function public.bc_admin_require_owner() from public,anon,authenticated;

create or replace function public.bc_admin_require_moderator()
returns void
language plpgsql
stable
security definer
set search_path = ''
as $social$
begin
  perform public.bc_assert_account_active();
  if coalesce(public.bc_current_admin_role(),'') not in ('owner','admin','moderator') then
    raise exception 'Недостаточно прав.';
  end if;
end;
$social$;
revoke all on function public.bc_admin_require_moderator() from public,anon,authenticated;

create or replace function public.bc_admin_audit_event(p_action text,p_target_id text,p_details jsonb default '{}'::jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $social$
begin
  insert into public.bc_admin_audit_log(actor_id,action,target_id,details)
  values(auth.uid(),left(coalesce(p_action,'admin_action'),100),p_target_id,coalesce(p_details,'{}'::jsonb));
end;
$social$;
revoke all on function public.bc_admin_audit_event(text,text,jsonb) from public,anon,authenticated;

create or replace function public.bc_social_rate_limit(p_action text,p_limit integer,p_window_seconds integer)
returns void
language plpgsql
security definer
set search_path = ''
as $social$
declare
  v_user uuid:=auth.uid();
  v_now timestamptz:=clock_timestamp();
  v_started timestamptz;
  v_count integer;
begin
  if v_user is null then raise exception 'Нужно войти в аккаунт.'; end if;
  if p_limit<1 or p_window_seconds<1 or p_window_seconds>86400 then raise exception 'Некорректный лимит.'; end if;
  insert into public.bc_social_rate_limits(user_id,action,window_started_at,request_count)
  values(v_user,p_action,v_now,0) on conflict(user_id,action) do nothing;
  select window_started_at,request_count into v_started,v_count
  from public.bc_social_rate_limits where user_id=v_user and action=p_action for update;
  if v_now-v_started>=make_interval(secs=>p_window_seconds) then
    update public.bc_social_rate_limits set window_started_at=v_now,request_count=1
    where user_id=v_user and action=p_action;
  elsif v_count>=p_limit then
    raise exception 'Слишком много действий. Подожди немного и повтори.';
  else
    update public.bc_social_rate_limits set request_count=request_count+1
    where user_id=v_user and action=p_action;
  end if;
end;
$social$;
revoke all on function public.bc_social_rate_limit(text,integer,integer) from public,anon,authenticated;



create or replace function public.bc_my_active_sanction()
returns table(kind text,reason text,expires_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $social$
  select s.kind,s.reason,s.expires_at
  from public.bc_sanctions s
  where s.user_id=(select auth.uid())
    and s.revoked_at is null
    and (s.expires_at is null or s.expires_at>now())
  order by s.created_at desc;
$social$;
revoke all on function public.bc_my_active_sanction() from public,anon;
grant execute on function public.bc_my_active_sanction() to authenticated;

create or replace function public.bc_guard_social_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $social$
declare
  v_user uuid:=auth.uid();
  v_now timestamptz:=clock_timestamp();
  v_name text;
  v_content text;
begin
  if v_user is null then raise exception 'Нужно войти в аккаунт.'; end if;
  if TG_TABLE_NAME='chat_messages' then
    if new.user_id is distinct from v_user then raise exception 'Нельзя отправлять сообщения от имени другого игрока.'; end if;
    if new.room_id is null or new.room_id not in ('general','squad','trade','recruit') then raise exception 'Неизвестная комната.'; end if;
    if exists(select 1 from public.bc_sanctions s where s.user_id=v_user and s.revoked_at is null and (s.expires_at is null or s.expires_at>v_now) and s.kind in ('account_lock','chat_mute')) then raise exception 'Чат временно недоступен для этого аккаунта.'; end if;
    select username into v_name from public.profiles where id=v_user;
    if v_name is null then raise exception 'Профиль не найден.'; end if;
    v_content:=btrim(coalesce(new.content,''));
    if char_length(v_content)<1 or char_length(v_content)>1000 then raise exception 'Сообщение должно содержать от 1 до 1000 символов.'; end if;
    perform public.bc_social_rate_limit('chat',5,10);
    new.username:=v_name; new.content:=v_content; new.created_at:=v_now;
  elsif TG_TABLE_NAME='direct_messages' then
    if new.sender_id is distinct from v_user then raise exception 'Нельзя отправлять сообщение от имени другого игрока.'; end if;
    if new.recipient_id is null or new.recipient_id=v_user or not exists(select 1 from public.profiles where id=new.recipient_id) then raise exception 'Некорректный получатель.'; end if;
    if exists(select 1 from public.bc_sanctions s where s.user_id=v_user and s.revoked_at is null and (s.expires_at is null or s.expires_at>v_now) and s.kind in ('account_lock','chat_mute')) then raise exception 'Личные сообщения временно недоступны для этого аккаунта.'; end if;
    if exists(select 1 from public.user_blocks b where (b.blocker_id=v_user and b.blocked_id=new.recipient_id) or (b.blocker_id=new.recipient_id and b.blocked_id=v_user)) then raise exception 'Личные сообщения между этими игроками закрыты.'; end if;
    v_content:=btrim(coalesce(new.content,''));
    if char_length(v_content)<1 or char_length(v_content)>1000 then raise exception 'Сообщение должно содержать от 1 до 1000 символов.'; end if;
    perform public.bc_social_rate_limit('dm',5,10);
    new.content:=v_content; new.created_at:=v_now;
  elsif TG_TABLE_NAME='user_reports' then
    if new.reporter_id is distinct from v_user then raise exception 'Нельзя отправлять жалобу от имени другого игрока.'; end if;
    if new.reported_id is null or new.reported_id=v_user or not exists(select 1 from public.profiles where id=new.reported_id) then raise exception 'Игрок не найден.'; end if;
    if exists(select 1 from public.bc_sanctions s where s.user_id=v_user and s.kind='account_lock' and s.revoked_at is null and (s.expires_at is null or s.expires_at>v_now)) then raise exception 'Аккаунт ограничен.'; end if;
    v_content:=btrim(coalesce(new.reason,''));
    if char_length(v_content)<1 or char_length(v_content)>500 then raise exception 'Укажи причину жалобы (до 500 символов).'; end if;
    perform public.bc_social_rate_limit('report',3,3600);
    if exists(select 1 from public.user_reports r where r.reporter_id=v_user and r.reported_id=new.reported_id and r.created_at>v_now-interval '24 hours') then raise exception 'Ты уже отправлял жалобу на этого игрока за последние 24 часа.'; end if;
    new.reason:=v_content; new.status:='new'; new.created_at:=v_now;
  elsif TG_TABLE_NAME='user_blocks' then
    if new.blocker_id is distinct from v_user then raise exception 'Нельзя менять блокировки другого игрока.'; end if;
    if new.blocked_id is null or new.blocked_id=v_user or not exists(select 1 from public.profiles where id=new.blocked_id) then raise exception 'Игрок не найден.'; end if;
    perform public.bc_social_rate_limit('block',20,3600);
    new.created_at:=v_now;
  end if;
  return new;
end;
$social$;
revoke all on function public.bc_guard_social_insert() from public,anon,authenticated;

drop trigger if exists bc_guard_chat_insert on public.chat_messages;
create trigger bc_guard_chat_insert before insert on public.chat_messages
for each row execute function public.bc_guard_social_insert();
drop trigger if exists bc_guard_dm_insert on public.direct_messages;
create trigger bc_guard_dm_insert before insert on public.direct_messages
for each row execute function public.bc_guard_social_insert();
drop trigger if exists bc_guard_report_insert on public.user_reports;
create trigger bc_guard_report_insert before insert on public.user_reports
for each row execute function public.bc_guard_social_insert();
drop trigger if exists bc_guard_block_insert on public.user_blocks;
create trigger bc_guard_block_insert before insert on public.user_blocks
for each row execute function public.bc_guard_social_insert();

create or replace function public.bc_send_chat_message(p_room_id text,p_content text)
returns bigint
language plpgsql
security definer
set search_path = ''
as $social$
declare
  v_user uuid:=auth.uid();
  v_name text;
  v_content text:=btrim(coalesce(p_content,''));
  v_id bigint;
begin
  if v_user is null then raise exception 'Нужно войти в аккаунт.'; end if;
  if exists(select 1 from public.bc_sanctions s where s.user_id=v_user and s.revoked_at is null and (s.expires_at is null or s.expires_at>now()) and s.kind='account_lock') then raise exception 'Аккаунт ограничен.'; end if;
  if exists(select 1 from public.bc_sanctions s where s.user_id=v_user and s.revoked_at is null and (s.expires_at is null or s.expires_at>now()) and s.kind='chat_mute') then raise exception 'Чат временно недоступен для этого аккаунта.'; end if;
  if p_room_id is null or p_room_id not in ('general','squad','trade','recruit') then raise exception 'Неизвестная комната.'; end if;
  if char_length(v_content)<1 or char_length(v_content)>1000 then raise exception 'Сообщение должно содержать от 1 до 1000 символов.'; end if;
  select username into v_name from public.profiles where id=v_user;
  if v_name is null then raise exception 'Профиль не найден.'; end if;
  insert into public.chat_messages(room_id,user_id,username,content)
  values(p_room_id,v_user,v_name,v_content) returning id into v_id;
  return v_id;
end;
$social$;
revoke all on function public.bc_send_chat_message(text,text) from public,anon;
grant execute on function public.bc_send_chat_message(text,text) to authenticated;

create or replace function public.bc_send_direct_message(p_recipient_id uuid,p_content text)
returns bigint
language plpgsql
security definer
set search_path = ''
as $social$
declare
  v_user uuid:=auth.uid();
  v_content text:=btrim(coalesce(p_content,''));
  v_id bigint;
begin
  if v_user is null then raise exception 'Нужно войти в аккаунт.'; end if;
  if exists(select 1 from public.bc_sanctions s where s.user_id=v_user and s.revoked_at is null and (s.expires_at is null or s.expires_at>now()) and s.kind in ('account_lock','chat_mute')) then raise exception 'Личные сообщения временно недоступны для этого аккаунта.'; end if;
  if p_recipient_id is null or p_recipient_id=v_user then raise exception 'Некорректный получатель.'; end if;
  if not exists(select 1 from public.profiles where id=p_recipient_id) then raise exception 'Игрок не найден.'; end if;
  if exists(select 1 from public.user_blocks b where (b.blocker_id=v_user and b.blocked_id=p_recipient_id) or (b.blocker_id=p_recipient_id and b.blocked_id=v_user)) then raise exception 'Личные сообщения между этими игроками закрыты.'; end if;
  if char_length(v_content)<1 or char_length(v_content)>1000 then raise exception 'Сообщение должно содержать от 1 до 1000 символов.'; end if;
  insert into public.direct_messages(sender_id,recipient_id,content)
  values(v_user,p_recipient_id,v_content) returning id into v_id;
  return v_id;
end;
$social$;
revoke all on function public.bc_send_direct_message(uuid,text) from public,anon;
grant execute on function public.bc_send_direct_message(uuid,text) to authenticated;

create or replace function public.bc_report_user(p_reported_id uuid,p_reason text)
returns bigint
language plpgsql
security definer
set search_path = ''
as $social$
declare
  v_user uuid:=auth.uid();
  v_reason text:=btrim(coalesce(p_reason,''));
  v_id bigint;
begin
  if v_user is null then raise exception 'Нужно войти в аккаунт.'; end if;
  if exists(select 1 from public.bc_sanctions s where s.user_id=v_user and s.kind='account_lock' and s.revoked_at is null and (s.expires_at is null or s.expires_at>now())) then raise exception 'Аккаунт ограничен.'; end if;
  if p_reported_id is null or p_reported_id=v_user or not exists(select 1 from public.profiles where id=p_reported_id) then raise exception 'Игрок не найден.'; end if;
  if char_length(v_reason)<1 or char_length(v_reason)>500 then raise exception 'Укажи причину жалобы (до 500 символов).'; end if;
  if exists(select 1 from public.user_reports where reporter_id=v_user and reported_id=p_reported_id and created_at>now()-interval '24 hours') then raise exception 'Ты уже отправлял жалобу на этого игрока за последние 24 часа.'; end if;
  insert into public.user_reports(reporter_id,reported_id,reason) values(v_user,p_reported_id,v_reason) returning id into v_id;
  return v_id;
end;
$social$;
revoke all on function public.bc_report_user(uuid,text) from public,anon;
grant execute on function public.bc_report_user(uuid,text) to authenticated;

create or replace function public.bc_block_user(p_blocked_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $social$
declare v_user uuid:=auth.uid();
begin
  if v_user is null then raise exception 'Нужно войти в аккаунт.'; end if;
  if p_blocked_id is null or p_blocked_id=v_user or not exists(select 1 from public.profiles where id=p_blocked_id) then raise exception 'Игрок не найден.'; end if;
  insert into public.user_blocks(blocker_id,blocked_id) values(v_user,p_blocked_id) on conflict(blocker_id,blocked_id) do nothing;
  return true;
end;
$social$;
revoke all on function public.bc_block_user(uuid) from public,anon;
grant execute on function public.bc_block_user(uuid) to authenticated;

create or replace function public.bc_unblock_user(p_blocked_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $social$
declare v_user uuid:=auth.uid();
begin
  if v_user is null then raise exception 'Нужно войти в аккаунт.'; end if;
  delete from public.user_blocks where blocker_id=v_user and blocked_id=p_blocked_id;
  return found;
end;
$social$;
revoke all on function public.bc_unblock_user(uuid) from public,anon;
grant execute on function public.bc_unblock_user(uuid) to authenticated;

-- Moderation/admin read and mutation RPCs.
create or replace function public.bc_admin_list_players()
returns table(user_id uuid,username text,xp bigint,created_at timestamptz,role text)
language plpgsql security definer set search_path=''
as $social$
begin
  perform public.bc_admin_require_moderator();
  return query select p.id,p.username,p.xp,p.created_at,coalesce(r.role,'player')
  from public.profiles p left join public.bc_admin_roles r on r.user_id=p.id
  order by p.created_at desc limit 300;
end;
$social$;
revoke all on function public.bc_admin_list_players() from public,anon;
grant execute on function public.bc_admin_list_players() to authenticated;

create or replace function public.bc_admin_list_reports()
returns table(id bigint,reporter_username text,reported_username text,reason text,created_at timestamptz,status text)
language plpgsql security definer set search_path=''
as $social$
begin
  perform public.bc_admin_require_moderator();
  return query select ur.id,coalesce(a.username,'Удалённый игрок'),coalesce(b.username,'Удалённый игрок'),ur.reason,ur.created_at,ur.status
  from public.user_reports ur
  left join public.profiles a on a.id=ur.reporter_id
  left join public.profiles b on b.id=ur.reported_id
  order by (ur.status<>'closed') desc,ur.created_at desc limit 300;
end;
$social$;
revoke all on function public.bc_admin_list_reports() from public,anon;
grant execute on function public.bc_admin_list_reports() to authenticated;

create or replace function public.bc_admin_resolve_report(p_report_id bigint)
returns boolean
language plpgsql security definer set search_path=''
as $social$
begin
  perform public.bc_admin_require_moderator();
  update public.user_reports set status='closed' where id=p_report_id and status<>'closed';
  if found then perform public.bc_admin_audit_event('resolve_report',p_report_id::text,'{}'::jsonb); end if;
  return found;
end;
$social$;
revoke all on function public.bc_admin_resolve_report(bigint) from public,anon;
grant execute on function public.bc_admin_resolve_report(bigint) to authenticated;

create or replace function public.bc_admin_list_chat()
returns table(id bigint,room_id text,username text,content text,created_at timestamptz)
language plpgsql stable security definer set search_path=''
as $social$
begin
  perform public.bc_admin_require_owner();
  return query select m.id,m.room_id,m.username,m.content,m.created_at
  from public.chat_messages m order by m.created_at desc limit 100;
end;
$social$;
revoke all on function public.bc_admin_list_chat() from public,anon;
grant execute on function public.bc_admin_list_chat() to authenticated;

create or replace function public.bc_admin_list_direct_messages()
returns table(id bigint,sender_username text,recipient_username text,content text,created_at timestamptz)
language plpgsql stable security definer set search_path=''
as $social$
begin
  perform public.bc_admin_require_owner();
  return query select d.id,coalesce(s.username,'Удалённый игрок'),coalesce(r.username,'Удалённый игрок'),d.content,d.created_at
  from public.direct_messages d
  left join public.profiles s on s.id=d.sender_id
  left join public.profiles r on r.id=d.recipient_id
  order by d.created_at desc limit 100;
end;
$social$;
revoke all on function public.bc_admin_list_direct_messages() from public,anon;
grant execute on function public.bc_admin_list_direct_messages() to authenticated;

create or replace function public.bc_admin_delete_chat_message(p_message_id bigint)
returns boolean language plpgsql security definer set search_path=''
as $social$
declare n bigint;
begin
  perform public.bc_admin_require_owner();
  delete from public.chat_messages where id=p_message_id;
  get diagnostics n=row_count;
  if n>0 then perform public.bc_admin_audit_event('delete_chat_message',p_message_id::text,'{}'::jsonb); end if;
  return n>0;
end;
$social$;
revoke all on function public.bc_admin_delete_chat_message(bigint) from public,anon;
grant execute on function public.bc_admin_delete_chat_message(bigint) to authenticated;

create or replace function public.bc_admin_delete_direct_message(p_message_id bigint)
returns boolean language plpgsql security definer set search_path=''
as $social$
declare n bigint;
begin
  perform public.bc_admin_require_owner();
  delete from public.direct_messages where id=p_message_id;
  get diagnostics n=row_count;
  if n>0 then perform public.bc_admin_audit_event('delete_direct_message',p_message_id::text,'{}'::jsonb); end if;
  return n>0;
end;
$social$;
revoke all on function public.bc_admin_delete_direct_message(bigint) from public,anon;
grant execute on function public.bc_admin_delete_direct_message(bigint) to authenticated;

create or replace function public.bc_admin_clear_chat()
returns bigint language plpgsql security definer set search_path=''
as $social$
declare n bigint;
begin
  perform public.bc_admin_require_owner();
  delete from public.chat_messages;
  get diagnostics n=row_count;
  perform public.bc_admin_audit_event('clear_chat',null,jsonb_build_object('deleted',n));
  return n;
end;
$social$;
revoke all on function public.bc_admin_clear_chat() from public,anon;
grant execute on function public.bc_admin_clear_chat() to authenticated;

create or replace function public.bc_admin_clear_direct_messages()
returns bigint language plpgsql security definer set search_path=''
as $social$
declare n bigint;
begin
  perform public.bc_admin_require_owner();
  delete from public.direct_messages;
  get diagnostics n=row_count;
  perform public.bc_admin_audit_event('clear_direct_messages',null,jsonb_build_object('deleted',n));
  return n;
end;
$social$;
revoke all on function public.bc_admin_clear_direct_messages() from public,anon;
grant execute on function public.bc_admin_clear_direct_messages() to authenticated;

create or replace function public.bc_admin_adjust_xp(p_user_id uuid,p_amount bigint,p_mode text)
returns bigint language plpgsql security definer set search_path=''
as $social$
declare old_xp bigint; new_xp bigint; target_role text;
begin
  perform public.bc_admin_require_owner();
  if p_amount<0 or p_amount>2147483647 then raise exception 'Количество XP вне допустимого диапазона.'; end if;
  if p_mode is null or p_mode not in ('add','subtract','set') then raise exception 'Неизвестный режим.'; end if;
  select coalesce(r.role,'player') into target_role from public.profiles p left join public.bc_admin_roles r on r.user_id=p.id where p.id=p_user_id for update of p;
  if not found then raise exception 'Игрок не найден.'; end if;
  if public.bc_current_admin_role()='admin' and target_role in ('owner','admin') then raise exception 'Администратор не может менять XP владельца или другого администратора.'; end if;
  select xp into old_xp from public.profiles where id=p_user_id for update;
  new_xp:=case when p_mode='add' then least(2147483647::bigint,old_xp+p_amount)
               when p_mode='subtract' then greatest(0,old_xp-p_amount)
               else p_amount end;
  update public.profiles set xp=new_xp::integer where id=p_user_id;
  perform public.bc_admin_audit_event('adjust_xp',p_user_id::text,jsonb_build_object('mode',p_mode,'amount',p_amount,'old_xp',old_xp,'new_xp',new_xp));
  return new_xp;
end;
$social$;
revoke all on function public.bc_admin_adjust_xp(uuid,bigint,text) from public,anon;
grant execute on function public.bc_admin_adjust_xp(uuid,bigint,text) to authenticated;

create or replace function public.bc_admin_set_role(p_user_id uuid,p_role text)
returns text language plpgsql security definer set search_path=''
as $social$
declare old_role text;
begin
  perform public.bc_assert_account_active();
  if coalesce(public.bc_current_admin_role(),'')<>'owner' then raise exception 'Только владелец может менять роли.'; end if;
  if p_user_id is null or p_role is null or p_role not in ('player','moderator','admin') then raise exception 'Некорректная роль или игрок.'; end if;
  if not exists(select 1 from public.profiles where id=p_user_id) then raise exception 'Игрок не найден.'; end if;
  select role into old_role from public.bc_admin_roles where user_id=p_user_id for update;
  if old_role='owner' then raise exception 'Нельзя изменить роль владельца.'; end if;
  if p_role='player' then
    delete from public.bc_admin_roles where user_id=p_user_id;
  else
    insert into public.bc_admin_roles(user_id,role) values(p_user_id,p_role)
    on conflict(user_id) do update set role=excluded.role;
  end if;
  perform public.bc_admin_audit_event('set_role',p_user_id::text,jsonb_build_object('old_role',coalesce(old_role,'player'),'new_role',p_role));
  return p_role;
end;
$social$;
revoke all on function public.bc_admin_set_role(uuid,text) from public,anon;
grant execute on function public.bc_admin_set_role(uuid,text) to authenticated;

create or replace function public.bc_admin_list_sanctions()
returns table(id uuid,username text,kind text,reason text,created_at timestamptz,expires_at timestamptz,revoked_at timestamptz)
language plpgsql stable security definer set search_path=''
as $social$
begin
  perform public.bc_admin_require_owner();
  return query select s.id,coalesce(p.username,'Удалённый игрок'),s.kind,s.reason,s.created_at,s.expires_at,s.revoked_at
  from public.bc_sanctions s left join public.profiles p on p.id=s.user_id
  order by s.created_at desc limit 300;
end;
$social$;
revoke all on function public.bc_admin_list_sanctions() from public,anon;
grant execute on function public.bc_admin_list_sanctions() to authenticated;

create or replace function public.bc_admin_set_sanction(p_user_id uuid,p_kind text,p_reason text,p_hours integer)
returns uuid language plpgsql security definer set search_path=''
as $social$
declare v_id uuid; v_expires timestamptz; v_actor_role text; v_target_role text;
begin
  perform public.bc_admin_require_owner();
  if p_user_id is null or not exists(select 1 from auth.users where id=p_user_id) then raise exception 'Игрок не найден.'; end if;
  v_actor_role:=public.bc_current_admin_role();
  select role into v_target_role from public.bc_admin_roles where user_id=p_user_id;
  if v_target_role='owner' or (v_actor_role='admin' and v_target_role='admin') then raise exception 'Недостаточно прав для ограничения этого администратора.'; end if;
  if p_kind is null or p_kind not in ('account_lock','chat_mute') then raise exception 'Неизвестный тип ограничения.'; end if;
  if char_length(btrim(coalesce(p_reason,'')))<1 or char_length(p_reason)>500 then raise exception 'Укажи причину ограничения.'; end if;
  if p_hours is null or p_hours<0 or p_hours>8760 then raise exception 'Срок должен быть от 0 до 8760 часов.'; end if;
  v_expires:=case when p_hours=0 then null else now()+make_interval(hours=>p_hours) end;
  insert into public.bc_sanctions(user_id,kind,reason,created_by,expires_at)
  values(p_user_id,p_kind,btrim(p_reason),auth.uid(),v_expires) returning id into v_id;
  perform public.bc_admin_audit_event('set_sanction',p_user_id::text,jsonb_build_object('sanction_id',v_id,'kind',p_kind,'hours',p_hours,'reason',p_reason));
  return v_id;
end;
$social$;
revoke all on function public.bc_admin_set_sanction(uuid,text,text,integer) from public,anon;
grant execute on function public.bc_admin_set_sanction(uuid,text,text,integer) to authenticated;

create or replace function public.bc_admin_revoke_sanction(p_sanction_id uuid)
returns boolean language plpgsql security definer set search_path=''
as $social$
declare v_user uuid; v_target_role text; v_actor_role text;
begin
  perform public.bc_admin_require_owner();
  update public.bc_sanctions set revoked_at=now(),revoked_by=auth.uid()
  where id=p_sanction_id and revoked_at is null returning user_id into v_user;
  if not found then return false; end if;
  v_actor_role:=public.bc_current_admin_role();
  select role into v_target_role from public.bc_admin_roles where user_id=v_user;
  if v_target_role='owner' or (v_actor_role='admin' and v_target_role='admin') then raise exception 'Недостаточно прав для снятия ограничения с этого администратора.'; end if;
  perform public.bc_admin_audit_event('revoke_sanction',v_user::text,jsonb_build_object('sanction_id',p_sanction_id));
  return true;
end;
$social$;
revoke all on function public.bc_admin_revoke_sanction(uuid) from public,anon;
grant execute on function public.bc_admin_revoke_sanction(uuid) to authenticated;

create or replace function public.bc_admin_list_audit()
returns table(actor_username text,action text,target_id text,details jsonb,created_at timestamptz)
language plpgsql stable security definer set search_path=''
as $social$
begin
  perform public.bc_admin_require_owner();
  return query select coalesce(p.username,'Удалённый администратор'),a.action,a.target_id,a.details,a.created_at
  from public.bc_admin_audit_log a left join public.profiles p on p.id=a.actor_id
  order by a.created_at desc limit 300;
end;
$social$;
revoke all on function public.bc_admin_list_audit() from public,anon;
grant execute on function public.bc_admin_list_audit() to authenticated;

create or replace function public.bc_admin_send_notification(p_user_id uuid,p_title text,p_body text,p_kind text)
returns integer language plpgsql security definer set search_path=''
as $social$
declare n integer;
begin
  perform public.bc_admin_require_owner();
  if char_length(btrim(coalesce(p_title,'')))<1 or char_length(p_title)>120 then raise exception 'Заголовок: от 1 до 120 символов.'; end if;
  if char_length(coalesce(p_body,''))>1000 then raise exception 'Текст уведомления слишком длинный.'; end if;
  if p_kind is null or p_kind not in ('reward','warning','update','system','admin','info') then raise exception 'Неизвестный тип уведомления.'; end if;
  if p_user_id is null then
    insert into public.bc_notifications(user_id,title,body,kind)
    select id,btrim(p_title),coalesce(p_body,''),p_kind from public.profiles;
  else
    if not exists(select 1 from public.profiles where id=p_user_id) then raise exception 'Игрок не найден.'; end if;
    insert into public.bc_notifications(user_id,title,body,kind) values(p_user_id,btrim(p_title),coalesce(p_body,''),p_kind);
  end if;
  get diagnostics n=row_count;
  perform public.bc_admin_audit_event('send_notification',coalesce(p_user_id::text,'ALL'),jsonb_build_object('title',p_title,'kind',p_kind,'recipients',n));
  return n;
end;
$social$;
revoke all on function public.bc_admin_send_notification(uuid,text,text,text) from public,anon;
grant execute on function public.bc_admin_send_notification(uuid,text,text,text) to authenticated;


-- Server-owned Steel Arena garage, run ledger and bounded rewards.
create table if not exists public.bc_steel_accounts (
  user_id uuid primary key references auth.users(id) on delete cascade,
  credits bigint not null default 0 check (credits >= 0),
  unlocked_classes jsonb not null default '{"medium":true,"scout":false,"heavy":false}'::jsonb
    check (jsonb_typeof(unlocked_classes)='object'),
  unlocked_paints jsonb not null default '{"olive":true,"desert":false,"arctic":false,"digital":false,"overlord":false,"wraith":false,"abyss":false,"toxin":false}'::jsonb
    check (jsonb_typeof(unlocked_paints)='object'),
  selected_class text not null default 'medium' check (selected_class in ('medium','scout','heavy')),
  selected_paint text not null default 'olive' check (selected_paint in ('olive','desert','arctic','digital','overlord','wraith','abyss','toxin')),
  best_kills integer not null default 0 check (best_kills >= 0),
  daily_date date not null default current_date,
  daily_credits bigint not null default 0 check (daily_credits >= 0),
  daily_xp bigint not null default 0 check (daily_xp >= 0),
  updated_at timestamptz not null default now()
);
alter table public.bc_steel_accounts enable row level security;
revoke all on public.bc_steel_accounts from public,anon,authenticated;

create table if not exists public.bc_steel_runs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  mode text not null check (mode in ('survival','capture','defense')),
  map text not null check (map in ('depot','canyon','arctic')),
  tank_class text not null check (tank_class in ('medium','scout','heavy')),
  status text not null default 'active' check (status in ('active','finished','abandoned')),
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  elapsed_seconds integer not null default 0 check (elapsed_seconds >= 0),
  claimed_kills integer not null default 0 check (claimed_kills >= 0),
  validated_kills integer not null default 0 check (validated_kills >= 0),
  claimed_wave integer not null default 1 check (claimed_wave >= 1),
  validated_wave integer not null default 1 check (validated_wave >= 1),
  claimed_bosses integer not null default 0 check (claimed_bosses >= 0),
  validated_bosses integer not null default 0 check (validated_bosses >= 0),
  won boolean not null default false,
  xp_awarded bigint not null default 0 check (xp_awarded >= 0),
  credits_awarded bigint not null default 0 check (credits_awarded >= 0)
);
create unique index if not exists bc_steel_one_active_run_idx on public.bc_steel_runs(user_id) where status='active';
create index if not exists bc_steel_runs_user_created_idx on public.bc_steel_runs(user_id,started_at desc);
alter table public.bc_steel_runs enable row level security;
revoke all on public.bc_steel_runs from public,anon,authenticated;

create table if not exists public.bc_steel_rewards (
  run_id uuid primary key references public.bc_steel_runs(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  credits bigint not null default 0 check (credits >= 0),
  xp bigint not null default 0 check (xp >= 0),
  kills integer not null default 0 check (kills >= 0),
  wave integer not null default 1 check (wave >= 1),
  bosses integer not null default 0 check (bosses >= 0),
  won boolean not null default false,
  created_at timestamptz not null default now()
);
alter table public.bc_steel_rewards enable row level security;
revoke all on public.bc_steel_rewards from public,anon,authenticated;

create table if not exists public.bc_steel_requests (
  user_id uuid not null references auth.users(id) on delete cascade,
  request_id uuid not null,
  action text not null,
  response jsonb,
  created_at timestamptz not null default now(),
  primary key(user_id,request_id)
);
alter table public.bc_steel_requests enable row level security;
revoke all on public.bc_steel_requests from public,anon,authenticated;

create or replace function public.bc_steel_action(p_action text,p_payload jsonb default '{}'::jsonb,p_request_id uuid default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $steel$
declare
  v_user uuid:=auth.uid();
  v_account public.bc_steel_accounts%rowtype;
  v_run public.bc_steel_runs%rowtype;
  v_request_action text;
  v_cached jsonb;
  v_response jsonb;
  v_state jsonb;
  v_run_id uuid;
  v_mode text;
  v_map text;
  v_class text;
  v_paint text;
  v_cost bigint;
  v_elapsed integer;
  v_elapsed_to_wave integer;
  v_wave_duration integer;
  v_i integer;
  v_max_wave integer;
  v_claimed_kills integer;
  v_claimed_wave integer;
  v_claimed_bosses integer;
  v_valid_kills integer;
  v_valid_wave integer;
  v_valid_bosses integer;
  v_valid_won boolean;
  v_xp_raw bigint;
  v_credits_raw bigint;
  v_xp_award bigint;
  v_credits_award bigint;
  v_daily_xp bigint;
  v_daily_credits bigint;
  v_profile_xp bigint;
begin
  if v_user is null then raise exception 'Нужно войти в аккаунт.'; end if;
  perform public.bc_assert_account_active();

  insert into public.bc_steel_accounts(user_id) values(v_user)
  on conflict(user_id) do nothing;
  select * into v_account from public.bc_steel_accounts where user_id=v_user for update;

  if p_action='load' then
    perform public.bc_social_rate_limit('steel_load',30,10);
    v_state:=jsonb_build_object(
      'credits',v_account.credits,
      'unlocked',v_account.unlocked_classes,
      'selected',v_account.selected_class,
      'paint',v_account.selected_paint,
      'unlockedPaints',v_account.unlocked_paints,
      'bestKills',v_account.best_kills
    );
    return jsonb_build_object('state',v_state);
  end if;

  if p_action is null or p_action not in ('start','finish','abandon','buy_class','select_class','buy_paint','select_paint') then
    raise exception 'Неизвестное действие Steel Arena.';
  end if;
  if p_request_id is null then raise exception 'Не передан идентификатор запроса.'; end if;

  insert into public.bc_steel_requests(user_id,request_id,action)
  values(v_user,p_request_id,p_action)
  on conflict(user_id,request_id) do nothing;
  select action,response into v_request_action,v_cached
  from public.bc_steel_requests
  where user_id=v_user and request_id=p_request_id
  for update;
  if v_request_action<>p_action then raise exception 'Идентификатор уже использован для другого действия.'; end if;
  if v_cached is not null then return v_cached; end if;

  if p_action='start' then
    v_mode:=coalesce(p_payload->>'mode','survival');
    v_map:=coalesce(p_payload->>'map','depot');
    v_class:=coalesce(p_payload->>'class',v_account.selected_class);
    if v_mode not in ('survival','capture','defense') then raise exception 'Неизвестный режим операции.'; end if;
    if v_map not in ('depot','canyon','arctic') then raise exception 'Неизвестная карта.'; end if;
    if v_class<>v_account.selected_class or coalesce((v_account.unlocked_classes->>v_class)::boolean,false)=false then
      raise exception 'Выбранная боевая машина не подтверждена ангаром.';
    end if;
    perform public.bc_social_rate_limit('steel_start',10,3600);
    update public.bc_steel_runs set status='abandoned',finished_at=now()
    where user_id=v_user and status='active';
    insert into public.bc_steel_runs(user_id,mode,map,tank_class)
    values(v_user,v_mode,v_map,v_account.selected_class)
    returning id into v_run_id;
    v_state:=jsonb_build_object(
      'credits',v_account.credits,
      'unlocked',v_account.unlocked_classes,
      'selected',v_account.selected_class,
      'paint',v_account.selected_paint,
      'unlockedPaints',v_account.unlocked_paints,
      'bestKills',v_account.best_kills
    );
    v_response:=jsonb_build_object('run_id',v_run_id,'started_at',now(),'state',v_state);

  elsif p_action='finish' then
    v_run_id:=nullif(p_payload->>'run_id','')::uuid;
    if v_run_id is null then raise exception 'Не найден идентификатор операции.'; end if;
    select * into v_run from public.bc_steel_runs
    where id=v_run_id and user_id=v_user for update;
    if not found or v_run.status<>'active' then raise exception 'Операция уже закрыта или не принадлежит аккаунту.'; end if;

    v_elapsed:=greatest(0,floor(extract(epoch from (clock_timestamp()-v_run.started_at)))::integer);
    if v_elapsed>7200 then
      update public.bc_steel_runs set status='abandoned',finished_at=now(),elapsed_seconds=v_elapsed where id=v_run_id;
      v_state:=jsonb_build_object('credits',v_account.credits,'unlocked',v_account.unlocked_classes,'selected',v_account.selected_class,'paint',v_account.selected_paint,'unlockedPaints',v_account.unlocked_paints,'bestKills',v_account.best_kills);
      v_response:=jsonb_build_object('state',v_state,'xp_awarded',0,'credits_awarded',0,'validated_kills',0,'validated_wave',1,'validated_bosses',0,'elapsed_seconds',v_elapsed,'won',false,'abandoned',true);
      update public.bc_steel_requests set response=v_response where user_id=v_user and request_id=p_request_id;
      return v_response;
    end if;
    v_claimed_kills:=greatest(0,least(10000,coalesce(nullif(p_payload->>'kills','')::integer,0)));
    v_claimed_wave:=greatest(1,least(1000,coalesce(nullif(p_payload->>'wave','')::integer,1)));
    v_claimed_bosses:=greatest(0,least(100,coalesce(nullif(p_payload->>'bosses','')::integer,0)));

    if v_run.mode='survival' then
      v_max_wave:=1;
      v_elapsed_to_wave:=0;
      for v_i in 1..50 loop
        if v_elapsed<v_elapsed_to_wave then exit; end if;
        v_max_wave:=v_i;
        v_wave_duration:=case when v_i=1 then 15 when v_i=2 then 20 when v_i=3 then 30 else 30+(v_i-3)*7 end;
        v_elapsed_to_wave:=v_elapsed_to_wave+v_wave_duration+5;
      end loop;
    else
      v_max_wave:=1;
    end if;
    v_valid_wave:=least(v_claimed_wave,v_max_wave);
    v_valid_kills:=least(v_claimed_kills,greatest(0,floor(v_elapsed*0.35)::integer),500);
    v_valid_bosses:=least(v_claimed_bosses,floor(v_valid_wave/5.0)::integer);
    v_valid_won:=case when p_payload->>'won'='true' then true else false end;
    if v_run.mode='survival' or (v_run.mode='capture' and v_elapsed<38) or (v_run.mode='defense' and v_elapsed<90) then
      v_valid_won:=false;
    end if;

    if v_elapsed<20 then
      v_xp_raw:=0;
      v_credits_raw:=0;
    else
      v_xp_raw:=least(1000::bigint,greatest(10::bigint,v_valid_kills*12::bigint+v_valid_wave*8::bigint));
      v_credits_raw:=least(500::bigint,greatest(25::bigint,v_valid_kills*35::bigint+v_valid_wave*30::bigint+v_valid_bosses*125::bigint));
    end if;

    v_daily_xp:=case when v_account.daily_date=current_date then v_account.daily_xp else 0 end;
    v_daily_credits:=case when v_account.daily_date=current_date then v_account.daily_credits else 0 end;
    select xp::bigint into v_profile_xp from public.profiles where id=v_user for update;
    if not found then raise exception 'Профиль командира не найден.'; end if;
    v_xp_award:=least(v_xp_raw,greatest(0,5000-v_daily_xp),greatest(0,2147483647-v_profile_xp));
    v_credits_award:=least(v_credits_raw,greatest(0,1500-v_daily_credits));

    update public.profiles set xp=(v_profile_xp+v_xp_award)::integer where id=v_user;
    update public.bc_steel_accounts
    set credits=credits+v_credits_award,
        daily_date=current_date,
        daily_xp=v_daily_xp+v_xp_award,
        daily_credits=v_daily_credits+v_credits_award,
        best_kills=greatest(best_kills,v_valid_kills),
        updated_at=now()
    where user_id=v_user returning * into v_account;

    update public.bc_steel_runs
    set status='finished',finished_at=now(),elapsed_seconds=v_elapsed,
        claimed_kills=v_claimed_kills,validated_kills=v_valid_kills,
        claimed_wave=v_claimed_wave,validated_wave=v_valid_wave,
        claimed_bosses=v_claimed_bosses,validated_bosses=v_valid_bosses,
        won=v_valid_won,xp_awarded=v_xp_award,credits_awarded=v_credits_award
    where id=v_run_id;
    insert into public.bc_steel_rewards(run_id,user_id,credits,xp,kills,wave,bosses,won)
    values(v_run_id,v_user,v_credits_award,v_xp_award,v_valid_kills,v_valid_wave,v_valid_bosses,v_valid_won);

    v_state:=jsonb_build_object(
      'credits',v_account.credits,
      'unlocked',v_account.unlocked_classes,
      'selected',v_account.selected_class,
      'paint',v_account.selected_paint,
      'unlockedPaints',v_account.unlocked_paints,
      'bestKills',v_account.best_kills
    );
    v_response:=jsonb_build_object(
      'state',v_state,'xp_awarded',v_xp_award,'credits_awarded',v_credits_award,
      'validated_kills',v_valid_kills,'validated_wave',v_valid_wave,
      'validated_bosses',v_valid_bosses,'elapsed_seconds',v_elapsed,'won',v_valid_won
    );

  elsif p_action='abandon' then
    perform public.bc_social_rate_limit('steel_abandon',20,3600);
    v_run_id:=nullif(p_payload->>'run_id','')::uuid;
    update public.bc_steel_runs set status='abandoned',finished_at=now()
    where id=v_run_id and user_id=v_user and status='active';
    v_response:=jsonb_build_object('abandoned',found);

  elsif p_action='buy_class' or p_action='select_class' then
    v_class:=p_payload->>'class';
    if v_class is null or v_class not in ('medium','scout','heavy') then raise exception 'Неизвестный класс танка.'; end if;
    if p_action='buy_class' then
      if not coalesce((v_account.unlocked_classes->>v_class)::boolean,false) then
        v_cost:=case v_class when 'scout' then 350 when 'heavy' then 700 else 0 end;
        if v_account.credits<v_cost then raise exception 'Недостаточно кредитов в ангаре.'; end if;
        perform public.bc_social_rate_limit('steel_garage',20,3600);
        update public.bc_steel_accounts
        set credits=credits-v_cost,
            unlocked_classes=jsonb_set(unlocked_classes,array[v_class],'true'::jsonb,true),
            selected_class=v_class,updated_at=now()
        where user_id=v_user returning * into v_account;
      else
        perform public.bc_social_rate_limit('steel_garage_select',30,60);
        update public.bc_steel_accounts set selected_class=v_class,updated_at=now()
        where user_id=v_user returning * into v_account;
      end if;
    else
      if not coalesce((v_account.unlocked_classes->>v_class)::boolean,false) then raise exception 'Этот танк ещё закрыт.'; end if;
      perform public.bc_social_rate_limit('steel_garage_select',30,60);
      update public.bc_steel_accounts set selected_class=v_class,updated_at=now()
      where user_id=v_user returning * into v_account;
    end if;
    v_state:=jsonb_build_object(
      'credits',v_account.credits,'unlocked',v_account.unlocked_classes,
      'selected',v_account.selected_class,'paint',v_account.selected_paint,
      'unlockedPaints',v_account.unlocked_paints,'bestKills',v_account.best_kills
    );
    v_response:=jsonb_build_object('state',v_state);

  elsif p_action='buy_paint' or p_action='select_paint' then
    v_paint:=p_payload->>'paint';
    if v_paint is null or v_paint not in ('olive','desert','arctic','digital','overlord','wraith','abyss','toxin') then raise exception 'Неизвестный камуфляж.'; end if;
    if p_action='buy_paint' then
      if not coalesce((v_account.unlocked_paints->>v_paint)::boolean,false) then
        v_cost:=case v_paint when 'desert' then 250 when 'arctic' then 250 when 'digital' then 500 when 'overlord' then 650 when 'wraith' then 700 when 'abyss' then 800 when 'toxin' then 650 else 0 end;
        if v_account.credits<v_cost then raise exception 'Недостаточно кредитов в ангаре.'; end if;
        perform public.bc_social_rate_limit('steel_garage',20,3600);
        update public.bc_steel_accounts
        set credits=credits-v_cost,
            unlocked_paints=jsonb_set(unlocked_paints,array[v_paint],'true'::jsonb,true),
            selected_paint=v_paint,updated_at=now()
        where user_id=v_user returning * into v_account;
      else
        perform public.bc_social_rate_limit('steel_garage_select',30,60);
        update public.bc_steel_accounts set selected_paint=v_paint,updated_at=now()
        where user_id=v_user returning * into v_account;
      end if;
    else
      if not coalesce((v_account.unlocked_paints->>v_paint)::boolean,false) then raise exception 'Этот камуфляж ещё закрыт.'; end if;
      perform public.bc_social_rate_limit('steel_garage_select',30,60);
      update public.bc_steel_accounts set selected_paint=v_paint,updated_at=now()
      where user_id=v_user returning * into v_account;
    end if;
    v_state:=jsonb_build_object(
      'credits',v_account.credits,'unlocked',v_account.unlocked_classes,
      'selected',v_account.selected_class,'paint',v_account.selected_paint,
      'unlockedPaints',v_account.unlocked_paints,'bestKills',v_account.best_kills
    );
    v_response:=jsonb_build_object('state',v_state);
  end if;

  update public.bc_steel_requests set response=v_response
  where user_id=v_user and request_id=p_request_id;
  return v_response;
end;
$steel$;
revoke all on function public.bc_steel_action(text,jsonb,uuid) from public,anon;
grant execute on function public.bc_steel_action(text,jsonb,uuid) to authenticated;
