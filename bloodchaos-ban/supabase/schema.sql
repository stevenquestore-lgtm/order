-- BLOODCHAOS ONLINE — Supabase SQL setup
-- Run the whole script in Supabase Dashboard > SQL Editor > New query.
create extension if not exists pgcrypto;

-- Clients need schema visibility for PostgREST, never CREATE rights.
-- Prevent object-shadowing attacks against SECURITY DEFINER functions.
revoke create on schema public from public, anon, authenticated;
grant usage on schema public to anon, authenticated;
create schema if not exists extensions;
revoke create on schema extensions from public, anon, authenticated;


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
returns trigger language plpgsql security definer set search_path = '' as $$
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
returns integer language plpgsql security definer set search_path = '' as $$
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
revoke all on public.chat_messages,public.direct_messages,public.user_blocks,public.user_reports from public,anon,authenticated;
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
  last_load_at timestamptz,
  updated_at timestamptz not null default clock_timestamp()
);
alter table public.bc_casino_accounts add column if not exists last_load_at timestamptz;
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
set search_path = ''
as $$
declare
  b bytea := extensions.gen_random_bytes(4);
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
set search_path = ''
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
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_now timestamptz := clock_timestamp();
  v_action text := lower(trim(coalesce(p_action,'')));
  v_account public.bc_casino_accounts;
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
  perform 1 from public.profiles p where p.id=v_user for update;
  if not found then raise exception 'Профиль пользователя не найден.'; end if;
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
          balance=greatest(balance,100),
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
    update public.bc_casino_accounts set last_load_at=v_now,updated_at=v_now where user_id=v_user;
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
  last_load_at timestamptz,
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default clock_timestamp()
);
alter table public.bc_pet_accounts add column if not exists last_load_at timestamptz;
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
  v_cached_action text;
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
  perform 1 from public.profiles p where p.id=v_user for update;
  if not found then raise exception 'Профиль пользователя не найден.'; end if;
  v_now:=clock_timestamp();
  if public.bc_user_is_restricted('account_lock') then raise exception 'Аккаунт ограничен.' using errcode='42501'; end if;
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
    select action,response into v_cached_action,v_cached from public.bc_pet_requests
    where user_id=v_user and request_id=p_request_id;
    if found then
      if v_cached_action<>v_action then raise exception 'Этот идентификатор уже использован для другого действия.'; end if;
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

  if v_action='load' and v_account.last_load_at is not null
     and v_now-v_account.last_load_at<interval '250 milliseconds' then
    raise exception 'Слишком частые запросы. Подожди немного.';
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
      if v_level < (case v_choice when 'standard' then 1 when 'carbon' then 5 when 'frost' then 12 when 'inferno' then 20 else 30 end) then raise exception 'Этот камуфляж ещё закрыт.'; end if;
      v_skin:=v_choice;
      v_choice:=coalesce(p_payload->>'accessory',v_accessory);
      if v_choice not in ('none','crown','glasses','armor','santa') then raise exception 'Некорректный аксессуар.'; end if;
      if v_level < (case v_choice when 'none' then 1 when 'crown' then 6 when 'glasses' then 11 when 'armor' then 21 else 1 end) then raise exception 'Этот аксессуар ещё закрыт.'; end if;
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
    achievements=v_achievements,
    last_action_at=case when v_action='load' then v_account.last_action_at else v_now end,
    last_load_at=case when v_action='load' then v_now else v_account.last_load_at end,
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

-- BLOODCHAOS account, chat and moderation hardening.
-- Uses the existing bc_admin_roles / bc_user_sanctions / bc_admin_audit / bc_notifications model.

create extension if not exists pgcrypto;

create table if not exists public.bc_admin_roles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null check (role in ('owner','admin','moderator')),
  created_at timestamptz not null default now()
);
create table if not exists public.bc_user_sanctions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('chat_mute','account_lock')),
  reason text not null check (char_length(reason) between 1 and 300),
  expires_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz not null default now(),
  created_by uuid references auth.users(id) on delete set null
);
create index if not exists bc_user_sanctions_active_idx
  on public.bc_user_sanctions(user_id,kind,expires_at) where revoked_at is null;
create table if not exists public.bc_admin_audit (
  id bigint generated always as identity primary key,
  actor_id uuid references auth.users(id) on delete set null,
  action text not null,
  target_id uuid,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create table if not exists public.bc_notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 90),
  body text not null default '' check (char_length(body) <= 700),
  kind text not null default 'admin' check (kind in ('info','update','reward','admin','warning')),
  read_at timestamptz,
  created_at timestamptz not null default now(),
  created_by uuid references auth.users(id) on delete set null
);
create index if not exists bc_notifications_user_created_idx on public.bc_notifications(user_id,created_at desc);
create index if not exists bc_user_reports_reporter_created_idx on public.user_reports(reporter_id,created_at desc);

create table if not exists public.user_backups (
  user_id uuid primary key references auth.users(id) on delete cascade,
  payload jsonb not null default '{}'::jsonb check (jsonb_typeof(payload)='object'),
  updated_at timestamptz not null default now()
);
alter table public.user_backups enable row level security;
revoke all on public.user_backups from public,anon,authenticated;
drop policy if exists "users create own backup" on public.user_backups;
drop policy if exists "users read own backup" on public.user_backups;
drop policy if exists "users update own backup" on public.user_backups;
drop policy if exists "bc users read own backup" on public.user_backups;
create policy "bc users read own backup" on public.user_backups
  for select to authenticated using (user_id=(select auth.uid()));
grant select on public.user_backups to authenticated;
create table if not exists public.bc_chat_rate_limits (
  user_id uuid primary key references auth.users(id) on delete cascade,
  window_started_at timestamptz not null,
  last_sent_at timestamptz not null,
  message_count integer not null default 0 check (message_count between 0 and 20)
);

alter table public.bc_admin_roles enable row level security;
alter table public.bc_user_sanctions enable row level security;
alter table public.bc_admin_audit enable row level security;
alter table public.bc_notifications enable row level security;
alter table public.bc_chat_rate_limits enable row level security;

revoke all on public.bc_admin_roles,public.bc_user_sanctions,public.bc_admin_audit,public.bc_chat_rate_limits from public,anon,authenticated;
revoke all on public.bc_notifications from public,anon,authenticated;
grant select,update(read_at) on public.bc_notifications to authenticated;
drop policy if exists "users read own blood notifications" on public.bc_notifications;
drop policy if exists "users mark own blood notifications read" on public.bc_notifications;
drop policy if exists "users read own notifications" on public.bc_notifications;
drop policy if exists "users mark own notifications read" on public.bc_notifications;
create policy "users read own blood notifications" on public.bc_notifications
  for select to authenticated using (user_id=(select auth.uid()));
create policy "users mark own blood notifications read" on public.bc_notifications
  for update to authenticated using (user_id=(select auth.uid()))
  with check (user_id=(select auth.uid()));

create or replace function public.bc_create_profile()
returns trigger
language plpgsql security definer
set search_path = ''
as $function$
declare raw_name text; clean_name text; candidate text;
begin
  raw_name:=coalesce(new.raw_user_meta_data->>'username',split_part(new.email,'@',1),'Commander');
  clean_name:=left(regexp_replace(raw_name,'[^A-Za-zА-Яа-яЁё0-9_]','','g'),14);
  if char_length(clean_name)<3 then clean_name:='Tank'; end if;
  candidate:=clean_name;
  while exists(select 1 from public.profiles p where lower(p.username)=lower(candidate)) loop
    candidate:=left(clean_name,14)||'_'||substr(replace(pg_catalog.gen_random_uuid()::text,'-',''),1,4);
  end loop;
  insert into public.profiles(id,username) values(new.id,candidate) on conflict(id) do nothing;
  return new;
end;
$function$;
revoke all on function public.bc_create_profile() from public,anon,authenticated;
revoke all on function public.bc_add_xp(integer) from public,anon,authenticated;
grant execute on function public.bc_add_xp(integer) to service_role;

create or replace function public.bc_user_is_restricted(p_kind text)
returns boolean
language sql stable security definer
set search_path = ''
as $function$
  select exists (
    select 1 from public.bc_user_sanctions s
    where s.user_id=(select auth.uid())
      and s.kind=p_kind
      and s.revoked_at is null
      and (s.expires_at is null or s.expires_at>now())
  );
$function$;
revoke all on function public.bc_user_is_restricted(text) from public,anon;
grant execute on function public.bc_user_is_restricted(text) to authenticated;

create or replace function public.bc_my_active_sanction()
returns table(kind text,reason text,expires_at timestamptz)
language sql stable security definer
set search_path = ''
as $function$
  select s.kind,s.reason,s.expires_at
  from public.bc_user_sanctions s
  where s.user_id=(select auth.uid())
    and s.revoked_at is null
    and (s.expires_at is null or s.expires_at>now())
  order by case s.kind when 'account_lock' then 0 else 1 end,s.created_at desc
  limit 5;
$function$;
revoke all on function public.bc_my_active_sanction() from public,anon;
grant execute on function public.bc_my_active_sanction() to authenticated;

-- Award duel XP only to participants whose account is not currently locked.
-- Profile row locks serialize reward decisions with sanction creation/revocation.
create or replace function public.bc_award_duel_rewards(
  p_room_id uuid,
  p_host_id uuid,
  p_guest_id uuid,
  p_winner_id uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_now timestamptz := clock_timestamp();
begin
  if p_room_id is null or p_host_id is null or p_guest_id is null
     or p_host_id = p_guest_id
     or (p_winner_id is not null and p_winner_id not in (p_host_id,p_guest_id)) then
    raise exception 'Invalid duel reward participants';
  end if;
  if not exists (
    select 1 from public.duel_rooms r
    where r.id=p_room_id and r.host_id=p_host_id and r.guest_id=p_guest_id
      and r.status='finished' and r.winner_id is not distinct from p_winner_id
  ) then
    raise exception 'Duel reward participants do not match the room';
  end if;

  perform p.id
  from public.profiles p
  where p.id in (p_host_id,p_guest_id)
  order by p.id
  for update;
  v_now:=clock_timestamp();

  with participants(user_id,xp_awarded) as (
    values
      (p_host_id,case when p_winner_id=p_host_id then 25 else 10 end),
      (p_guest_id,case when p_winner_id=p_guest_id then 25 else 10 end)
  ),
  eligible as (
    select x.user_id,x.xp_awarded
    from participants x
    where not exists (
      select 1
      from public.bc_user_sanctions s
      where s.user_id=x.user_id
        and s.kind='account_lock'
        and s.revoked_at is null
        and (s.expires_at is null or s.expires_at>v_now)
    )
  ),
  inserted_rewards as (
    insert into public.duel_rewards(room_id,user_id,xp_awarded)
    select p_room_id,e.user_id,e.xp_awarded
    from eligible e
    on conflict(room_id,user_id) do nothing
    returning user_id,xp_awarded
  )
  update public.profiles p
    set xp=least(2147483647::bigint,coalesce(p.xp,0)::bigint+r.xp_awarded)::integer
  from inserted_rewards r
  where p.id=r.user_id;
end;
$function$;
revoke all on function public.bc_award_duel_rewards(uuid,uuid,uuid,uuid) from public,anon,authenticated;

create or replace function public.bc_current_admin_role()
returns text
language sql stable security definer
set search_path = ''
as $function$
  select r.role from public.bc_admin_roles r
  where r.user_id=(select auth.uid())
    and not public.bc_user_is_restricted('account_lock')
  limit 1;
$function$;
revoke all on function public.bc_current_admin_role() from public,anon;
grant execute on function public.bc_current_admin_role() to authenticated;

create or replace function public.bc_admin_require_owner()
returns void
language plpgsql volatile security definer
set search_path = ''
as $function$
declare v_uid uuid := (select auth.uid());
begin
  if v_uid is null then raise exception 'Нужно войти в аккаунт.' using errcode='42501'; end if;
  perform 1 from public.profiles p where p.id=v_uid for update;
  if not found then raise exception 'Профиль пользователя не найден.'; end if;
  if public.bc_user_is_restricted('account_lock') then raise exception 'Аккаунт ограничен.' using errcode='42501'; end if;
  if coalesce(public.bc_current_admin_role(),'') not in ('owner','admin') then
    raise exception 'Недостаточно прав: требуется owner/admin.' using errcode='42501';
  end if;
end;
$function$;
revoke all on function public.bc_admin_require_owner() from public,anon,authenticated;

create or replace function public.bc_consume_chat_rate_limit(p_user_id uuid)
returns void
language plpgsql security definer
set search_path = ''
as $function$
declare
  v_now timestamptz:=clock_timestamp();
  v_started timestamptz;
  v_last timestamptz;
  v_count integer;
begin
  if p_user_id is null or p_user_id is distinct from auth.uid() then
    raise exception 'Invalid chat sender' using errcode='42501';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(p_user_id::text,0));
  select r.window_started_at,r.last_sent_at,r.message_count
    into v_started,v_last,v_count
    from public.bc_chat_rate_limits r where r.user_id=p_user_id for update;
  if not found then
    insert into public.bc_chat_rate_limits(user_id,window_started_at,last_sent_at,message_count)
    values(p_user_id,v_now,v_now,1);
    return;
  end if;
  if v_now-v_last<interval '1200 milliseconds' then
    raise exception 'Подожди перед отправкой следующего сообщения.' using errcode='P0001';
  end if;
  if v_now-v_started>=interval '1 minute' then
    update public.bc_chat_rate_limits
      set window_started_at=v_now,last_sent_at=v_now,message_count=1
      where user_id=p_user_id;
    return;
  end if;
  if v_count>=20 then
    raise exception 'Лимит сообщений достигнут. Попробуй через минуту.' using errcode='P0001';
  end if;
  update public.bc_chat_rate_limits
    set last_sent_at=v_now,message_count=message_count+1
    where user_id=p_user_id;
end;
$function$;
revoke all on function public.bc_consume_chat_rate_limit(uuid) from public,anon,authenticated;

create or replace function public.bc_guard_chat_insert()
returns trigger
language plpgsql security definer
set search_path = ''
as $function$
declare v_uid uuid:=(select auth.uid()); v_username text;
begin
  if v_uid is null or new.user_id is distinct from v_uid then
    raise exception 'Invalid chat sender' using errcode='42501';
  end if;
  perform 1 from public.profiles p where p.id=v_uid for update;
  if not found then raise exception 'Player profile not found'; end if;
  if public.bc_user_is_restricted('account_lock') or public.bc_user_is_restricted('chat_mute') then
    raise exception 'Отправка сообщений ограничена для этого аккаунта.' using errcode='42501';
  end if;
  if new.room_id not in ('general','squad','trade','recruit') then raise exception 'Unknown chat room'; end if;
  select p.username into v_username from public.profiles p where p.id=v_uid;
  if v_username is null then raise exception 'Player profile not found'; end if;
  new.username:=v_username;
  new.created_at:=clock_timestamp();
  new.content:=btrim(regexp_replace(coalesce(new.content,''),'[[:cntrl:]]','','g'));
  if char_length(new.content)<1 or char_length(new.content)>1000 then
    raise exception 'Сообщение должно содержать от 1 до 1000 символов.';
  end if;
  perform public.bc_consume_chat_rate_limit(v_uid);
  return new;
end;
$function$;
revoke all on function public.bc_guard_chat_insert() from public,anon,authenticated;
drop trigger if exists bc_chat_guard_before_insert on public.chat_messages;
create trigger bc_chat_guard_before_insert before insert on public.chat_messages
for each row execute function public.bc_guard_chat_insert();

create or replace function public.bc_guard_dm_insert()
returns trigger
language plpgsql security definer
set search_path = ''
as $function$
declare v_uid uuid:=(select auth.uid());
begin
  if v_uid is null or new.sender_id is distinct from v_uid then
    raise exception 'Invalid direct-message sender' using errcode='42501';
  end if;
  if new.recipient_id is null or new.recipient_id=v_uid then raise exception 'Invalid direct-message recipient'; end if;
  -- Lock both participants in a stable order so account sanctions cannot race
  -- the send and opposite-direction DMs cannot deadlock each other.
  perform p.id from public.profiles p where p.id in (v_uid,new.recipient_id) order by p.id for update;
  if not found or not exists(select 1 from public.profiles p where p.id=new.recipient_id) then raise exception 'Получатель не найден.'; end if;
  if exists(select 1 from public.bc_user_sanctions s where s.user_id=new.recipient_id and s.kind='account_lock' and s.revoked_at is null and (s.expires_at is null or s.expires_at>clock_timestamp())) then
    raise exception 'Получатель временно недоступен.' using errcode='42501';
  end if;
  if public.bc_user_is_restricted('account_lock') or public.bc_user_is_restricted('chat_mute') then
    raise exception 'Отправка сообщений ограничена для этого аккаунта.' using errcode='42501';
  end if;
  if new.sender_id=new.recipient_id then raise exception 'Нельзя написать самому себе.'; end if;
  if exists(select 1 from public.user_blocks b where
      (b.blocker_id=new.sender_id and b.blocked_id=new.recipient_id)
      or (b.blocker_id=new.recipient_id and b.blocked_id=new.sender_id)) then
    raise exception 'Переписка между этими аккаунтами заблокирована.' using errcode='42501';
  end if;
  new.created_at:=clock_timestamp();
  new.content:=btrim(regexp_replace(coalesce(new.content,''),'[[:cntrl:]]','','g'));
  if char_length(new.content)<1 or char_length(new.content)>1000 then
    raise exception 'Сообщение должно содержать от 1 до 1000 символов.';
  end if;
  perform public.bc_consume_chat_rate_limit(v_uid);
  return new;
end;
$function$;
revoke all on function public.bc_guard_dm_insert() from public,anon,authenticated;
drop trigger if exists bc_dm_guard_before_insert on public.direct_messages;
create trigger bc_dm_guard_before_insert before insert on public.direct_messages
for each row execute function public.bc_guard_dm_insert();

create or replace function public.bc_guard_report_insert()
returns trigger
language plpgsql security definer
set search_path = ''
as $function$
declare v_uid uuid:=(select auth.uid()); v_count integer;
begin
  if v_uid is null or new.reporter_id is distinct from v_uid then
    raise exception 'Invalid report author' using errcode='42501';
  end if;
  perform 1 from public.profiles p where p.id=v_uid for update;
  if not found then raise exception 'Player profile not found'; end if;
  if public.bc_user_is_restricted('account_lock') then
    raise exception 'Аккаунт ограничен.' using errcode='42501';
  end if;
  if new.reported_id=v_uid then raise exception 'Нельзя отправить жалобу на себя.'; end if;
  new.created_at:=clock_timestamp();
  new.status:='new';
  new.reason:=btrim(regexp_replace(coalesce(new.reason,''),'[[:cntrl:]]','','g'));
  if char_length(new.reason)<1 or char_length(new.reason)>500 then
    raise exception 'Причина жалобы должна содержать от 1 до 500 символов.';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(v_uid::text,1));
  select count(*) into v_count from public.user_reports r
    where r.reporter_id=v_uid and r.created_at>clock_timestamp()-interval '1 hour';
  if v_count>=5 then raise exception 'Слишком много жалоб. Попробуй позже.' using errcode='P0001'; end if;
  return new;
end;
$function$;
revoke all on function public.bc_guard_report_insert() from public,anon,authenticated;
drop trigger if exists bc_report_guard_before_insert on public.user_reports;
create trigger bc_report_guard_before_insert before insert on public.user_reports
for each row execute function public.bc_guard_report_insert();

create or replace function public.bc_guard_user_backup_write()
returns trigger
language plpgsql security definer
set search_path = ''
as $function$
declare
  v_key text;
begin
  if auth.uid() is null or new.user_id is distinct from auth.uid() then
    raise exception 'Invalid backup owner' using errcode='42501';
  end if;
  -- Match the merge RPC lock order so sanctions cannot race legacy backup writes.
  perform 1 from public.profiles p where p.id=auth.uid() for update;
  if not found then raise exception 'Профиль командира не найден.'; end if;
  if public.bc_user_is_restricted('account_lock') then
    raise exception 'Аккаунт ограничен.' using errcode='42501';
  end if;
  if new.payload is null or jsonb_typeof(new.payload)<>'object' then
    raise exception 'Backup payload is invalid or too large.';
  end if;
  -- Apply the same secret/server-state filter to legacy clients that still
  -- write their own user_backups row directly instead of using the merge RPC.
  for v_key in select k from jsonb_object_keys(new.payload) as keys(k) loop
    if v_key='bc_supabase_config'
       or v_key in ('bc_casino_v1','bc_casino_pending','bc_tank_pet_v1',
         'bc_pet_brain_v1','bc_pet_pending_v1','bc_steel_garage_v1','bc_steel_pending_run_v1',
         'bc_last_blood_2026','bc_arcade','bc_daily','bc_challenges_v1','bc_backup_base_v1')
       or v_key like 'bc_backup_pending_local_v1:%'
       or v_key ~* '^sb-' then
      new.payload:=new.payload-v_key;
    end if;
  end loop;
  if pg_column_size(new.payload)>1000000 then
    raise exception 'Backup payload is invalid or too large.';
  end if;
  new.updated_at:=clock_timestamp();
  return new;
end;
$function$;
revoke all on function public.bc_guard_user_backup_write() from public,anon,authenticated;
drop trigger if exists bc_backup_guard_before_write on public.user_backups;
create trigger bc_backup_guard_before_write before insert or update on public.user_backups
for each row execute function public.bc_guard_user_backup_write();

drop policy if exists "bc users create own backup" on public.user_backups;
drop policy if exists "bc users read own backup" on public.user_backups;
drop policy if exists "bc users update own backup" on public.user_backups;
drop policy if exists "bc backup access blocked for locked accounts" on public.user_backups;
create policy "bc users create own backup" on public.user_backups
  for insert to authenticated with check (auth.uid()=user_id);
create policy "bc users read own backup" on public.user_backups
  for select to authenticated using (auth.uid()=user_id);
create policy "bc users update own backup" on public.user_backups
  for update to authenticated using (auth.uid()=user_id) with check (auth.uid()=user_id);
create policy "bc backup access blocked for locked accounts" on public.user_backups
  as restrictive for all to authenticated
  using (not public.bc_user_is_restricted('account_lock'))
  with check (not public.bc_user_is_restricted('account_lock'));

-- Remove permissive policy overlaps: PostgreSQL ORs permissive policies, so a single
-- broad legacy policy would otherwise bypass the sanction policy.
drop policy if exists "authenticated can read chat" on public.chat_messages;
drop policy if exists "authenticated read general chat" on public.chat_messages;
drop policy if exists "bc chat read allowed" on public.chat_messages;
create policy "bc chat read allowed" on public.chat_messages
  for select to authenticated
  using (room_id in ('general','squad','trade','recruit') and not public.bc_user_is_restricted('account_lock'));
drop policy if exists "bc chat reads blocked for locked accounts" on public.chat_messages;
create policy "bc chat reads blocked for locked accounts" on public.chat_messages
  as restrictive for select to authenticated
  using (not public.bc_user_is_restricted('account_lock'));

drop policy if exists "authenticated send general chat" on public.chat_messages;
drop policy if exists "players can send chat as themselves" on public.chat_messages;
drop policy if exists "bc sanctions restrict chat inserts" on public.chat_messages;
drop policy if exists "bc chat send allowed" on public.chat_messages;
create policy "bc chat send allowed" on public.chat_messages
  for insert to authenticated
  with check (
    auth.uid()=user_id
    and room_id in ('general','squad','trade','recruit')
    and char_length(content) between 1 and 1000
    and username=(select p.username from public.profiles p where p.id=auth.uid())
    and not public.bc_user_is_restricted('account_lock')
    and not public.bc_user_is_restricted('chat_mute')
  );
drop policy if exists "bc chat sanctions are restrictive" on public.chat_messages;
create policy "bc chat sanctions are restrictive" on public.chat_messages
  as restrictive for insert to authenticated
  with check (not public.bc_user_is_restricted('account_lock') and not public.bc_user_is_restricted('chat_mute'));

drop policy if exists "participants can read direct messages" on public.direct_messages;
drop policy if exists "participants read direct messages" on public.direct_messages;
drop policy if exists "bc participants read direct messages" on public.direct_messages;
create policy "bc participants read direct messages" on public.direct_messages
  for select to authenticated
  using (
    not public.bc_user_is_restricted('account_lock')
    and (auth.uid()=sender_id or auth.uid()=recipient_id)
    and not exists(select 1 from public.user_blocks b where
      (b.blocker_id=auth.uid() and b.blocked_id=case when auth.uid()=sender_id then recipient_id else sender_id end)
      or (b.blocker_id=case when auth.uid()=sender_id then recipient_id else sender_id end and b.blocked_id=auth.uid()))
  );
drop policy if exists "bc direct message reads blocked for locked accounts" on public.direct_messages;
create policy "bc direct message reads blocked for locked accounts" on public.direct_messages
  as restrictive for select to authenticated
  using (not public.bc_user_is_restricted('account_lock'));

drop policy if exists "send direct messages" on public.direct_messages;
drop policy if exists "senders can create direct messages" on public.direct_messages;
drop policy if exists "bc sanctions restrict direct message inserts" on public.direct_messages;
drop policy if exists "bc send direct messages" on public.direct_messages;
create policy "bc send direct messages" on public.direct_messages
  for insert to authenticated
  with check (
    auth.uid()=sender_id and sender_id<>recipient_id
    and char_length(content) between 1 and 1000
    and not public.bc_user_is_restricted('account_lock')
    and not public.bc_user_is_restricted('chat_mute')
    and not exists(select 1 from public.user_blocks b where
      (b.blocker_id=sender_id and b.blocked_id=recipient_id)
      or (b.blocker_id=recipient_id and b.blocked_id=sender_id))
  );
drop policy if exists "bc direct message sanctions are restrictive" on public.direct_messages;
create policy "bc direct message sanctions are restrictive" on public.direct_messages
  as restrictive for insert to authenticated
  with check (not public.bc_user_is_restricted('account_lock') and not public.bc_user_is_restricted('chat_mute'));

drop policy if exists "players can update own profile" on public.profiles;
drop policy if exists "users update own profile" on public.profiles;
drop policy if exists "bc users update own username" on public.profiles;
create policy "bc users update own username" on public.profiles
  for update to authenticated using (auth.uid()=id and not public.bc_user_is_restricted('account_lock'))
  with check (auth.uid()=id and not public.bc_user_is_restricted('account_lock'));
drop policy if exists "profiles readable by authenticated" on public.profiles;
drop policy if exists "profiles visible to authenticated players" on public.profiles;
drop policy if exists "bc profiles visible to active accounts" on public.profiles;
create policy "bc profiles visible to active accounts" on public.profiles
  for select to authenticated using (not public.bc_user_is_restricted('account_lock'));
drop policy if exists "bc profile reads blocked for locked accounts" on public.profiles;
create policy "bc profile reads blocked for locked accounts" on public.profiles
  as restrictive for select to authenticated using (not public.bc_user_is_restricted('account_lock'));

drop policy if exists "users read own reports" on public.user_reports;
drop policy if exists "bc users read own reports" on public.user_reports;
create policy "bc users read own reports" on public.user_reports
  for select to authenticated using (auth.uid()=reporter_id and not public.bc_user_is_restricted('account_lock'));
drop policy if exists "bc report reads blocked for locked accounts" on public.user_reports;
create policy "bc report reads blocked for locked accounts" on public.user_reports
  as restrictive for select to authenticated using (not public.bc_user_is_restricted('account_lock'));
drop policy if exists "users submit reports" on public.user_reports;
drop policy if exists "players can submit reports" on public.user_reports;
drop policy if exists "bc users submit reports" on public.user_reports;
create policy "bc users submit reports" on public.user_reports
  for insert to authenticated
  with check (auth.uid()=reporter_id and reporter_id<>reported_id and not public.bc_user_is_restricted('account_lock'));
drop policy if exists "bc report inserts blocked for locked accounts" on public.user_reports;
create policy "bc report inserts blocked for locked accounts" on public.user_reports
  as restrictive for insert to authenticated
  with check (not public.bc_user_is_restricted('account_lock'));

drop policy if exists "players can see block relationships involving them" on public.user_blocks;
drop policy if exists "players manage own blocks" on public.user_blocks;
drop policy if exists "users read own blocks" on public.user_blocks;
drop policy if exists "users create own blocks" on public.user_blocks;
drop policy if exists "bc users read relevant blocks" on public.user_blocks;
create policy "bc users read relevant blocks" on public.user_blocks
  for select to authenticated using (auth.uid()=blocker_id or auth.uid()=blocked_id);
drop policy if exists "bc users manage own blocks" on public.user_blocks;
create policy "bc users manage own blocks" on public.user_blocks
  for all to authenticated using (auth.uid()=blocker_id)
  with check (auth.uid()=blocker_id and blocker_id<>blocked_id);
drop policy if exists "bc blocks unavailable to locked accounts" on public.user_blocks;
create policy "bc blocks unavailable to locked accounts" on public.user_blocks
  as restrictive for all to authenticated
  using (not public.bc_user_is_restricted('account_lock'))
  with check (not public.bc_user_is_restricted('account_lock'));


-- Admin RPCs retained on the same table/return contracts used by the current client.
create or replace function public.bc_admin_list_players()
returns table(user_id uuid,username text,xp bigint,created_at timestamptz,role text)
language plpgsql security definer set search_path=''
as $function$
begin
  if public.bc_user_is_restricted('account_lock') or coalesce(public.bc_current_admin_role(),'') not in ('owner','admin','moderator') then raise exception 'Недостаточно прав.' using errcode='42501'; end if;
  return query select p.id,p.username,p.xp::bigint,p.created_at,coalesce(r.role,'player')
    from public.profiles p left join public.bc_admin_roles r on r.user_id=p.id
    order by p.created_at desc limit 300;
end;
$function$;

create or replace function public.bc_admin_list_reports()
returns table(id bigint,reporter_username text,reported_username text,reason text,created_at timestamptz,status text)
language plpgsql stable security definer set search_path=''
as $function$
begin
  if public.bc_user_is_restricted('account_lock') or coalesce(public.bc_current_admin_role(),'') not in ('owner','admin','moderator') then raise exception 'Недостаточно прав.' using errcode='42501'; end if;
  return query select r.id,coalesce(a.username,'Удалённый игрок'),coalesce(b.username,'Удалённый игрок'),r.reason,r.created_at,r.status
    from public.user_reports r left join public.profiles a on a.id=r.reporter_id
    left join public.profiles b on b.id=r.reported_id
    order by case r.status when 'new' then 0 when 'reviewed' then 1 else 2 end,r.created_at desc limit 300;
end;
$function$;

create or replace function public.bc_admin_list_chat()
returns table(id bigint,room_id text,username text,content text,created_at timestamptz)
language plpgsql volatile security definer set search_path=''
as $function$
begin
  perform public.bc_admin_require_owner();
  return query select m.id,m.room_id,m.username,m.content,m.created_at
    from public.chat_messages m order by m.created_at desc limit 100;
end;
$function$;

create or replace function public.bc_admin_list_direct_messages()
returns table(id bigint,sender_username text,recipient_username text,content text,created_at timestamptz)
language plpgsql volatile security definer set search_path=''
as $function$
begin
  perform public.bc_admin_require_owner();
  return query select d.id,coalesce(s.username,'Удалённый игрок'),coalesce(r.username,'Удалённый игрок'),d.content,d.created_at
    from public.direct_messages d left join public.profiles s on s.id=d.sender_id
    left join public.profiles r on r.id=d.recipient_id
    order by d.created_at desc limit 100;
end;
$function$;

create or replace function public.bc_admin_list_sanctions()
returns table(id uuid,user_id uuid,username text,kind text,reason text,expires_at timestamptz,created_at timestamptz,revoked_at timestamptz)
language plpgsql volatile security definer set search_path=''
as $function$
begin
  perform public.bc_admin_require_owner();
  return query select s.id,s.user_id,coalesce(p.username,'Удалённый игрок'),s.kind,s.reason,s.expires_at,s.created_at,s.revoked_at
    from public.bc_user_sanctions s left join public.profiles p on p.id=s.user_id
    order by s.created_at desc limit 100;
end;
$function$;

create or replace function public.bc_admin_list_audit()
returns table(id bigint,actor_username text,action text,target_id uuid,details jsonb,created_at timestamptz)
language plpgsql volatile security definer set search_path=''
as $function$
begin
  perform public.bc_admin_require_owner();
  return query select a.id,coalesce(p.username,'Администратор'),a.action,a.target_id,a.details,a.created_at
    from public.bc_admin_audit a left join public.profiles p on p.id=a.actor_id
    order by a.created_at desc limit 100;
end;
$function$;

create or replace function public.bc_admin_adjust_xp(p_user_id uuid,p_amount bigint,p_mode text)
returns bigint
language plpgsql security definer set search_path=''
as $function$
declare result_xp bigint; previous_xp bigint;
begin
  perform public.bc_admin_require_owner();
  if p_user_id is null or p_amount is null or p_amount<0 or p_amount>2147483647 then raise exception 'Количество XP должно быть от 0 до 2147483647.'; end if;
  if p_mode is null or p_mode not in ('add','subtract','set') then raise exception 'Неизвестный режим.'; end if;
  select xp::bigint into previous_xp from public.profiles where id=p_user_id for update;
  if not found then raise exception 'Игрок не найден.'; end if;
  if p_mode='add' and previous_xp>2147483647-p_amount then raise exception 'Превышен максимальный запас XP.'; end if;
  update public.profiles set xp=case when p_mode='add' then xp+p_amount when p_mode='subtract' then greatest(0,xp-p_amount) else p_amount end
    where id=p_user_id returning xp::bigint into result_xp;
  insert into public.bc_admin_audit(actor_id,action,target_id,details)
    values(auth.uid(),'xp_adjusted',p_user_id,jsonb_build_object('mode',p_mode,'amount',p_amount,'before',previous_xp,'after',result_xp));
  return result_xp;
end;
$function$;

create or replace function public.bc_admin_set_role(p_user_id uuid,p_role text)
returns boolean
language plpgsql security definer set search_path=''
as $function$
declare old_role text;
begin
  if public.bc_user_is_restricted('account_lock') or coalesce(public.bc_current_admin_role(),'')<>'owner' then raise exception 'Недостаточно прав: только владелец может менять роли.' using errcode='42501'; end if;
  if p_user_id is null or p_user_id=auth.uid() then raise exception 'Нельзя менять собственную роль.'; end if;
  if p_role is null or p_role not in ('player','admin','moderator') then raise exception 'Допустимы роли player, admin или moderator.'; end if;
  -- Serialize role changes with sanctions and other admin actions on this player.
  perform 1 from public.profiles p where p.id=p_user_id for update;
  if not found then raise exception 'Игрок не найден.'; end if;
  select r.role into old_role from public.bc_admin_roles r where r.user_id=p_user_id;
  if old_role='owner' then raise exception 'Роль владельца нельзя изменить из приложения.'; end if;
  if p_role='player' then delete from public.bc_admin_roles where user_id=p_user_id;
  else insert into public.bc_admin_roles(user_id,role) values(p_user_id,p_role)
    on conflict(user_id) do update set role=excluded.role; end if;
  insert into public.bc_admin_audit(actor_id,action,target_id,details)
    values(auth.uid(),'role_changed',p_user_id,jsonb_build_object('from',coalesce(old_role,'player'),'to',p_role));
  return true;
end;
$function$;

create or replace function public.bc_admin_delete_chat_message(p_message_id bigint)
returns boolean
language plpgsql security definer set search_path=''
as $function$
begin
  perform public.bc_admin_require_owner();
  delete from public.chat_messages where id=p_message_id;
  if found then
    insert into public.bc_admin_audit(actor_id,action,details)
      values(auth.uid(),'chat_message_deleted',jsonb_build_object('message_id',p_message_id));
    return true;
  end if;
  return false;
end;
$function$;

create or replace function public.bc_admin_delete_direct_message(p_message_id bigint)
returns boolean
language plpgsql security definer set search_path=''
as $function$
begin
  perform public.bc_admin_require_owner();
  delete from public.direct_messages where id=p_message_id;
  if found then
    insert into public.bc_admin_audit(actor_id,action,details)
      values(auth.uid(),'direct_message_deleted',jsonb_build_object('message_id',p_message_id));
    return true;
  end if;
  return false;
end;
$function$;

create or replace function public.bc_admin_resolve_report(p_report_id bigint)
returns boolean
language plpgsql security definer set search_path=''
as $function$
declare changed boolean;
begin
  if public.bc_user_is_restricted('account_lock')
     or coalesce(public.bc_current_admin_role(),'') not in ('owner','admin','moderator') then
    raise exception 'Недостаточно прав.' using errcode='42501';
  end if;
  update public.user_reports set status='closed' where id=p_report_id and status<>'closed';
  changed:=found;
  if changed then
    insert into public.bc_admin_audit(actor_id,action,details)
      values(auth.uid(),'report_closed',jsonb_build_object('report_id',p_report_id));
  end if;
  return changed;
end;
$function$;

create or replace function public.bc_admin_set_sanction(p_user_id uuid,p_kind text,p_reason text,p_hours integer default 24)
returns uuid
language plpgsql security definer set search_path=''
as $function$
declare new_id uuid; expiry timestamptz; v_role text;
begin
  perform public.bc_admin_require_owner();
  if p_user_id is null or p_user_id=auth.uid() then raise exception 'Выбери другого игрока.'; end if;
  perform 1 from public.profiles p where p.id=p_user_id for update;
  if not found then raise exception 'Игрок не найден.'; end if;
  if p_kind is null or p_kind not in ('chat_mute','account_lock') then raise exception 'Неизвестный тип ограничения.'; end if;
  if p_reason is null or char_length(btrim(p_reason)) not between 1 and 300 then raise exception 'Укажи причину (1–300 символов).'; end if;
  if p_hours is null or p_hours<0 or p_hours>8760 then raise exception 'Срок должен быть от 0 до 8760 часов.'; end if;
  v_role:=public.bc_current_admin_role();
  if exists(select 1 from public.bc_admin_roles r where r.user_id=p_user_id and r.role in ('owner','admin')) and v_role<>'owner' then
    raise exception 'Только владелец может ограничить администратора.' using errcode='42501';
  end if;
  expiry:=case when p_hours=0 then null else clock_timestamp()+make_interval(hours=>p_hours) end;
  insert into public.bc_user_sanctions(user_id,kind,reason,expires_at,created_by,created_at)
    values(p_user_id,p_kind,btrim(p_reason),expiry,auth.uid(),clock_timestamp()) returning id into new_id;
  insert into public.bc_notifications(user_id,title,body,kind,created_by)
    values(p_user_id,case p_kind when 'account_lock' then 'ДОСТУП ОГРАНИЧЕН' else 'ОГРАНИЧЕНИЕ ЧАТА' end,
      btrim(p_reason)||case when expiry is null then ' · срок не ограничен' else ' · до '||to_char(expiry at time zone 'UTC','DD.MM.YYYY HH24:MI')||' UTC' end,
      'warning',auth.uid());
  insert into public.bc_admin_audit(actor_id,action,target_id,details)
    values(auth.uid(),'sanction_created',p_user_id,jsonb_build_object('sanction_id',new_id,'kind',p_kind,'reason',btrim(p_reason),'hours',p_hours));
  return new_id;
end;
$function$;

create or replace function public.bc_admin_revoke_sanction(p_sanction_id uuid)
returns boolean
language plpgsql security definer set search_path=''
as $function$
declare
  target uuid;
  sanction_creator uuid;
  target_role text;
  creator_role text;
  v_role text;
begin
  perform public.bc_admin_require_owner();
  v_role:=public.bc_current_admin_role();
  select s.user_id,s.created_by into target,sanction_creator
  from public.bc_user_sanctions s
  where s.id=p_sanction_id and s.revoked_at is null
  for update;
  if target is null then return false; end if;
  perform 1 from public.profiles p where p.id=target for update;
  select r.role into target_role from public.bc_admin_roles r where r.user_id=target;
  select r.role into creator_role from public.bc_admin_roles r where r.user_id=sanction_creator;
  if v_role<>'owner' and (target_role in ('owner','admin') or creator_role='owner') then
    raise exception 'Только владелец может снимать это ограничение.' using errcode='42501';
  end if;
  update public.bc_user_sanctions set revoked_at=clock_timestamp()
    where id=p_sanction_id and revoked_at is null;
  insert into public.bc_admin_audit(actor_id,action,target_id,details)
    values(auth.uid(),'sanction_revoked',target,jsonb_build_object('sanction_id',p_sanction_id));
  insert into public.bc_notifications(user_id,title,body,kind,created_by)
    values(target,'ОГРАНИЧЕНИЕ СНЯТО','Администрация BLOODCHAOS сняла ограничение с аккаунта.','info',auth.uid());
  return true;
end;
$function$;

create or replace function public.bc_admin_send_notification(p_user_id uuid,p_title text,p_body text,p_kind text default 'admin')
returns integer
language plpgsql security definer set search_path=''
as $function$
declare n integer;
begin
  perform public.bc_admin_require_owner();
  if p_title is null or char_length(btrim(p_title)) not between 1 and 90 then raise exception 'Заголовок должен содержать от 1 до 90 символов.'; end if;
  if coalesce(char_length(p_body),0)>700 then raise exception 'Текст слишком длинный.'; end if;
  if coalesce(p_kind,'') not in ('info','update','reward','admin','warning') then raise exception 'Неизвестный тип уведомления.'; end if;
  if p_user_id is not null and not exists(select 1 from public.profiles p where p.id=p_user_id) then raise exception 'Игрок не найден.'; end if;
  if p_user_id is null then
    insert into public.bc_notifications(user_id,title,body,kind,created_by)
      select p.id,btrim(p_title),coalesce(p_body,''),p_kind,auth.uid() from public.profiles p;
    get diagnostics n=row_count;
  else
    insert into public.bc_notifications(user_id,title,body,kind,created_by)
      values(p_user_id,btrim(p_title),coalesce(p_body,''),p_kind,auth.uid());
    n:=1;
  end if;
  insert into public.bc_admin_audit(actor_id,action,target_id,details)
    values(auth.uid(),'notification_sent',p_user_id,jsonb_build_object('title',btrim(p_title),'kind',p_kind,'recipients',n));
  return n;
end;
$function$;

create or replace function public.bc_admin_clear_chat()
returns bigint
language plpgsql security definer set search_path=''
as $function$
declare n bigint;
begin
  perform public.bc_admin_require_owner();
  delete from public.chat_messages;
  get diagnostics n=row_count;
  insert into public.bc_admin_audit(actor_id,action,details) values(auth.uid(),'chat_cleared',jsonb_build_object('deleted_count',n));
  return n;
end;
$function$;

create or replace function public.bc_admin_clear_direct_messages()
returns bigint
language plpgsql security definer set search_path=''
as $function$
declare n bigint;
begin
  perform public.bc_admin_require_owner();
  delete from public.direct_messages;
  get diagnostics n=row_count;
  insert into public.bc_admin_audit(actor_id,action,details) values(auth.uid(),'direct_messages_cleared',jsonb_build_object('deleted_count',n));
  return n;
end;
$function$;

-- Remove broad default table/sequence grants (including TRUNCATE, TRIGGER and REFERENCES)
-- and restore only the operations the client actually needs.
revoke all privileges on all tables in schema public from anon,authenticated;
revoke update(username) on public.profiles from anon,authenticated;
revoke update(id,user_id,title,body,kind,read_at,created_at,created_by) on public.bc_notifications from anon,authenticated;
revoke all privileges on all sequences in schema public from anon,authenticated;
alter default privileges in schema public revoke all on tables from anon,authenticated;
alter default privileges in schema public revoke all on sequences from anon,authenticated;
alter default privileges in schema public revoke execute on functions from public,anon,authenticated;

revoke all on public.profiles from public,anon,authenticated;
grant select on public.profiles to authenticated;
revoke update(username) on public.profiles from anon,authenticated;
grant update(username) on public.profiles to authenticated;
grant select,insert on public.chat_messages to authenticated;
grant select,insert on public.direct_messages to authenticated;
grant select,insert,delete on public.user_blocks to authenticated;
grant select,insert on public.user_reports to authenticated;
-- Backups are read by the client; writes must use the conflict-safe merge RPC.
grant select on public.user_backups to authenticated;
revoke insert,update,delete on public.user_backups from authenticated;
grant select,update(read_at) on public.bc_notifications to authenticated;
grant usage,select on sequence public.chat_messages_id_seq,public.direct_messages_id_seq,public.user_reports_id_seq to authenticated;

do $function$ begin
  if to_regclass('public.duel_rooms') is not null then
    execute 'grant select on public.duel_rooms to authenticated';
    execute 'drop policy if exists "duel room participants can read" on public.duel_rooms';
    execute 'drop policy if exists "bc duel room participants can read" on public.duel_rooms';
    execute 'drop policy if exists "bc duel room reads blocked for locked accounts" on public.duel_rooms';
    execute 'create policy "bc duel room participants can read" on public.duel_rooms for select to authenticated using ((auth.uid()=host_id or auth.uid()=guest_id) and not public.bc_user_is_restricted(''account_lock''))';
    execute 'create policy "bc duel room reads blocked for locked accounts" on public.duel_rooms as restrictive for select to authenticated using (not public.bc_user_is_restricted(''account_lock''))';
  end if;
  if to_regclass('public.duel_authority') is not null then
    execute 'grant select on public.duel_authority to authenticated';
    execute 'drop policy if exists "bc duel authority reads blocked for locked accounts" on public.duel_authority';
    execute 'create policy "bc duel authority reads blocked for locked accounts" on public.duel_authority as restrictive for select to authenticated using (not public.bc_user_is_restricted(''account_lock''))';
  end if;
end $function$;

revoke all on function public.bc_create_profile() from public,anon,authenticated;
revoke all on function public.bc_admin_list_players() from public,anon;
revoke all on function public.bc_admin_list_reports() from public,anon;
revoke all on function public.bc_admin_list_chat() from public,anon;
revoke all on function public.bc_admin_list_direct_messages() from public,anon;
revoke all on function public.bc_admin_list_sanctions() from public,anon;
revoke all on function public.bc_admin_list_audit() from public,anon;
revoke all on function public.bc_admin_adjust_xp(uuid,bigint,text) from public,anon;
revoke all on function public.bc_admin_set_role(uuid,text) from public,anon;
revoke all on function public.bc_admin_delete_chat_message(bigint) from public,anon;
revoke all on function public.bc_admin_delete_direct_message(bigint) from public,anon;
revoke all on function public.bc_admin_resolve_report(bigint) from public,anon;
revoke all on function public.bc_admin_set_sanction(uuid,text,text,integer) from public,anon;
revoke all on function public.bc_admin_revoke_sanction(uuid) from public,anon;
revoke all on function public.bc_admin_send_notification(uuid,text,text,text) from public,anon;
revoke all on function public.bc_admin_clear_chat() from public,anon;
revoke all on function public.bc_admin_clear_direct_messages() from public,anon;

grant execute on function public.bc_admin_list_players() to authenticated;
grant execute on function public.bc_admin_list_reports() to authenticated;
grant execute on function public.bc_admin_list_chat() to authenticated;
grant execute on function public.bc_admin_list_direct_messages() to authenticated;
grant execute on function public.bc_admin_list_sanctions() to authenticated;
grant execute on function public.bc_admin_list_audit() to authenticated;
grant execute on function public.bc_admin_adjust_xp(uuid,bigint,text) to authenticated;
grant execute on function public.bc_admin_set_role(uuid,text) to authenticated;
grant execute on function public.bc_admin_delete_chat_message(bigint) to authenticated;
grant execute on function public.bc_admin_delete_direct_message(bigint) to authenticated;
grant execute on function public.bc_admin_resolve_report(bigint) to authenticated;
grant execute on function public.bc_admin_set_sanction(uuid,text,text,integer) to authenticated;
grant execute on function public.bc_admin_revoke_sanction(uuid) to authenticated;
grant execute on function public.bc_admin_send_notification(uuid,text,text,text) to authenticated;
grant execute on function public.bc_admin_clear_chat() to authenticated;
grant execute on function public.bc_admin_clear_direct_messages() to authenticated;

-- First-owner bootstrap for a brand-new project (trusted SQL Editor only):
-- INSERT INTO public.bc_admin_roles(user_id,role)
-- SELECT id,'owner' FROM auth.users WHERE lower(email)=lower('YOUR_OWNER_EMAIL')
-- ON CONFLICT(user_id) DO UPDATE SET role='owner';
-- Never expose an owner-bootstrap RPC to the public client.

do $function$ begin
  alter publication supabase_realtime add table public.bc_notifications;
exception when duplicate_object then null;
when undefined_object then null;
end $function$;


-- Server-owned Steel Arena garage, run ledger and bounded rewards.
-- Private per-user action throttling for the Steel Arena service.
create table if not exists public.bc_steel_rate_limits (
  user_id uuid not null references auth.users(id) on delete cascade,
  action text not null,
  window_started_at timestamptz not null default now(),
  request_count integer not null default 0 check (request_count>=0),
  primary key(user_id,action)
);
alter table public.bc_steel_rate_limits enable row level security;
revoke all on public.bc_steel_rate_limits from public,anon,authenticated;

create or replace function public.bc_steel_rate_limit(p_action text,p_max integer,p_window_seconds integer)
returns void
language plpgsql
security definer
set search_path = ''
as $rate$
declare v_user uuid:=auth.uid(); v_allowed uuid;
begin
  if v_user is null then raise exception 'Нужно войти в аккаунт.'; end if;
  if p_action is null or p_max is null or p_window_seconds is null or p_max<1 or p_window_seconds<1 then raise exception 'Некорректный лимит действий.'; end if;
  insert into public.bc_steel_rate_limits(user_id,action,window_started_at,request_count)
  values(v_user,p_action,clock_timestamp(),1)
  on conflict(user_id,action) do update set
    window_started_at=case
      when public.bc_steel_rate_limits.window_started_at<=clock_timestamp()-make_interval(secs=>p_window_seconds)
      then clock_timestamp() else public.bc_steel_rate_limits.window_started_at end,
    request_count=case
      when public.bc_steel_rate_limits.window_started_at<=clock_timestamp()-make_interval(secs=>p_window_seconds)
      then 1 else public.bc_steel_rate_limits.request_count+1 end
  where public.bc_steel_rate_limits.window_started_at<=clock_timestamp()-make_interval(secs=>p_window_seconds)
     or public.bc_steel_rate_limits.request_count<p_max
  returning user_id into v_allowed;
  if v_allowed is null then raise exception 'Слишком часто. Подожди перед следующим действием.' using errcode='P0001'; end if;
end
$rate$;
revoke all on function public.bc_steel_rate_limit(text,integer,integer) from public,anon,authenticated;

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
create index if not exists bc_steel_requests_user_created_idx on public.bc_steel_requests(user_id,created_at);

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
  v_min_reward_seconds integer;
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
  perform 1 from public.profiles p where p.id=v_user for update;
  if not found then raise exception 'Профиль командира не найден.'; end if;
  if public.bc_user_is_restricted('account_lock') then raise exception 'Аккаунт ограничен.' using errcode='42501'; end if;
  delete from public.bc_steel_requests where user_id=v_user and created_at<clock_timestamp()-interval '7 days';

  insert into public.bc_steel_accounts(user_id) values(v_user)
  on conflict(user_id) do nothing;
  select * into v_account from public.bc_steel_accounts where user_id=v_user for update;

  if p_action='load' then
    perform public.bc_steel_rate_limit('steel_load',30,10);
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
    perform public.bc_steel_rate_limit('steel_start',10,3600);
    update public.bc_steel_runs set status='abandoned',finished_at=now()
    where user_id=v_user and status='active';
    insert into public.bc_steel_runs(user_id,mode,map,tank_class,started_at)
    values(v_user,v_mode,v_map,v_account.selected_class,clock_timestamp())
    returning * into v_run;
    v_run_id:=v_run.id;
    v_state:=jsonb_build_object(
      'credits',v_account.credits,
      'unlocked',v_account.unlocked_classes,
      'selected',v_account.selected_class,
      'paint',v_account.selected_paint,
      'unlockedPaints',v_account.unlocked_paints,
      'bestKills',v_account.best_kills
    );
    v_response:=jsonb_build_object('run_id',v_run_id,'started_at',v_run.started_at,'state',v_state);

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
    -- A run that overlaps any account lock is permanently ineligible for rewards,
    -- even if the sanction is later revoked or expires before the finish retry.
    if exists (
      select 1 from public.bc_user_sanctions s
      where s.user_id=v_user and s.kind='account_lock'
        and s.created_at>=v_run.started_at
    ) then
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
    -- Objective completion is currently evaluated only by the game client.
    -- Do not persist a client-claimed win as authoritative server statistics.
    -- Rewards remain time-based; wins stay false until objective progress is
    -- independently reported and validated by the server.
    v_valid_won:=false;

    v_min_reward_seconds:=case v_run.mode when 'capture' then 45 when 'defense' then 90 else 60 end;
    if v_elapsed<v_min_reward_seconds then
      v_valid_kills:=0;v_valid_wave:=1;v_valid_bosses:=0;v_valid_won:=false;
      v_xp_raw:=0;
      v_credits_raw:=0;
    else
      -- Rewards depend only on server-measured elapsed time, never on client-reported kills.
      v_xp_raw:=least(1000::bigint,greatest(50::bigint,(v_elapsed/60)::bigint*100));
      v_credits_raw:=least(500::bigint,greatest(25::bigint,(v_elapsed/60)::bigint*50));
    end if;

    v_daily_xp:=case when v_account.daily_date=current_date then v_account.daily_xp else 0 end;
    v_daily_credits:=case when v_account.daily_date=current_date then v_account.daily_credits else 0 end;
    select xp::bigint into v_profile_xp from public.profiles where id=v_user for update;
    if not found then raise exception 'Профиль командира не найден.'; end if;
    v_xp_award:=least(v_xp_raw,greatest(0,5000-v_daily_xp),greatest(0,2147483647-v_profile_xp));
    v_credits_award:=least(v_credits_raw,greatest(0,1500-v_daily_credits));

    update public.profiles set xp=(v_profile_xp+v_xp_award) where id=v_user;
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
    perform public.bc_steel_rate_limit('steel_abandon',20,3600);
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
        perform public.bc_steel_rate_limit('steel_garage',20,3600);
        update public.bc_steel_accounts
        set credits=credits-v_cost,
            unlocked_classes=jsonb_set(unlocked_classes,array[v_class],'true'::jsonb,true),
            selected_class=v_class,updated_at=now()
        where user_id=v_user returning * into v_account;
      else
        perform public.bc_steel_rate_limit('steel_garage_select',20,3600);
        update public.bc_steel_accounts set selected_class=v_class,updated_at=now()
        where user_id=v_user returning * into v_account;
      end if;
    else
      if not coalesce((v_account.unlocked_classes->>v_class)::boolean,false) then raise exception 'Этот танк ещё закрыт.'; end if;
      perform public.bc_steel_rate_limit('steel_garage_select',20,3600);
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
        perform public.bc_steel_rate_limit('steel_garage',20,3600);
        update public.bc_steel_accounts
        set credits=credits-v_cost,
            unlocked_paints=jsonb_set(unlocked_paints,array[v_paint],'true'::jsonb,true),
            selected_paint=v_paint,updated_at=now()
        where user_id=v_user returning * into v_account;
      else
        perform public.bc_steel_rate_limit('steel_garage_select',20,3600);
        update public.bc_steel_accounts set selected_paint=v_paint,updated_at=now()
        where user_id=v_user returning * into v_account;
      end if;
    else
      if not coalesce((v_account.unlocked_paints->>v_paint)::boolean,false) then raise exception 'Этот камуфляж ещё закрыт.'; end if;
      perform public.bc_steel_rate_limit('steel_garage_select',20,3600);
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
revoke all on function public.bc_steel_action(text,jsonb,uuid) from public,anon,authenticated;
grant execute on function public.bc_steel_action(text,jsonb,uuid) to authenticated;

-- Server-authoritative LAST BLOOD 2026 season pass.
-- Daily login and casino task progress are calculated inside PostgreSQL.
-- Local arcade events and browser storage are never accepted as XP sources.

create table if not exists public.bc_season_accounts (
  user_id uuid primary key references auth.users(id) on delete cascade,
  xp integer not null default 0 check (xp >= 0 and xp <= 2000000),
  last_visit_date date,
  visits integer not null default 0 check (visits >= 0),
  task_day date not null default current_date,
  daily_tasks jsonb not null default '{}'::jsonb check (jsonb_typeof(daily_tasks)='object'),
  unlocked text[] not null default '{}'::text[],
  last_action_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.bc_season_accounts enable row level security;
revoke all on public.bc_season_accounts from public,anon,authenticated;

create or replace function public.bc_season_unlock_rewards(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $season$
declare
  v_xp integer;
  v_unlocked text[];
  v_reward record;
begin
  select a.xp,a.unlocked into v_xp,v_unlocked
  from public.bc_season_accounts a
  where a.user_id=p_user_id
  for update;
  if not found then return; end if;

  for v_reward in
    select * from (values
      ('frost_recruit',75,0),
      ('tokens_100',150,100),
      ('winter_recruit',225,0),
      ('tokens_150',300,150),
      ('winter_elite_frame',375,0),
      ('blood_santa',450,0),
      ('tokens_200',525,200),
      ('crimson_snow',600,0),
      ('night_raider',675,0),
      ('last_blood_badge',750,0),
      ('tokens_250',825,250),
      ('red_command_frame',900,0),
      ('frostbite',975,0),
      ('tokens_300',1050,300),
      ('winter_veteran',1125,0),
      ('blood_emperor',1200,0),
      ('tokens_400',1275,400),
      ('black_label_bg',1350,0),
      ('gold_reaper',1425,0),
      ('last_blood_2026',1500,0),
      ('frost_warden',1575,0),
      ('tokens_500',1650,500),
      ('crimson_commander',1725,0),
      ('obsidian_frame',1800,0),
      ('aurora_bg',1875,0),
      ('tokens_600',1950,600),
      ('blood_monarch',2025,0),
      ('eternal_winter',2100,0),
      ('mythic_red_frame',2175,0),
      ('eternal_blood_set',2250,0)
    ) as rewards(reward_id,required_xp,token_bonus)
    order by required_xp
  loop
    if v_xp>=v_reward.required_xp and not (v_unlocked @> array[v_reward.reward_id]) then
      v_unlocked:=array_append(v_unlocked,v_reward.reward_id);
      if v_reward.token_bonus>0 then
        insert into public.bc_casino_accounts(user_id) values(p_user_id)
        on conflict(user_id) do nothing;
        update public.bc_casino_accounts
        set balance=least(9000000000000000::bigint,balance+v_reward.token_bonus),
            updated_at=clock_timestamp()
        where user_id=p_user_id;
      end if;
    end if;
  end loop;

  update public.bc_season_accounts
  set unlocked=v_unlocked,updated_at=clock_timestamp()
  where user_id=p_user_id;
end;
$season$;
revoke all on function public.bc_season_unlock_rewards(uuid) from public,anon,authenticated;

create or replace function public.bc_season_add_activity(p_user_id uuid,p_source text)
returns void
language plpgsql
security definer
set search_path = ''
as $season$
declare
  v_cap integer;
  v_xp integer;
  v_count integer;
  v_tasks jsonb;
begin
  if p_user_id is null then return; end if;
  case p_source
    when 'login' then v_cap:=1;v_xp:=35;
    when 'slot' then v_cap:=5;v_xp:=4;
    when 'wheel' then v_cap:=5;v_xp:=5;
    when 'case' then v_cap:=2;v_xp:=8;
    when 'blackjack' then v_cap:=3;v_xp:=5;
    else return;
  end case;

  insert into public.bc_season_accounts(user_id) values(p_user_id)
  on conflict(user_id) do nothing;
  select a.daily_tasks into v_tasks
  from public.bc_season_accounts a
  where a.user_id=p_user_id
  for update;

  update public.bc_season_accounts
  set task_day=current_date,daily_tasks='{}'::jsonb
  where user_id=p_user_id and task_day<>current_date
  returning daily_tasks into v_tasks;
  if v_tasks is null then
    select a.daily_tasks into v_tasks
    from public.bc_season_accounts a
    where a.user_id=p_user_id;
  end if;

  v_count:=greatest(0,coalesce((v_tasks->>p_source)::integer,0));
  if v_count>=v_cap then return; end if;

  update public.bc_season_accounts
  set xp=least(2000000,xp+v_xp),
      daily_tasks=jsonb_set(coalesce(daily_tasks,'{}'::jsonb),array[p_source],to_jsonb(v_count+1),true),
      updated_at=clock_timestamp()
  where user_id=p_user_id;

  perform public.bc_season_unlock_rewards(p_user_id);
end;
$season$;
revoke all on function public.bc_season_add_activity(uuid,text) from public,anon,authenticated;

create or replace function public.bc_season_track_casino_request()
returns trigger
language plpgsql
security definer
set search_path = ''
as $season$
declare
  v_source text;
begin
  v_source:=case new.action
    when 'slot' then 'slot'
    when 'wheel' then 'wheel'
    when 'case' then 'case'
    when 'blackjack_deal' then 'blackjack'
    else null
  end;
  -- A full collection returns a free refund without opening a case; it must not
  -- advance the server-authoritative season task counter.
  if v_source='case' and coalesce((new.response #>> '{result,complete}')::boolean,false) then
    v_source:=null;
  end if;
  if v_source is not null then
    perform public.bc_season_add_activity(new.user_id,v_source);
    -- The casino response was assembled immediately before this AFTER INSERT trigger.
    -- Refresh its cached balance so idempotent retries include any season-token bonus.
    update public.bc_casino_requests r
    set response=jsonb_set(r.response,'{state,balance}',to_jsonb(a.balance),true)
    from public.bc_casino_accounts a
    where r.user_id=new.user_id and r.request_id=new.request_id and a.user_id=new.user_id;
  end if;
  return new;
end;
$season$;
revoke all on function public.bc_season_track_casino_request() from public,anon,authenticated;

drop trigger if exists bc_season_casino_request_progress on public.bc_casino_requests;
create trigger bc_season_casino_request_progress
after insert on public.bc_casino_requests
for each row execute function public.bc_season_track_casino_request();

create or replace function public.bc_season_action(p_action text,p_payload jsonb default '{}'::jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $season$
declare
  v_user uuid:=auth.uid();
  v_account public.bc_season_accounts%rowtype;
begin
  if v_user is null then raise exception 'Нужно войти в аккаунт.'; end if;
  perform 1 from public.profiles p where p.id=v_user for update;
  if not found then raise exception 'Профиль командира не найден.'; end if;
  if public.bc_user_is_restricted('account_lock') then raise exception 'Аккаунт ограничен.' using errcode='42501'; end if;
  if p_action is null or p_action not in ('load','daily_login') then raise exception 'Неизвестное действие сезонного пропуска.'; end if;
  if p_payload is null or jsonb_typeof(p_payload)<>'object' then raise exception 'Некорректные данные сезонного пропуска.'; end if;

  -- Match casino transaction lock order (casino account -> season account)
  -- to avoid deadlocks when a pass level grants casino tokens.
  insert into public.bc_casino_accounts(user_id) values(v_user)
  on conflict(user_id) do nothing;
  perform 1 from public.bc_casino_accounts where user_id=v_user for update;
  insert into public.bc_season_accounts(user_id) values(v_user)
  on conflict(user_id) do nothing;
  select * into v_account from public.bc_season_accounts where user_id=v_user for update;
  if v_account.last_action_at is not null and clock_timestamp()-v_account.last_action_at<interval '100 milliseconds' then
    raise exception 'Слишком частые запросы сезонного пропуска.' using errcode='P0001';
  end if;
  update public.bc_season_accounts set last_action_at=clock_timestamp() where user_id=v_user;

  if v_account.task_day<>current_date then
    update public.bc_season_accounts
    set task_day=current_date,daily_tasks='{}'::jsonb,updated_at=clock_timestamp()
    where user_id=v_user;
  end if;

  if p_action='daily_login' and v_account.last_visit_date is distinct from current_date then
    update public.bc_season_accounts
    set last_visit_date=current_date,visits=visits+1,updated_at=clock_timestamp()
    where user_id=v_user;
    perform public.bc_season_add_activity(v_user,'login');
  end if;

  perform public.bc_season_unlock_rewards(v_user);
  select * into v_account from public.bc_season_accounts where user_id=v_user;
  return jsonb_build_object(
    'xp',v_account.xp,
    'lastVisit',coalesce(to_char(v_account.last_visit_date,'YYYY-MM-DD'),''),
    'visits',v_account.visits,
    'day',to_char(v_account.task_day,'YYYY-MM-DD'),
    'daily',v_account.daily_tasks,
    'unlocked',to_jsonb(v_account.unlocked)
  );
end;
$season$;
revoke all on function public.bc_season_action(text,jsonb) from public,anon,authenticated;
grant execute on function public.bc_season_action(text,jsonb) to authenticated;


-- Conflict-safe cloud backup merge RPC.
-- Conflict-safe cloud backup merging.
-- Devices submit only keys changed locally; the server merges those deltas under
-- a row lock so concurrent devices cannot overwrite unrelated newer keys.

alter table public.user_backups
  add column if not exists revision bigint not null default 1 check (revision>0);

create or replace function public.bc_merge_user_backup(
  p_changes jsonb,
  p_deleted_keys text[] default '{}'::text[]
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $backup$
declare
  v_user uuid:=auth.uid();
  v_profile_lock integer;
  v_locked boolean;
  v_payload jsonb;
  v_original_payload jsonb;
  v_key text;
  v_value jsonb;
  v_entry record;
  v_updated_at timestamptz;
  v_revision bigint;
begin
  if v_user is null then raise exception 'Нужно войти в аккаунт.' using errcode='42501'; end if;
  if to_regclass('public.profiles') is not null then
    execute 'select 1 from public.profiles where id=$1 for update' into v_profile_lock using v_user;
    if v_profile_lock is null then raise exception 'Профиль командира не найден.'; end if;
  end if;
  if to_regprocedure('public.bc_user_is_restricted(text)') is not null then
    execute 'select public.bc_user_is_restricted($1)' into v_locked using 'account_lock';
    if coalesce(v_locked,false) then raise exception 'Аккаунт ограничен.' using errcode='42501'; end if;
  end if;
  if p_changes is null or jsonb_typeof(p_changes)<>'object' then
    raise exception 'Некорректный формат облачного сохранения.';
  end if;
  if pg_column_size(p_changes)>850000 then raise exception 'Слишком большой пакет изменений.'; end if;
  if coalesce(cardinality(p_deleted_keys),0)>1000 then raise exception 'Слишком много удалений за одну синхронизацию.'; end if;

  insert into public.user_backups(user_id,payload,revision)
  values(v_user,'{}'::jsonb,1)
  on conflict(user_id) do nothing;

  select b.payload,b.updated_at,b.revision
    into v_payload,v_updated_at,v_revision
    from public.user_backups b
    where b.user_id=v_user
    for update;

  v_original_payload:=v_payload;

  -- Remove legacy secrets and server-owned progress from older backup payloads.
  for v_key in select k from jsonb_object_keys(v_payload) as keys(k) loop
    if v_key='bc_supabase_config'
       or v_key in ('bc_casino_v1','bc_casino_pending','bc_tank_pet_v1',
         'bc_pet_brain_v1','bc_pet_pending_v1','bc_steel_garage_v1','bc_steel_pending_run_v1',
         'bc_last_blood_2026','bc_arcade','bc_daily','bc_challenges_v1','bc_backup_base_v1')
       or v_key like 'bc_backup_pending_local_v1:%'
       or v_key ~* '^sb-' then
      v_payload:=v_payload-v_key;
    end if;
  end loop;

  for v_entry in select e.key,e.value from jsonb_each(p_changes) as e(key,value) loop
    v_key:=v_entry.key;
    v_value:=v_entry.value;
    if v_key is null or char_length(v_key)<1 or char_length(v_key)>256 then
      raise exception 'Недопустимый ключ облачного сохранения.';
    end if;
    if v_key='bc_supabase_config'
       or v_key in ('bc_casino_v1','bc_casino_pending','bc_tank_pet_v1',
         'bc_pet_brain_v1','bc_pet_pending_v1','bc_steel_garage_v1','bc_steel_pending_run_v1',
         'bc_last_blood_2026','bc_arcade','bc_daily','bc_challenges_v1','bc_backup_base_v1')
       or v_key like 'bc_backup_pending_local_v1:%'
       or v_key ~* '^sb-' then
      continue;
    end if;
    if jsonb_typeof(v_value)<>'string' then
      raise exception 'Значения облачного сохранения должны быть строками.';
    end if;
    v_payload:=jsonb_set(v_payload,array[v_key],v_value,true);
  end loop;

  foreach v_key in array coalesce(p_deleted_keys,'{}'::text[]) loop
    if v_key is null or char_length(v_key)<1 or char_length(v_key)>256 then
      raise exception 'Недопустимый ключ удаления.';
    end if;
    if v_key='bc_supabase_config'
       or v_key in ('bc_casino_v1','bc_casino_pending','bc_tank_pet_v1',
         'bc_pet_brain_v1','bc_pet_pending_v1','bc_steel_garage_v1','bc_steel_pending_run_v1',
         'bc_last_blood_2026','bc_arcade','bc_daily','bc_challenges_v1','bc_backup_base_v1')
       or v_key like 'bc_backup_pending_local_v1:%'
       or v_key ~* '^sb-' then
      continue;
    end if;
    v_payload:=v_payload-v_key;
  end loop;

  if pg_column_size(v_payload)>1048576 then raise exception 'Облачное сохранение превышает допустимый размер.'; end if;
  if v_payload=v_original_payload then
    return jsonb_build_object('payload',v_payload,'updated_at',v_updated_at,'revision',v_revision);
  end if;

  update public.user_backups
  set payload=v_payload,revision=revision+1,updated_at=clock_timestamp()
  where user_id=v_user
  returning payload,updated_at,revision into v_payload,v_updated_at,v_revision;

  return jsonb_build_object('payload',v_payload,'updated_at',v_updated_at,'revision',v_revision);
end;
$backup$;
revoke all on function public.bc_merge_user_backup(jsonb,text[]) from public,anon,authenticated;
grant execute on function public.bc_merge_user_backup(jsonb,text[]) to authenticated;


-- BLOODCHAOS legacy progression imports and server-confirmed arcade ledger (2026-12-15)
-- One-time, bounded import of legacy local pet progression.
-- The client may submit old local data only once; existing server progress always wins.
alter table public.bc_pet_accounts
  add column if not exists legacy_imported_at timestamptz;

create or replace function public.bc_pet_import_legacy(p_state jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $legacy$
declare
  v_user uuid := auth.uid();
  v_account public.bc_pet_accounts%rowtype;
  v_level integer;
  v_xp integer;
  v_rations integer;
  v_bond integer;
  v_happiness integer;
  v_energy integer;
  v_plays bigint;
  v_feeds bigint;
  v_dances bigint;
  v_tricks bigint;
  v_secret_events bigint;
  v_patrols bigint;
  v_skin text;
  v_accessory text;
  v_achievements text[];
  v_routine_actions text[];
  v_routine_claimed boolean;
begin
  if v_user is null then raise exception 'Нужно войти в аккаунт.' using errcode='42501'; end if;
  perform 1 from public.profiles p where p.id=v_user for update;
  if not found then raise exception 'Профиль командира не найден.'; end if;
  if public.bc_user_is_restricted('account_lock') then
    raise exception 'Аккаунт ограничен.' using errcode='42501';
  end if;
  if p_state is null or jsonb_typeof(p_state)<>'object' or pg_column_size(p_state)>16384 then
    raise exception 'Некорректное или слишком большое старое сохранение питомца.';
  end if;

  insert into public.bc_pet_accounts(user_id) values(v_user)
  on conflict(user_id) do nothing;
  select * into v_account from public.bc_pet_accounts where user_id=v_user for update;

  if v_account.legacy_imported_at is not null then
    return jsonb_build_object('imported',false,'reason','already_imported');
  end if;
  if v_account.last_action_at is not null
     or v_account.level<>1 or v_account.xp<>0 or v_account.rations<>25
     or v_account.bond<>0 or v_account.happiness<>82 or v_account.energy<>100
     or v_account.plays<>0 or v_account.feeds<>0 or v_account.dances<>0 or v_account.tricks<>0
     or v_account.skin<>'standard' or v_account.accessory<>'none'
     or v_account.daily_gift_date is not null or v_account.secret_events<>0 or v_account.patrols<>0
     or v_account.routine_claimed or v_account.training_claimed or v_account.expedition_claimed
     or cardinality(v_account.achievements)>0 then
    return jsonb_build_object('imported',false,'reason','server_progress_exists');
  end if;

  v_level:=greatest(1,least(50,case when coalesce(p_state->>'level','') ~ '^[0-9]{1,3}$' then (p_state->>'level')::integer else 1 end));
  v_xp:=greatest(0,least(99,case when coalesce(p_state->>'xp','') ~ '^[0-9]{1,4}$' then (p_state->>'xp')::integer else 0 end));
  v_rations:=greatest(0,least(9999,case when coalesce(p_state->>'rations','') ~ '^[0-9]{1,8}$' then (p_state->>'rations')::integer else 25 end));
  v_bond:=greatest(0,least(100000,case when coalesce(p_state->>'bond','') ~ '^[0-9]{1,9}$' then (p_state->>'bond')::integer else 0 end));
  v_happiness:=greatest(0,least(100,case when coalesce(p_state->>'happiness','') ~ '^[0-9]{1,4}$' then (p_state->>'happiness')::integer else 82 end));
  v_energy:=greatest(0,least(100,case when coalesce(p_state->>'energy','') ~ '^[0-9]{1,4}$' then (p_state->>'energy')::integer else 100 end));
  v_plays:=least(1000000::bigint,greatest(0,case when coalesce(p_state->>'plays','') ~ '^[0-9]{1,18}$' then (p_state->>'plays')::bigint else 0 end));
  v_feeds:=least(1000000::bigint,greatest(0,case when coalesce(p_state->>'feeds','') ~ '^[0-9]{1,18}$' then (p_state->>'feeds')::bigint else 0 end));
  v_dances:=least(1000000::bigint,greatest(0,case when coalesce(p_state->>'dances','') ~ '^[0-9]{1,18}$' then (p_state->>'dances')::bigint else 0 end));
  v_tricks:=least(1000000::bigint,greatest(0,case when coalesce(p_state->>'tricks','') ~ '^[0-9]{1,18}$' then (p_state->>'tricks')::bigint else 0 end));
  v_secret_events:=least(100000::bigint,greatest(0,case when coalesce(p_state->>'secretEvents','') ~ '^[0-9]{1,18}$' then (p_state->>'secretEvents')::bigint else 0 end));
  v_patrols:=least(100000::bigint,greatest(0,case when coalesce(p_state->>'patrols','') ~ '^[0-9]{1,18}$' then (p_state->>'patrols')::bigint else 0 end));

  v_skin:=case p_state->>'skin'
    when 'carbon' then case when v_level>=5 then 'carbon' else 'standard' end
    when 'frost' then case when v_level>=12 then 'frost' else 'standard' end
    when 'inferno' then case when v_level>=20 then 'inferno' else 'standard' end
    when 'royal' then case when v_level>=30 then 'royal' else 'standard' end
    else 'standard' end;
  v_accessory:=case p_state->>'accessory'
    when 'crown' then case when v_level>=6 then 'crown' else 'none' end
    when 'glasses' then case when v_level>=11 then 'glasses' else 'none' end
    when 'armor' then case when v_level>=21 then 'armor' else 'none' end
    when 'santa' then 'santa'
    else 'none' end;

  v_achievements:=case when jsonb_typeof(p_state->'achievements')='array' then
    array(select distinct x from jsonb_array_elements_text(p_state->'achievements') as e(x)
      where x ~ '^[a-z0-9_]{1,48}$' order by x limit 100)
    else '{}'::text[] end;
  v_routine_actions:=case when p_state->>'routineDate'=to_char(current_date,'YYYY-MM-DD')
       and jsonb_typeof(p_state->'routineActions')='array' then
    array(select distinct x from jsonb_array_elements_text(p_state->'routineActions') as e(x)
      where x in ('feed','play','dance','sing','trick','patrol') order by x limit 6)
    else '{}'::text[] end;
  v_routine_claimed:=p_state->>'routineDate'=to_char(current_date,'YYYY-MM-DD')
       and p_state->>'routineClaimed'='true';

  update public.bc_pet_accounts set
    level=v_level,xp=v_xp,rations=v_rations,bond=v_bond,happiness=v_happiness,
    energy=v_energy,energy_updated_at=clock_timestamp(),
    plays=v_plays,feeds=v_feeds,dances=v_dances,tricks=v_tricks,
    skin=v_skin,accessory=v_accessory,
    daily_gift_date=case when p_state->>'dailyGift'=to_char(current_date,'YYYY-MM-DD') then current_date else null end,
    secret_events=v_secret_events,patrols=v_patrols,
    routine_date=current_date,routine_actions=v_routine_actions,routine_claimed=v_routine_claimed,
    training_date=current_date,training_active=false,training_round=0,
    training_hits=case when p_state->>'trainingDate'=to_char(current_date,'YYYY-MM-DD')
      and p_state->>'trainingHits' in ('0','1','2','3') then (p_state->>'trainingHits')::integer else 0 end,
    training_target=-1,
    training_claimed=p_state->>'trainingDate'=to_char(current_date,'YYYY-MM-DD') and p_state->>'trainingClaimed'='true',
    expedition_date=current_date,expedition_active=false,expedition_step=0,expedition_score=0,expedition_log='[]'::jsonb,
    expedition_claimed=p_state->>'expeditionDate'=to_char(current_date,'YYYY-MM-DD') and p_state->>'expeditionClaimed'='true',
    achievements=v_achievements,legacy_imported_at=clock_timestamp(),updated_at=clock_timestamp()
  where user_id=v_user;

  return jsonb_build_object('imported',true,'reason','imported');
end;
$legacy$;

revoke all on function public.bc_pet_import_legacy(jsonb) from public,anon,authenticated;
grant execute on function public.bc_pet_import_legacy(jsonb) to authenticated;


-- One-time imports for legacy casino/garage saves plus a separate server-confirmed arcade ledger.
-- Client-provided legacy values are accepted only once, bounded, and only while the server account is pristine.

alter table public.bc_casino_accounts
  add column if not exists legacy_imported_at timestamptz;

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
  if v_account.last_action_at is not null or v_account.balance<>100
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
    balance=v_balance,daily_date=current_date,wheel_spins=v_wheel_spins,cases_opened=v_cases_opened,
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

revoke all on function public.bc_casino_import_legacy(jsonb) from public,anon,authenticated;
grant execute on function public.bc_casino_import_legacy(jsonb) to authenticated;

alter table public.bc_steel_accounts add column if not exists legacy_imported_at timestamptz;

create or replace function public.bc_steel_import_legacy(p_state jsonb)
returns jsonb language plpgsql security definer set search_path = ''
as $steel_legacy$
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
  if v_account.credits<>0 or v_account.unlocked_classes<>'{"medium":true,"scout":false,"heavy":false}'::jsonb
     or v_account.unlocked_paints<>'{"olive":true,"desert":false,"arctic":false,"digital":false,"overlord":false,"wraith":false,"abyss":false,"toxin":false}'::jsonb
     or v_account.selected_class<>'medium' or v_account.selected_paint<>'olive'
     or v_account.best_kills<>0 or v_account.daily_credits<>0 or v_account.daily_xp<>0
     or exists(select 1 from public.bc_steel_runs r where r.user_id=v_user)
     or exists(select 1 from public.bc_steel_requests q where q.user_id=v_user) then
    return jsonb_build_object('imported',false,'reason','server_progress_exists');
  end if;

  v_credits:=least(10000::bigint,greatest(0,case when coalesce(p_state->>'credits','') ~ '^[0-9]{1,18}$' then (p_state->>'credits')::bigint else 0 end));
  v_best_kills:=least(100000,greatest(0,case when coalesce(p_state->>'bestKills','') ~ '^[0-9]{1,9}$' then (p_state->>'bestKills')::integer else 0 end));
  v_unlocked_classes:=jsonb_build_object('medium',true,'scout',coalesce(p_state #>> '{unlocked,scout}','false')='true','heavy',coalesce(p_state #>> '{unlocked,heavy}','false')='true');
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

  update public.bc_steel_accounts set credits=v_credits,unlocked_classes=v_unlocked_classes,unlocked_paints=v_unlocked_paints,
    selected_class=v_selected_class,selected_paint=v_selected_paint,best_kills=v_best_kills,
    legacy_imported_at=clock_timestamp(),updated_at=clock_timestamp()
  where user_id=v_user;
  return jsonb_build_object('imported',true,'reason','imported');
end;
$steel_legacy$;

revoke all on function public.bc_steel_import_legacy(jsonb) from public,anon,authenticated;
grant execute on function public.bc_steel_import_legacy(jsonb) to authenticated;

create table if not exists public.bc_arcade_accounts (
  user_id uuid primary key references auth.users(id) on delete cascade,
  verified_sessions bigint not null default 0 check (verified_sessions>=0),
  verified_xp bigint not null default 0 check (verified_xp>=0),
  daily_date date not null default current_date,
  daily_sessions integer not null default 0 check (daily_sessions between 0 and 10),
  daily_xp integer not null default 0 check (daily_xp between 0 and 100),
  updated_at timestamptz not null default clock_timestamp()
);
alter table public.bc_arcade_accounts enable row level security;
revoke all on public.bc_arcade_accounts from public,anon,authenticated;

create table if not exists public.bc_arcade_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  game text not null check (game in ('range','quiz')),
  status text not null default 'active' check (status in ('active','completed','rejected','expired','abandoned')),
  started_at timestamptz not null default clock_timestamp(),
  finished_at timestamptz,
  elapsed_seconds integer not null default 0 check (elapsed_seconds>=0),
  reward_xp integer not null default 0 check (reward_xp between 0 and 15)
);
create index if not exists bc_arcade_sessions_user_started_idx on public.bc_arcade_sessions(user_id,started_at desc);
create unique index if not exists bc_arcade_one_active_session_idx on public.bc_arcade_sessions(user_id) where status='active';
alter table public.bc_arcade_sessions enable row level security;
revoke all on public.bc_arcade_sessions from public,anon,authenticated;

create table if not exists public.bc_arcade_requests (
  user_id uuid not null references auth.users(id) on delete cascade,
  request_id uuid not null,
  action text not null,
  response jsonb,
  created_at timestamptz not null default clock_timestamp(),
  primary key(user_id,request_id)
);
alter table public.bc_arcade_requests enable row level security;
revoke all on public.bc_arcade_requests from public,anon,authenticated;

create or replace function public.bc_arcade_action(p_action text,p_payload jsonb default '{}'::jsonb,p_request_id uuid default null)
returns jsonb language plpgsql security definer set search_path = ''
as $arcade$
declare
  v_user uuid:=auth.uid();
  v_account public.bc_arcade_accounts%rowtype;
  v_session public.bc_arcade_sessions%rowtype;
  v_request_action text;
  v_cached jsonb;
  v_response jsonb;
  v_state jsonb;
  v_session_id uuid;
  v_game text;
  v_elapsed integer;
  v_min_elapsed integer;
  v_reward integer;
  v_created_today integer;
begin
  if v_user is null then raise exception 'Нужно войти в аккаунт.' using errcode='42501'; end if;
  perform 1 from public.profiles p where p.id=v_user for update;
  if not found then raise exception 'Профиль командира не найден.'; end if;
  if public.bc_user_is_restricted('account_lock') then raise exception 'Аккаунт ограничен.' using errcode='42501'; end if;
  if p_payload is null or jsonb_typeof(p_payload)<>'object' then raise exception 'Некорректные данные аркады.'; end if;
  if p_action is null or p_action not in ('load','start','finish','abandon') then raise exception 'Неизвестное действие аркады.'; end if;

  insert into public.bc_arcade_accounts(user_id) values(v_user) on conflict(user_id) do nothing;
  select * into v_account from public.bc_arcade_accounts where user_id=v_user for update;
  if v_account.daily_date<>current_date then
    update public.bc_arcade_accounts set daily_date=current_date,daily_sessions=0,daily_xp=0,updated_at=clock_timestamp()
    where user_id=v_user returning * into v_account;
  end if;

  if p_action='load' then
    v_state:=jsonb_build_object('verifiedSessions',v_account.verified_sessions,'verifiedXp',v_account.verified_xp,
      'dailySessions',v_account.daily_sessions,'dailyXp',v_account.daily_xp);
    return jsonb_build_object('state',v_state);
  end if;

  if p_request_id is null then raise exception 'Не передан идентификатор запроса аркады.'; end if;
  insert into public.bc_arcade_requests(user_id,request_id,action) values(v_user,p_request_id,p_action)
  on conflict(user_id,request_id) do nothing;
  select action,response into v_request_action,v_cached from public.bc_arcade_requests
  where user_id=v_user and request_id=p_request_id for update;
  if v_request_action<>p_action then raise exception 'Идентификатор уже использован для другого действия аркады.'; end if;
  if v_cached is not null then return v_cached; end if;

  if p_action='start' then
    v_game:=p_payload->>'game';
    if v_game is null or v_game not in ('range','quiz') then raise exception 'Неизвестный режим аркады.'; end if;
    if v_account.daily_sessions>=10 then raise exception 'Дневной лимит подтверждённых аркадных сессий исчерпан.'; end if;
    update public.bc_arcade_sessions set status='expired',finished_at=clock_timestamp()
    where user_id=v_user and status='active' and started_at<clock_timestamp()-interval '30 minutes';
    if exists(select 1 from public.bc_arcade_sessions s where s.user_id=v_user and s.status='active') then
      raise exception 'Сначала заверши или закрой предыдущую аркадную сессию.';
    end if;
    select count(*) into v_created_today from public.bc_arcade_sessions s where s.user_id=v_user and s.started_at>=current_date;
    if v_created_today>=20 then raise exception 'Слишком много запусков аркады за сегодня.'; end if;
    insert into public.bc_arcade_sessions(user_id,game) values(v_user,v_game) returning * into v_session;
    v_state:=jsonb_build_object('verifiedSessions',v_account.verified_sessions,'verifiedXp',v_account.verified_xp,
      'dailySessions',v_account.daily_sessions,'dailyXp',v_account.daily_xp);
    v_response:=jsonb_build_object('session_id',v_session.id,'state',v_state);
  elsif p_action='finish' or p_action='abandon' then
    begin v_session_id:=nullif(p_payload->>'session_id','')::uuid;
    exception when others then raise exception 'Некорректный идентификатор аркадной сессии.'; end;
    if v_session_id is null then raise exception 'Не передан идентификатор аркадной сессии.'; end if;
    select * into v_session from public.bc_arcade_sessions s where s.id=v_session_id and s.user_id=v_user for update;
    if not found then raise exception 'Аркадная сессия не найдена.'; end if;

    if p_action='abandon' then
      if v_session.status='active' then
        update public.bc_arcade_sessions set status='abandoned',finished_at=clock_timestamp() where id=v_session.id;
      end if;
      v_response:=jsonb_build_object('confirmed',false,'reason','abandoned','state',jsonb_build_object(
        'verifiedSessions',v_account.verified_sessions,'verifiedXp',v_account.verified_xp,
        'dailySessions',v_account.daily_sessions,'dailyXp',v_account.daily_xp));
    elsif v_session.status<>'active' then
      v_response:=jsonb_build_object('confirmed',v_session.status='completed','reason',v_session.status,
        'reward_xp',v_session.reward_xp,'state',jsonb_build_object(
        'verifiedSessions',v_account.verified_sessions,'verifiedXp',v_account.verified_xp,
        'dailySessions',v_account.daily_sessions,'dailyXp',v_account.daily_xp));
    else
      v_elapsed:=greatest(0,floor(extract(epoch from (clock_timestamp()-v_session.started_at)))::integer);
      v_min_elapsed:=case v_session.game when 'range' then 10 else 8 end;
      if v_elapsed<v_min_elapsed then
        update public.bc_arcade_sessions set status='rejected',finished_at=clock_timestamp(),elapsed_seconds=v_elapsed,reward_xp=0 where id=v_session.id;
        v_response:=jsonb_build_object('confirmed',false,'reason','too_short','elapsed_seconds',v_elapsed,'reward_xp',0);
      elsif v_elapsed>1800 then
        update public.bc_arcade_sessions set status='expired',finished_at=clock_timestamp(),elapsed_seconds=v_elapsed,reward_xp=0 where id=v_session.id;
        v_response:=jsonb_build_object('confirmed',false,'reason','expired','elapsed_seconds',v_elapsed,'reward_xp',0);
      else
        v_reward:=case v_session.game when 'range' then 10 else 15 end;
        v_reward:=least(v_reward,greatest(0,100-v_account.daily_xp));
        update public.bc_arcade_accounts set verified_sessions=verified_sessions+1,verified_xp=verified_xp+v_reward,
          daily_sessions=daily_sessions+1,daily_xp=daily_xp+v_reward,updated_at=clock_timestamp()
        where user_id=v_user returning * into v_account;
        update public.bc_arcade_sessions set status='completed',finished_at=clock_timestamp(),elapsed_seconds=v_elapsed,reward_xp=v_reward
        where id=v_session.id;
        v_response:=jsonb_build_object('confirmed',true,'reason','completed','elapsed_seconds',v_elapsed,'reward_xp',v_reward);
      end if;
      v_response:=jsonb_set(v_response,'{state}',jsonb_build_object('verifiedSessions',v_account.verified_sessions,
        'verifiedXp',v_account.verified_xp,'dailySessions',v_account.daily_sessions,'dailyXp',v_account.daily_xp),true);
    end if;
  end if;

  update public.bc_arcade_requests set response=v_response where user_id=v_user and request_id=p_request_id;
  return v_response;
end;
$arcade$;

revoke all on function public.bc_arcade_action(text,jsonb,uuid) from public,anon,authenticated;
grant execute on function public.bc_arcade_action(text,jsonb,uuid) to authenticated;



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
  v_coin record;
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


-- Verified per-wave BCoin milestones. Client may request a wave, but the server
-- derives the maximum reachable wave from elapsed time on the active run.
create table if not exists public.bc_steel_wave_daily (
  user_id uuid primary key references auth.users(id) on delete cascade,
  daily_date date not null default current_date,
  rewarded bigint not null default 0 check (rewarded between 0 and 250),
  updated_at timestamptz not null default clock_timestamp()
);
create table if not exists public.bc_steel_wave_rewards (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  run_id uuid not null references public.bc_steel_runs(id) on delete cascade,
  wave integer not null check (wave between 1 and 1000),
  reward bigint not null check (reward between 0 and 60),
  created_at timestamptz not null default clock_timestamp(),
  unique(user_id,run_id,wave)
);
create table if not exists public.bc_steel_wave_requests (
  user_id uuid not null references auth.users(id) on delete cascade,
  request_id uuid not null,
  action text not null check (action='wave_reward'),
  response jsonb,
  created_at timestamptz not null default clock_timestamp(),
  primary key(user_id,request_id)
);
alter table public.bc_steel_wave_daily enable row level security;
alter table public.bc_steel_wave_rewards enable row level security;
alter table public.bc_steel_wave_requests enable row level security;
revoke all on public.bc_steel_wave_daily,public.bc_steel_wave_rewards,public.bc_steel_wave_requests from public,anon,authenticated;

create or replace function public.bc_steel_wave_reward_action(
  p_run_id uuid,
  p_wave integer,
  p_kills integer,
  p_request_id uuid
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $steel_wave_reward$
declare
  v_user uuid:=auth.uid();
  v_coin record;
  v_run public.bc_steel_runs%rowtype;
  v_daily public.bc_steel_wave_daily%rowtype;
  v_request_action text;
  v_cached jsonb;
  v_elapsed integer;
  v_elapsed_to_wave integer:=0;
  v_wave_duration integer;
  v_i integer;
  v_max_wave integer:=0;
  v_reward bigint;
  v_claimed_kills integer;
  v_valid_kills integer;
  v_required_kills integer;
  v_existing bigint;
  v_response jsonb;
begin
  if v_user is null then raise exception 'Нужно войти в аккаунт.' using errcode='42501'; end if;
  if p_run_id is null or p_request_id is null or p_wave is null or p_wave<1 or p_wave>1000 or p_kills is null then
    raise exception 'Некорректный запрос награды волны.';
  end if;
  perform 1 from public.profiles p where p.id=v_user for update;
  if not found then raise exception 'Профиль командира не найден.'; end if;
  if public.bc_user_is_restricted('account_lock') then
    raise exception 'Аккаунт ограничен.' using errcode='42501';
  end if;
  perform public.bc_steel_rate_limit('steel_wave_reward',100,3600);

  update public.bc_coin_accounts set daily_date=current_date,daily_earned=0,updated_at=clock_timestamp()
  where user_id=v_user and daily_date<>current_date;
  insert into public.bc_coin_accounts(user_id) values(v_user) on conflict(user_id) do nothing;
  select * into v_coin from public.bc_coin_accounts where user_id=v_user for update;

  insert into public.bc_steel_wave_daily(user_id) values(v_user) on conflict(user_id) do nothing;
  select * into v_daily from public.bc_steel_wave_daily where user_id=v_user for update;
  if v_daily.daily_date<>current_date then
    update public.bc_steel_wave_daily set daily_date=current_date,rewarded=0,updated_at=clock_timestamp()
    where user_id=v_user returning * into v_daily;
  end if;

  insert into public.bc_steel_wave_requests(user_id,request_id,action)
  values(v_user,p_request_id,'wave_reward') on conflict(user_id,request_id) do nothing;
  select action,response into v_request_action,v_cached
  from public.bc_steel_wave_requests
  where user_id=v_user and request_id=p_request_id for update;
  if v_request_action<>'wave_reward' then raise exception 'Идентификатор уже использован для другой операции.'; end if;
  if v_cached is not null then return v_cached; end if;

  select * into v_run from public.bc_steel_runs
  where id=p_run_id and user_id=v_user for update;
  if not found or v_run.status not in ('active','finished') or v_run.mode<>'survival' then
    raise exception 'Активная операция выживания не найдена.';
  end if;
  v_elapsed:=greatest(0,floor(extract(epoch from (clock_timestamp()-v_run.started_at)))::integer);
  for v_i in 1..50 loop
    v_wave_duration:=case when v_i=1 then 15 when v_i=2 then 20 when v_i=3 then 30 else 30+(v_i-3)*7 end;
    v_elapsed_to_wave:=v_elapsed_to_wave+v_wave_duration+5;
    if v_elapsed<v_elapsed_to_wave then exit; end if;
    v_max_wave:=v_i;
  end loop;
  if p_wave>v_max_wave then raise exception 'Эта волна ещё не подтверждена сервером.'; end if;
  v_claimed_kills:=greatest(0,least(10000,p_kills));
  v_valid_kills:=least(v_claimed_kills,greatest(0,floor(v_elapsed*0.35)::integer),500);
  v_required_kills:=4+p_wave*2;
  if v_valid_kills<v_required_kills then raise exception 'Недостаточно подтверждённых уничтожений для награды этой волны.'; end if;

  select reward into v_existing from public.bc_steel_wave_rewards
  where user_id=v_user and run_id=p_run_id and wave=p_wave;
  if found then
    v_response:=jsonb_build_object('confirmed',true,'already_claimed',true,'reward_bc',0,
      'validated_wave',p_wave,'validated_kills',v_valid_kills,'state',jsonb_build_object('balance',v_coin.balance));
    update public.bc_steel_wave_requests set response=v_response
    where user_id=v_user and request_id=p_request_id;
    return v_response;
  end if;

  v_reward:=case when p_wave%5=0 then 60 else 10 end;
  v_reward:=least(v_reward,greatest(0,250-v_daily.rewarded));
  if v_reward>0 then
    update public.bc_coin_accounts set balance=balance+v_reward,
      lifetime_earned=lifetime_earned+v_reward,daily_earned=daily_earned+v_reward,
      updated_at=clock_timestamp()
    where user_id=v_user returning * into v_coin;
    insert into public.bc_coin_ledger(user_id,amount,balance_after,kind,source,source_key,description)
    values(v_user,v_reward,v_coin.balance,'earn','steel_wave_milestone',
      'steel-wave:'||p_run_id::text||':'||p_wave::text,
      'Награда за подтверждённую волну Steel Arena №'||p_wave);
    update public.bc_steel_wave_daily set rewarded=rewarded+v_reward,updated_at=clock_timestamp()
    where user_id=v_user returning * into v_daily;
  end if;
  insert into public.bc_steel_wave_rewards(user_id,run_id,wave,reward)
  values(v_user,p_run_id,p_wave,v_reward);
  v_response:=jsonb_build_object('confirmed',true,'already_claimed',false,'reward_bc',v_reward,
    'validated_wave',p_wave,'validated_kills',v_valid_kills,'daily_rewarded',v_daily.rewarded,
    'state',jsonb_build_object('balance',v_coin.balance));
  update public.bc_steel_wave_requests set response=v_response
  where user_id=v_user and request_id=p_request_id;
  return v_response;
end;
$steel_wave_reward$;

revoke all on function public.bc_steel_wave_reward_action(uuid,integer,integer,uuid) from public,anon,authenticated;
grant execute on function public.bc_steel_wave_reward_action(uuid,integer,integer,uuid) to authenticated;
