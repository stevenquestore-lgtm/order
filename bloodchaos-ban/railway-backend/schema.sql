create table if not exists bc_users (
  id uuid primary key,
  email text not null unique,
  password_hash text not null,
  email_verified_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists bc_profiles (
  user_id uuid primary key references bc_users(id) on delete cascade,
  username varchar(20) not null unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (char_length(username) between 3 and 20)
);
create table if not exists bc_wallets (
  user_id uuid primary key references bc_users(id) on delete cascade,
  balance bigint not null default 0 check (balance >= 0),
  updated_at timestamptz not null default now()
);
create table if not exists bc_coin_ledger (
  id bigint generated always as identity primary key,
  user_id uuid not null references bc_users(id) on delete cascade,
  amount bigint not null check (amount <> 0),
  reason text not null,
  reference text,
  idempotency_key text,
  created_at timestamptz not null default now(),
  unique(user_id,idempotency_key)
);
create index if not exists bc_coin_ledger_user_created_idx on bc_coin_ledger(user_id,created_at desc);
create table if not exists bc_sessions (
  id uuid primary key,
  user_id uuid not null references bc_users(id) on delete cascade,
  refresh_token_hash text not null unique,
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  revoked_at timestamptz
);
create index if not exists bc_sessions_user_idx on bc_sessions(user_id);
create table if not exists bc_email_tokens (
  id uuid primary key,
  user_id uuid not null references bc_users(id) on delete cascade,
  token_hash text not null unique,
  purpose text not null check (purpose in ('verify','reset')),
  expires_at timestamptz not null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists bc_email_tokens_user_idx on bc_email_tokens(user_id,purpose,created_at desc);

create unique index if not exists bc_profiles_username_lower_idx on bc_profiles(lower(username));

-- Compact per-account cloud saves for app settings, achievements and game progress.
create table if not exists bc_user_state (
  user_id uuid not null references bc_users(id) on delete cascade,
  namespace varchar(64) not null,
  payload jsonb not null,
  updated_at timestamptz not null default now(),
  revision bigint not null default 1 check (revision >= 1),
  primary key(user_id,namespace),
  check (char_length(namespace) between 1 and 64)
);
create index if not exists bc_user_state_updated_idx on bc_user_state(user_id,updated_at desc);
alter table bc_user_state add column if not exists revision bigint not null default 1 check (revision >= 1);

-- BCoin storefront and equipment, using the same Railway account and wallet.
alter table bc_wallets
  add column if not exists lifetime_earned bigint not null default 0 check (lifetime_earned >= 0),
  add column if not exists lifetime_spent bigint not null default 0 check (lifetime_spent >= 0),
  add column if not exists daily_date date not null default current_date,
  add column if not exists daily_earned integer not null default 0 check (daily_earned >= 0),
  add column if not exists daily_claimed boolean not null default false,
  add column if not exists daily_sessions integer not null default 0 check (daily_sessions >= 0),
  add column if not exists daily_mission_claimed boolean not null default false;
alter table bc_coin_ledger
  add column if not exists balance_after bigint,
  add column if not exists kind text,
  add column if not exists source text,
  add column if not exists source_key text,
  add column if not exists description text not null default '';
create unique index if not exists bc_coin_ledger_user_source_key_idx
  on bc_coin_ledger(user_id,source_key) where source_key is not null;
create table if not exists bc_coin_catalog (
  id text primary key,title text not null,description text not null default '',
  price integer not null check(price>0),category text not null check(category in ('collectible','characters','holiday','profile')),
  rarity text not null check(rarity in ('rare','epic','legendary')),reward_type text not null default 'collectible',
  active boolean not null default true,max_per_user integer not null default 1 check(max_per_user>0),
  sort_order integer not null default 100,created_at timestamptz not null default now()
);
create table if not exists bc_coin_inventory (
  id bigint generated always as identity primary key,
  user_id uuid not null references bc_users(id) on delete cascade,
  item_id text not null references bc_coin_catalog(id),
  price_paid integer not null check(price_paid>0),purchased_at timestamptz not null default now(),
  unique(user_id,item_id)
);
create table if not exists bc_coin_requests (
  user_id uuid not null references bc_users(id) on delete cascade,
  request_id uuid not null,action text not null,response jsonb,created_at timestamptz not null default now(),
  primary key(user_id,request_id)
);
create table if not exists bc_coin_equipment (
  user_id uuid not null references bc_users(id) on delete cascade,
  slot text not null check(slot='profile_frame'),
  item_id text not null references bc_coin_catalog(id),
  updated_at timestamptz not null default now(),
  primary key(user_id,slot)
);
insert into bc_coin_catalog(id,title,description,price,category,rarity,reward_type,active,max_per_user,sort_order) values
 ('anime_gold','ANIME GIRL · GOLD','Эксклюзивная золотая коллекционная награда BLOODCHAOS.',300,'characters','legendary','collectible',true,1,10),
 ('winter_frost_emblem','FROST EMBLEM','Зимняя коллекционная эмблема.',120,'holiday','rare','collectible',true,1,20),
 ('commander_gold_frame','РАМКА КОМАНДИРА · GOLD','Золотая рамка командира.',220,'profile','epic','collectible',true,1,30),
 ('winter_snow_globe','SNOW GLOBE','Зимний снежный шар.',160,'holiday','rare','collectible',true,1,40),
 ('commander_frost_frame','РАМКА КОМАНДИРА · FROST','Ледяная рамка профиля с холодным свечением. Эпическая серия FROST.',260,'profile','epic','collectible',true,1,5),
 ('commander_ember_frame','РАМКА КОМАНДИРА · EMBER','Огненная рамка профиля с янтарным свечением. Легендарная серия EMBER.',320,'profile','legendary','collectible',true,1,6),
 ('commander_void_frame','РАМКА КОМАНДИРА · VOID','Тёмная рамка профиля с фиолетовой аурой. Легендарная серия VOID.',450,'profile','legendary','collectible',true,1,7),
 ('commander_crimson_frame','РАМКА КОМАНДИРА · CRIMSON','Алая рамка элитного подразделения с металлическими углами и красным свечением.',280,'profile','epic','collectible',true,1,8),
 ('commander_aurora_frame','РАМКА КОМАНДИРА · AURORA','Северное сияние вокруг профиля. Холодная бирюзовая легендарная серия.',360,'profile','legendary','collectible',true,1,9),
 ('commander_royal_frame','РАМКА КОМАНДИРА · ROYAL','Королевская фиолетовая рамка с короной командира.',420,'profile','legendary','collectible',true,1,11),
 ('hikari_rose_portrait','ХИКАРИ · ROSE','Коллекционный портрет Хикари в розовой цветочной серии. Предмет коллекции.',340,'characters','legendary','collectible',true,1,12),
 ('hikari_night_portrait','ХИКАРИ · NIGHT','Ночной портрет Хикари с лунным сиянием. Эпическая коллекция.',260,'characters','epic','collectible',true,1,13),
 ('emblem_dragon','ЭМБЛЕМА · DRAGON','Знак драконьего ордена для коллекции командира.',180,'collectible','epic','collectible',true,1,21),
 ('emblem_phoenix','ЭМБЛЕМА · PHOENIX','Легендарный знак феникса — символ возрождения и победы.',300,'collectible','legendary','collectible',true,1,22),
 ('emblem_raven','ЭМБЛЕМА · RAVEN','Сдержанная эмблема разведывательного подразделения.',140,'collectible','rare','collectible',true,1,23)
on conflict(id) do update set title=excluded.title,description=excluded.description,price=excluded.price,category=excluded.category,rarity=excluded.rarity,reward_type=excluded.reward_type,active=excluded.active,max_per_user=excluded.max_per_user,sort_order=excluded.sort_order;

-- Server-timed mini-game sessions and BCoin-only rewards.
alter table bc_wallets
  add column if not exists verified_sessions bigint not null default 0 check (verified_sessions >= 0);
create table if not exists bc_arcade_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references bc_users(id) on delete cascade,
  game text not null check (game in ('range','quiz','blastar','brick_blast','snappy_frog','invade','survival_wars','open_target')),
  status text not null default 'active' check (status in ('active','completed','rejected','expired','abandoned')),
  started_at timestamptz not null default clock_timestamp(),
  finished_at timestamptz,
  elapsed_seconds integer not null default 0 check (elapsed_seconds >= 0),
  reward_bc integer not null default 0 check (reward_bc between 0 and 10)
);
alter table bc_arcade_sessions drop constraint if exists bc_arcade_sessions_game_check;
alter table bc_arcade_sessions add constraint bc_arcade_sessions_game_check
  check (game in ('range','quiz','blastar','brick_blast','snappy_frog','invade','survival_wars','open_target'));
create index if not exists bc_arcade_sessions_user_started_idx on bc_arcade_sessions(user_id,started_at desc);
create unique index if not exists bc_arcade_one_active_session_idx on bc_arcade_sessions(user_id) where status='active';
create table if not exists bc_arcade_requests (
  user_id uuid not null references bc_users(id) on delete cascade,
  request_id uuid not null,
  action text not null check (action in ('start','finish','abandon')),
  response jsonb,
  created_at timestamptz not null default clock_timestamp(),
  primary key(user_id,request_id)
);
create index if not exists bc_arcade_requests_created_idx on bc_arcade_requests(created_at);


-- Steel Arena core: Railway-owned garage, runs and seven-wave BCoin rewards.
create table if not exists bc_steel_accounts (
  user_id uuid primary key references bc_users(id) on delete cascade,
  unlocked_classes jsonb not null default '{"medium":true,"scout":false,"heavy":false,"assault":false,"destroyer":false,"artillery":false}'::jsonb,
  unlocked_paints jsonb not null default '{"olive":true,"desert":false,"arctic":false,"digital":false,"overlord":false,"wraith":false,"abyss":false,"toxin":false}'::jsonb,
  selected_class text not null default 'medium' check (selected_class in ('medium','scout','heavy','assault','destroyer','artillery')),
  selected_paint text not null default 'olive' check (selected_paint in ('olive','desert','arctic','digital','overlord','wraith','abyss','toxin')),
  best_kills integer not null default 0 check (best_kills>=0),
  updated_at timestamptz not null default now()
);
create table if not exists bc_steel_runs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references bc_users(id) on delete cascade,
  mode text not null check (mode in ('survival','capture','defense')),
  map text not null check (map in ('depot','canyon','arctic')),
  tank_class text not null check (tank_class in ('medium','scout','heavy','assault','destroyer','artillery')),
  status text not null default 'active' check (status in ('active','finished','abandoned')),
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  elapsed_seconds integer not null default 0 check (elapsed_seconds>=0),
  claimed_kills integer not null default 0 check (claimed_kills>=0),
  validated_kills integer not null default 0 check (validated_kills>=0),
  claimed_wave integer not null default 1 check (claimed_wave>=1),
  validated_wave integer not null default 1 check (validated_wave>=1),
  claimed_bosses integer not null default 0 check (claimed_bosses>=0),
  validated_bosses integer not null default 0 check (validated_bosses>=0),
  won boolean not null default false,
  xp_awarded bigint not null default 0 check (xp_awarded>=0),
  credits_awarded bigint not null default 0 check (credits_awarded>=0)
);
create unique index if not exists bc_steel_one_active_run_idx on bc_steel_runs(user_id) where status='active';
create index if not exists bc_steel_runs_user_created_idx on bc_steel_runs(user_id,started_at desc);
create table if not exists bc_steel_rewards (
  run_id uuid primary key references bc_steel_runs(id) on delete cascade,
  user_id uuid not null references bc_users(id) on delete cascade,
  credits bigint not null default 0 check (credits>=0),
  xp bigint not null default 0 check (xp>=0),
  kills integer not null default 0 check (kills>=0),
  wave integer not null default 1 check (wave>=1),
  bosses integer not null default 0 check (bosses>=0),
  won boolean not null default false,
  created_at timestamptz not null default now()
);
create table if not exists bc_steel_requests (
  user_id uuid not null references bc_users(id) on delete cascade,
  request_id uuid not null,
  action text not null,
  response jsonb,
  created_at timestamptz not null default now(),
  primary key(user_id,request_id)
);
create table if not exists bc_steel_wave_daily (
  user_id uuid primary key references bc_users(id) on delete cascade,
  daily_date date not null default current_date,
  rewarded bigint not null default 0 check (rewarded between 0 and 3000),
  updated_at timestamptz not null default now()
);
create table if not exists bc_steel_wave_rewards (
  id bigint generated always as identity primary key,
  user_id uuid not null references bc_users(id) on delete cascade,
  run_id uuid not null references bc_steel_runs(id) on delete cascade,
  wave integer not null check (wave between 1 and 7),
  reward bigint not null check (reward between 0 and 3000),
  created_at timestamptz not null default now(),
  unique(user_id,run_id,wave)
);
create table if not exists bc_steel_wave_requests (
  user_id uuid not null references bc_users(id) on delete cascade,
  request_id uuid not null,
  action text not null check (action='wave_reward'),
  response jsonb,
  created_at timestamptz not null default now(),
  primary key(user_id,request_id)
);


-- BCoin cases: server-generated odds, atomic wallet debit and duplicate compensation.
create table if not exists bc_coin_case_openings (
  id bigint generated always as identity primary key,
  user_id uuid not null references bc_users(id) on delete cascade,
  request_id uuid not null,
  case_id text not null check (case_id in ('supply','elite','mythic')),
  cost integer not null check (cost>0),
  roll integer not null check (roll>=0 and roll<10000),
  item_id text not null references bc_coin_catalog(id),
  rarity text not null,
  duplicate boolean not null default false,
  compensation integer not null default 0 check (compensation>=0),
  created_at timestamptz not null default now(),
  unique(user_id,request_id)
);
create index if not exists bc_coin_case_openings_user_created_idx on bc_coin_case_openings(user_id,created_at desc);


-- Steel Arena persistent upgrades, modules, tactical equipment, cosmetics and contracts.
create table if not exists bc_steel_upgrades (
  user_id uuid primary key references bc_users(id) on delete cascade,
  levels jsonb not null default '{"armor":0,"engine":0,"cannon":0,"reload":0,"special":0}'::jsonb,
  updated_at timestamptz not null default now()
);
create table if not exists bc_steel_module_inventory (
  user_id uuid not null references bc_users(id) on delete cascade,
  tank_class text not null,
  module_id text not null,
  purchased_at timestamptz not null default now(),
  primary key(user_id,tank_class,module_id)
);
create table if not exists bc_steel_module_loadouts (
  user_id uuid not null references bc_users(id) on delete cascade,
  tank_class text not null,
  slot text not null,
  module_id text not null,
  updated_at timestamptz not null default now(),
  primary key(user_id,tank_class,slot)
);
create table if not exists bc_steel_equipment_inventory (
  user_id uuid not null references bc_users(id) on delete cascade,
  tank_class text not null,
  equipment_id text not null,
  purchased_at timestamptz not null default now(),
  primary key(user_id,tank_class,equipment_id)
);
create table if not exists bc_steel_equipment_loadouts (
  user_id uuid not null references bc_users(id) on delete cascade,
  tank_class text not null,
  slot text not null,
  equipment_id text not null,
  updated_at timestamptz not null default now(),
  primary key(user_id,tank_class,slot)
);
create table if not exists bc_steel_cosmetic_inventory (
  user_id uuid not null references bc_users(id) on delete cascade,
  item_id text not null,
  purchased_at timestamptz not null default now(),
  primary key(user_id,item_id)
);
create table if not exists bc_steel_cosmetic_loadouts (
  user_id uuid not null references bc_users(id) on delete cascade,
  slot text not null,
  item_id text not null,
  updated_at timestamptz not null default now(),
  primary key(user_id,slot)
);
create table if not exists bc_steel_contract_claims (
  user_id uuid not null references bc_users(id) on delete cascade,
  contract_date date not null default current_date,
  contract_id text not null,
  reward bigint not null,
  claimed_at timestamptz not null default now(),
  primary key(user_id,contract_date,contract_id)
);
create table if not exists bc_steel_extra_requests (
  user_id uuid not null references bc_users(id) on delete cascade,
  request_id uuid not null,
  service text not null,
  action text not null,
  response jsonb,
  created_at timestamptz not null default now(),
  primary key(user_id,request_id)
);


-- HIKARI Durak v2: server-authoritative game state, request idempotency and daily BCoin rewards.
create table if not exists bc_hikari_durak_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references bc_users(id) on delete cascade,
  status text not null default 'active' check (status in ('active','completed','abandoned','expired')),
  state jsonb not null,
  turn_count integer not null default 0 check (turn_count >= 0),
  winner text check (winner in ('player','ai')),
  reward_bc integer not null default 0 check (reward_bc between 0 and 400),
  reward_reason text not null default 'not_a_win' check (reward_reason in ('not_a_win','awarded','daily_cap','too_fast')),
  started_at timestamptz not null default clock_timestamp(),
  finished_at timestamptz,
  updated_at timestamptz not null default clock_timestamp()
);
create index if not exists bc_hikari_durak_sessions_user_active_idx
  on bc_hikari_durak_sessions(user_id,started_at desc) where status='active';
create table if not exists bc_hikari_durak_daily (
  user_id uuid not null references bc_users(id) on delete cascade,
  reward_date date not null default current_date,
  wins integer not null default 0 check (wins between 0 and 3),
  rewarded_bc integer not null default 0 check (rewarded_bc between 0 and 1050),
  primary key(user_id,reward_date)
);
create table if not exists bc_hikari_durak_requests (
  user_id uuid not null references bc_users(id) on delete cascade,
  request_id uuid not null,
  action text not null,
  response jsonb,
  created_at timestamptz not null default clock_timestamp(),
  primary key(user_id,request_id)
);
create table if not exists bc_user_restrictions (
  user_id uuid not null references bc_users(id) on delete cascade,
  restriction text not null,
  active boolean not null default true,
  reason text,
  updated_at timestamptz not null default now(),
  primary key(user_id,restriction)
);
create or replace function bc_user_is_restricted(p_user_id uuid,p_restriction text)
returns boolean language sql stable security definer set search_path=''
as $$
  select exists(select 1 from public.bc_user_restrictions r
    where r.user_id=p_user_id and r.restriction=p_restriction and r.active);
$$;

create or replace function public.bc_hikari_durak_can_beat(p_card integer,p_attack integer,p_trump integer)
returns boolean language sql immutable set search_path=''
as $$
  select p_card is not null and p_attack is not null and (
    (p_card/9=p_attack/9 and p_card%9>p_attack%9)
    or (p_card/9=p_trump and p_attack/9<>p_trump)
    or (p_card/9=p_trump and p_attack/9=p_trump and p_card%9>p_attack%9)
  );
$$;
create or replace function public.bc_hikari_durak_action_snapshot(p_state jsonb)
returns jsonb language sql immutable security definer set search_path=''
as $$
  select jsonb_build_object(
    'playerHand',coalesce(p_state->'player_hand','[]'::jsonb),
    'aiHandCount',jsonb_array_length(coalesce(p_state->'ai_hand','[]'::jsonb)),
    'deckCount',jsonb_array_length(coalesce(p_state->'deck','[]'::jsonb)),
    'trumpSuit',case when coalesce((p_state->>'trump_hidden')::boolean,false) then null else p_state->'trump_suit' end,
    'trumpHidden',coalesce((p_state->>'trump_hidden')::boolean,false),
    'phase',p_state->>'phase',
    'table',coalesce(p_state->'table','[]'::jsonb),
    'message',coalesce(p_state->'message','""'::jsonb),
    'event',coalesce(p_state->'event','""'::jsonb),
    'winner',p_state->'winner',
    'mode',coalesce(p_state->>'mode','podkidnoy'),
    'attackLimit',coalesce((p_state->>'defender_limit')::integer,0),
    'legalAttackCards',coalesce((
      select jsonb_agg(c::integer order by c::integer)
      from jsonb_array_elements_text(coalesce(p_state->'player_hand','[]'::jsonb)) c
      where coalesce(p_state->>'phase','')='player_attack'
        and (
          jsonb_array_length(coalesce(p_state->'table','[]'::jsonb))=0
          or (
            not exists(select 1 from jsonb_array_elements(coalesce(p_state->'table','[]'::jsonb)) e where e->'defense'='null'::jsonb)
            and jsonb_array_length(coalesce(p_state->'table','[]'::jsonb))<coalesce((p_state->>'defender_limit')::integer,0)
            and exists(select 1 from jsonb_array_elements(coalesce(p_state->'table','[]'::jsonb)) e
              where (e->>'attack')::integer%9=c::integer%9
                or (e->'defense'<>'null'::jsonb and (e->>'defense')::integer%9=c::integer%9))
          )
        )
    ),'[]'::jsonb),
    'legalDefenseCards',coalesce((
      select jsonb_agg(c::integer order by c::integer)
      from jsonb_array_elements_text(coalesce(p_state->'player_hand','[]'::jsonb)) c
      where coalesce(p_state->>'phase','')='player_defend'
        and public.bc_hikari_durak_can_beat(c::integer,
          (select (e->>'attack')::integer from jsonb_array_elements(coalesce(p_state->'table','[]'::jsonb)) with ordinality t(e,n)
           where e->'defense'='null'::jsonb order by n limit 1),
          (p_state->>'trump_suit')::integer)
    ),'[]'::jsonb),
    'legalTransferCards',coalesce((
      select jsonb_agg(c::integer order by c::integer)
      from jsonb_array_elements_text(coalesce(p_state->'player_hand','[]'::jsonb)) c
      where coalesce(p_state->>'phase','')='player_defend'
        and coalesce(p_state->>'mode','podkidnoy')='perevodnoy'
        and not exists(select 1 from jsonb_array_elements(coalesce(p_state->'table','[]'::jsonb)) e where e->'defense'<>'null'::jsonb)
        and jsonb_array_length(coalesce(p_state->'ai_hand','[]'::jsonb))>=jsonb_array_length(coalesce(p_state->'table','[]'::jsonb))+1
        and exists(select 1 from jsonb_array_elements(coalesce(p_state->'table','[]'::jsonb)) e where (e->>'attack')::integer%9=c::integer%9)
    ),'[]'::jsonb),
    'modeLabel',case coalesce(p_state->>'mode','podkidnoy')
      when 'perevodnoy' then 'ПЕРЕВОДНОЙ'
      when 'potainoy' then 'ПОТАЙНОЙ'
      else 'ПОДКИДНОЙ' end,
    'canFinish',coalesce(p_state->>'phase','')='player_attack'
      and jsonb_array_length(coalesce(p_state->'table','[]'::jsonb))>0
      and not exists(select 1 from jsonb_array_elements(coalesce(p_state->'table','[]'::jsonb)) e where e->'defense'='null'::jsonb),
    'canFinishDefense',coalesce(p_state->>'phase','')='player_defend'
      and jsonb_array_length(coalesce(p_state->'table','[]'::jsonb))>0
      and not exists(select 1 from jsonb_array_elements(coalesce(p_state->'table','[]'::jsonb)) e where e->'defense'='null'::jsonb),
    'canPickup',coalesce(p_state->>'phase','')='player_defend'
      and exists(select 1 from jsonb_array_elements(coalesce(p_state->'table','[]'::jsonb)) e where e->'defense'='null'::jsonb),
    'canTransfer',coalesce(p_state->>'phase','')='player_defend'
      and coalesce(p_state->>'mode','podkidnoy')='perevodnoy'
      and not exists(select 1 from jsonb_array_elements(coalesce(p_state->'table','[]'::jsonb)) e where e->'defense'<>'null'::jsonb)
      and jsonb_array_length(coalesce(p_state->'ai_hand','[]'::jsonb))>=jsonb_array_length(coalesce(p_state->'table','[]'::jsonb))+1
      and exists(select 1 from jsonb_array_elements_text(coalesce(p_state->'player_hand','[]'::jsonb)) c
        where exists(select 1 from jsonb_array_elements(coalesce(p_state->'table','[]'::jsonb)) e where (e->>'attack')::integer%9=c::integer%9))
  );
$$;
create or replace function public.bc_hikari_durak_action(
  p_user_id uuid, p_action text, p_payload jsonb default '{}'::jsonb, p_request_id uuid default null
) returns jsonb
language plpgsql security definer set search_path=''
as $function$
declare
  v_user uuid:=p_user_id;
  v_session public.bc_hikari_durak_sessions%rowtype;
  v_action text:=lower(trim(coalesce(p_action,'')));
  v_mode text;
  v_cached jsonb;
  v_request_action text;
  v_response jsonb;
  v_state jsonb;
  v_deck integer[];
  v_ph integer[];
  v_ah integer[];
  v_card integer;
  v_attack integer;
  v_cover integer;
  v_trump integer;
  v_phase text;
  v_winner text;
  v_reward integer:=0;
  v_reward_reason text:='not_a_win';
  v_daily_wins integer:=0;
  v_elapsed integer:=0;
  v_balance bigint;
  v_session_id uuid;
  v_table jsonb;
  v_entry jsonb;
  v_i integer;
  v_j integer;
  v_open_index integer;
  v_attack_count integer;
  v_defender_limit integer;
  v_player_limit integer;
  v_has_defense boolean;
  v_has_legal_throw boolean;
  v_transfer_card integer;
  v_event text:='none';
  v_message text:='';
  v_hidden boolean;
begin
  if v_user is null then raise exception 'Войди в аккаунт, чтобы играть за BCoin.' using errcode='42501'; end if;
  perform 1 from public.bc_profiles p where p.user_id=v_user for update;
  if not found then raise exception 'Профиль командира не найден.'; end if;
  if public.bc_user_is_restricted(v_user,'account_lock') then raise exception 'Аккаунт ограничен.' using errcode='42501'; end if;
  if p_payload is null or jsonb_typeof(p_payload)<>'object' then raise exception 'Некорректные данные игры.'; end if;
  if v_action not in ('start','load','attack','defend','pickup','finish_attack','finish_defense','transfer','abandon') then
    raise exception 'Неизвестное действие игры.';
  end if;

  -- Older APKs send start without a mode; keep their original one-card protocol alive during rollout.
  if v_action='start' and not (p_payload ? 'mode') then
    return jsonb_build_object('status','legacy');
  end if;

  if v_action='start' then
    if p_request_id is null then raise exception 'Не передан идентификатор запуска.'; end if;
    insert into public.bc_hikari_durak_requests(user_id,request_id,action)
      values(v_user,p_request_id,v_action) on conflict do nothing;
    select action,response into v_request_action,v_cached from public.bc_hikari_durak_requests
      where user_id=v_user and request_id=p_request_id for update;
    if v_request_action<>v_action then raise exception 'Идентификатор запроса уже использован.'; end if;
    if v_cached is not null then return v_cached; end if;

    update public.bc_hikari_durak_sessions
      set status='abandoned',finished_at=clock_timestamp(),updated_at=clock_timestamp()
      where user_id=v_user and status='active' and state->>'engine_version' is distinct from '2';
    update public.bc_hikari_durak_sessions
      set status='abandoned',finished_at=clock_timestamp(),updated_at=clock_timestamp()
      where user_id=v_user and status='active' and state->>'engine_version'='2'
        and coalesce(state->>'mode','podkidnoy')<>'podkidnoy';
    update public.bc_hikari_durak_sessions
      set status='expired',finished_at=clock_timestamp(),updated_at=clock_timestamp()
      where user_id=v_user and status='active' and state->>'engine_version'='2'
        and started_at<clock_timestamp()-interval '30 minutes';
    if coalesce(p_payload->>'restart','false')='true' then
      update public.bc_hikari_durak_sessions
        set status='abandoned',finished_at=clock_timestamp(),updated_at=clock_timestamp()
        where user_id=v_user and status='active' and state->>'engine_version'='2';
    end if;
    v_mode:=coalesce(p_payload->>'mode','podkidnoy');
    if v_mode<>'podkidnoy' then raise exception 'Доступен только классический подкидной Дурак.'; end if;
    -- Recover an active v2 match even if local storage was cleared or the player changed devices.
    select * into v_session from public.bc_hikari_durak_sessions
      where user_id=v_user and status='active' and state->>'engine_version'='2'
        and coalesce(p_payload->>'restart','false')<>'true'
      order by started_at desc limit 1 for update;
    if found then
      v_response:=jsonb_build_object('session_id',v_session.id,'game',public.bc_hikari_durak_action_snapshot(v_session.state));
      update public.bc_hikari_durak_requests set response=v_response where user_id=v_user and request_id=p_request_id;
      return v_response;
    end if;
    select array_agg(card order by random()) into v_deck from generate_series(0,35) card;
    v_ph:=v_deck[1:6]; v_ah:=v_deck[7:12]; v_deck:=v_deck[13:36];
    v_trump:=v_deck[cardinality(v_deck)]/9;
    if coalesce((select min(x%9) from unnest(v_ph) x where x/9=v_trump),99)
       <= coalesce((select min(x%9) from unnest(v_ah) x where x/9=v_trump),99) then
      v_phase:='player_attack';
    else v_phase:='ai_attack';
    end if;
    v_state:=jsonb_build_object(
      'engine_version','2','mode',v_mode,'deck',to_jsonb(v_deck),
      'player_hand',to_jsonb(v_ph),'ai_hand',to_jsonb(v_ah),'trump_suit',v_trump,
      'trump_hidden',v_mode='potainoy','phase',v_phase,'table','[]'::jsonb,
      'defender_limit',0,'player_limit',0,'winner',null,'event','start',
      'message','Карты розданы. Смотрим, кто откроет партию.'
    );
    if v_phase='ai_attack' then
      select x into v_attack from unnest(v_ah) x
        order by case when x/9=v_trump then 1 else 0 end,x%9 limit 1;
      v_ah:=array_remove(v_ah,v_attack);
      v_table:=jsonb_build_array(jsonb_build_object('attack',v_attack,'defense',null));
      v_defender_limit:=least(6,cardinality(v_ph));
      for v_card in
        select x from unnest(v_ah) x
        where x%9=v_attack%9
        order by case when x/9=v_trump then 1 else 0 end,x%9
        limit greatest(0,least(5,v_defender_limit-1))
      loop
        v_ah:=array_remove(v_ah,v_card);
        v_table:=v_table||jsonb_build_array(jsonb_build_object('attack',v_card,'defense',null));
      end loop;
      v_state:=jsonb_set(v_state,'{table}',v_table,true);
      v_state:=jsonb_set(v_state,'{ai_hand}',to_jsonb(v_ah),true);
      v_state:=jsonb_set(v_state,'{phase}','"player_defend"'::jsonb,true);
      v_state:=jsonb_set(v_state,'{defender_limit}',to_jsonb(v_defender_limit),true);
      v_player_limit:=least(6,cardinality(v_ph));
      v_state:=jsonb_set(v_state,'{player_limit}',to_jsonb(v_player_limit),true);
      v_state:=jsonb_set(v_state,'{message}',to_jsonb('Хикари открывает атаку. Смотри на каждую карту и выбирай защиту.'::text),true);
      v_state:=jsonb_set(v_state,'{event}','"hikari_attack"'::jsonb,true);
      if v_mode='potainoy' and exists(
        select 1 from jsonb_array_elements(v_table) e
        where (e->>'attack')::integer/9=v_trump
      ) then v_state:=jsonb_set(v_state,'{trump_hidden}','false'::jsonb,true); end if;
    end if;
    insert into public.bc_hikari_durak_sessions(user_id,state) values(v_user,v_state) returning * into v_session;
    v_response:=jsonb_build_object('session_id',v_session.id,'game',public.bc_hikari_durak_action_snapshot(v_state));
    update public.bc_hikari_durak_requests set response=v_response where user_id=v_user and request_id=p_request_id;
    return v_response;
  end if;

  begin v_session_id:=nullif(p_payload->>'session_id','')::uuid;
  exception when others then raise exception 'Некорректная игровая сессия.'; end;
  if v_session_id is null then raise exception 'Игровая сессия не найдена.'; end if;
  select * into v_session from public.bc_hikari_durak_sessions
    where id=v_session_id and user_id=v_user for update;
  if not found then raise exception 'Игровая сессия не найдена.'; end if;
  if v_session.state->>'engine_version' is distinct from '2' then
    if v_action='load' and p_payload->>'client_version'='2' then
      return jsonb_build_object('session_id',v_session.id,'status','legacy');
    end if;
    return jsonb_build_object('status','legacy');
  end if;

  if v_action='load' then
    if v_session.status='active' and v_session.started_at<clock_timestamp()-interval '30 minutes' then
      update public.bc_hikari_durak_sessions
        set status='expired',finished_at=clock_timestamp(),updated_at=clock_timestamp()
        where id=v_session.id;
      return jsonb_build_object('session_id',v_session.id,'status','expired',
        'message','Время этой партии истекло. Нажми «НАЧАТЬ ЗАНОВО», чтобы получить новые карты.');
    end if;
    if v_session.status='active' and p_payload->>'client_version'='2'
       and coalesce(v_session.state->>'mode','podkidnoy')<>'podkidnoy' then
      update public.bc_hikari_durak_sessions set status='abandoned',finished_at=clock_timestamp(),updated_at=clock_timestamp()
        where id=v_session.id;
      return jsonb_build_object('session_id',v_session.id,'status','legacy');
    end if;
    if v_session.status='active' and v_session.state->>'engine_version'<>'2' then
      update public.bc_hikari_durak_sessions set status='abandoned',finished_at=clock_timestamp(),updated_at=clock_timestamp()
        where id=v_session.id;
      return jsonb_build_object('session_id',v_session.id,'status','legacy');
    end if;
    return jsonb_build_object('session_id',v_session.id,'status',v_session.status,
      'game',public.bc_hikari_durak_action_snapshot(v_session.state),
      'winner',v_session.winner,'reward_bc',v_session.reward_bc,'reward_reason',v_session.reward_reason);
  end if;
  if v_action='abandon' then
    if v_session.status='active' then
      update public.bc_hikari_durak_sessions set status='abandoned',finished_at=clock_timestamp(),updated_at=clock_timestamp()
        where id=v_session.id;
    end if;
    return jsonb_build_object('ok',true,'status','abandoned');
  end if;
  if v_session.status<>'active' then raise exception 'Эта партия уже завершена.'; end if;
  if v_session.started_at<clock_timestamp()-interval '30 minutes' then
    update public.bc_hikari_durak_sessions
      set status='expired',finished_at=clock_timestamp(),updated_at=clock_timestamp()
      where id=v_session.id;
    return jsonb_build_object('session_id',v_session.id,'status','expired',
      'message','Время этой партии истекло. Нажми «НАЧАТЬ ЗАНОВО», чтобы получить новые карты.');
  end if;
  if p_request_id is null then raise exception 'Не передан идентификатор хода.'; end if;
  insert into public.bc_hikari_durak_requests(user_id,request_id,action)
    values(v_user,p_request_id,v_action) on conflict do nothing;
  select action,response into v_request_action,v_cached from public.bc_hikari_durak_requests
    where user_id=v_user and request_id=p_request_id for update;
  if v_request_action<>v_action then raise exception 'Идентификатор запроса уже использован.'; end if;
  if v_cached is not null then return v_cached; end if;

  v_state:=v_session.state;
  select coalesce(array_agg(value::integer),'{}'::integer[]) into v_deck from jsonb_array_elements_text(v_state->'deck');
  select coalesce(array_agg(value::integer),'{}'::integer[]) into v_ph from jsonb_array_elements_text(v_state->'player_hand');
  select coalesce(array_agg(value::integer),'{}'::integer[]) into v_ah from jsonb_array_elements_text(v_state->'ai_hand');
  v_trump:=(v_state->>'trump_suit')::integer;
  v_mode:=coalesce(v_state->>'mode','podkidnoy');
  v_phase:=v_state->>'phase';
  v_table:=coalesce(v_state->'table','[]'::jsonb);
  v_defender_limit:=coalesce((v_state->>'defender_limit')::integer,0);
  v_player_limit:=coalesce((v_state->>'player_limit')::integer,0);
  v_event:='none';

  if v_action='attack' then
    if v_phase<>'player_attack' then raise exception 'Сейчас не твоя атака.'; end if;
    begin v_card:=(p_payload->>'card')::integer; exception when others then raise exception 'Выбери карту для атаки.'; end;
    if not (v_card=any(v_ph)) then raise exception 'Этой карты нет на руке.'; end if;
    v_attack_count:=jsonb_array_length(v_table);
    if v_attack_count=0 then
      v_defender_limit:=least(6,cardinality(v_ah));
      v_table:=jsonb_build_array(jsonb_build_object('attack',v_card,'defense',null));
    else
      if exists(select 1 from jsonb_array_elements(v_table) e where e->'defense'='null'::jsonb) then
        raise exception 'Сначала Хикари должна завершить защиту предыдущей карты.';
      end if;
      if v_attack_count>=v_defender_limit then raise exception 'Больше подкинуть нельзя: достигнут лимит карт защиты.'; end if;
      if not exists(
        select 1 from jsonb_array_elements(v_table) e
        where (e->>'attack')::integer%9=v_card%9
           or (e->>'defense') is not null and e->>'defense'<>'null'
              and (e->>'defense')::integer%9=v_card%9
      ) then raise exception 'Подкидывать можно только карту того же достоинства, что уже лежит на столе.'; end if;
      v_table:=v_table||jsonb_build_array(jsonb_build_object('attack',v_card,'defense',null));
    end if;
    v_ph:=array_remove(v_ph,v_card);
    v_attack_count:=jsonb_array_length(v_table);
    v_has_defense:=false;
    for v_i in 0..v_attack_count-1 loop
      v_entry:=v_table->v_i;
      if v_entry->'defense'='null'::jsonb then
        v_attack:=(v_entry->>'attack')::integer;
        v_cover:=null;
        select x into v_cover from unnest(v_ah) x
          where public.bc_hikari_durak_can_beat(x,v_attack,v_trump)
          order by case when x/9=v_trump then 1 else 0 end,x%9 limit 1;
        if v_cover is null then
          v_has_defense:=true;
          exit;
        end if;
        v_ah:=array_remove(v_ah,v_cover);
        v_table:=jsonb_set(v_table,array[v_i::text,'defense'],to_jsonb(v_cover),true);
        v_event:='hikari_defended';
      end if;
    end loop;
    if v_has_defense then
      v_transfer_card:=null;
      if v_mode='perevodnoy'
        and not exists(select 1 from jsonb_array_elements(v_table) e where e->'defense'<>'null'::jsonb)
        and cardinality(v_ah)>jsonb_array_length(v_table)+1 then
        select x into v_transfer_card from unnest(v_ah) x
          where exists(select 1 from jsonb_array_elements(v_table) e where (e->>'attack')::integer%9=x%9)
          order by case when x/9=v_trump then 1 else 0 end,x%9 limit 1;
      end if;
      if v_transfer_card is not null then
        v_ah:=array_remove(v_ah,v_transfer_card);
        v_table:=v_table||jsonb_build_array(jsonb_build_object('attack',v_transfer_card,'defense',null));
        v_phase:='player_defend';
        v_player_limit:=least(6,cardinality(v_ph));
        v_state:=jsonb_set(v_state,'{player_limit}',to_jsonb(v_player_limit),true);
        v_event:='hikari_transfer';
        v_message:='Хикари переводит атаку обратно! Теперь защищайся от всех карт.';
      else
        for v_i in 0..jsonb_array_length(v_table)-1 loop
          v_entry:=v_table->v_i;
          v_ah:=array_append(v_ah,(v_entry->>'attack')::integer);
          if v_entry->'defense'<>'null'::jsonb then v_ah:=array_append(v_ah,(v_entry->>'defense')::integer); end if;
        end loop;
        v_table:='[]'::jsonb;
        v_phase:='player_attack';
        v_event:='hikari_pickup';
        v_message:='Не нашла чем побить — забираю всю атаку. Твой ход продолжается!';
        while cardinality(v_ph)<6 and cardinality(v_deck)>0 loop
          v_ph:=array_append(v_ph,v_deck[1]);
          v_deck:=case when cardinality(v_deck)>1 then v_deck[2:cardinality(v_deck)] else '{}'::integer[] end;
        end loop;
        while cardinality(v_ah)<6 and cardinality(v_deck)>0 loop
          v_ah:=array_append(v_ah,v_deck[1]);
          v_deck:=case when cardinality(v_deck)>1 then v_deck[2:cardinality(v_deck)] else '{}'::integer[] end;
        end loop;
        v_defender_limit:=0;
      end if;
    else
      v_phase:='player_attack';
      v_event:='hikari_defended';
      v_message:='Хикари побила карту. Можешь подкинуть ещё карту того же достоинства или завершить атаку.';
    end if;
    if v_mode='potainoy' and exists(
      select 1 from jsonb_array_elements(v_table) e
      where (e->>'attack')::integer/9=v_trump
         or (e->'defense'<>'null'::jsonb and (e->>'defense')::integer/9=v_trump)
    ) then v_state:=jsonb_set(v_state,'{trump_hidden}','false'::jsonb,true); end if;

  elsif v_action='finish_attack' then
    if v_phase<>'player_attack' or jsonb_array_length(v_table)=0 then raise exception 'Сейчас нечего завершать.'; end if;
    if exists(select 1 from jsonb_array_elements(v_table) e where e->'defense'='null'::jsonb) then
      raise exception 'Нельзя завершить атаку: Хикари ещё не отбила все карты.';
    end if;
    v_table:='[]'::jsonb;
    while cardinality(v_ph)<6 and cardinality(v_deck)>0 loop
      v_ph:=array_append(v_ph,v_deck[1]);
      v_deck:=case when cardinality(v_deck)>1 then v_deck[2:cardinality(v_deck)] else '{}'::integer[] end;
    end loop;
    while cardinality(v_ah)<6 and cardinality(v_deck)>0 loop
      v_ah:=array_append(v_ah,v_deck[1]);
      v_deck:=case when cardinality(v_deck)>1 then v_deck[2:cardinality(v_deck)] else '{}'::integer[] end;
    end loop;
    if cardinality(v_deck)=0 and cardinality(v_ph)=0 then
      v_winner:='player';v_phase:='finished';v_event:='player_win';v_message:='Ты вышел из партии без карт. Победа!';
    elsif cardinality(v_deck)=0 and cardinality(v_ah)=0 then
      v_winner:='ai';v_phase:='finished';v_event:='hikari_win';v_message:='Хикари закончила карты первой. На этот раз победа за ней!';
    else
      v_phase:='ai_attack';
      if cardinality(v_ah)>0 then
        select x into v_attack from unnest(v_ah) x
          order by case when x/9=v_trump then 1 else 0 end,x%9 limit 1;
        v_ah:=array_remove(v_ah,v_attack);
        v_table:=jsonb_build_array(jsonb_build_object('attack',v_attack,'defense',null));
        v_defender_limit:=least(6,cardinality(v_ph));
        for v_card in
          select x from unnest(v_ah) x
          where x%9=v_attack%9
          order by case when x/9=v_trump then 1 else 0 end,x%9
          limit greatest(0,least(5,v_defender_limit-1))
        loop
          v_ah:=array_remove(v_ah,v_card);
          v_table:=v_table||jsonb_build_array(jsonb_build_object('attack',v_card,'defense',null));
        end loop;
        v_phase:='player_defend';
        v_player_limit:=least(6,cardinality(v_ph));
        v_event:='hikari_attack';
        v_message:='Моя очередь. Попробуй отбить каждую карту!';
      else
        v_phase:='player_attack';v_table:='[]'::jsonb;
      end if;
    end if;

  elsif v_action='defend' then
    if v_phase<>'player_defend' then raise exception 'Сейчас не время защищаться.'; end if;
    begin v_card:=(p_payload->>'card')::integer; exception when others then raise exception 'Выбери карту для защиты.'; end;
    if not (v_card=any(v_ph)) then raise exception 'Этой карты нет на руке.'; end if;
    v_open_index:=-1;
    for v_i in 0..jsonb_array_length(v_table)-1 loop
      if v_table->v_i->'defense'='null'::jsonb then v_open_index:=v_i;exit;end if;
    end loop;
    if v_open_index<0 then raise exception 'Все карты уже побиты. Заверши защиту.'; end if;
    v_attack:=(v_table->v_open_index->>'attack')::integer;
    if not public.bc_hikari_durak_can_beat(v_card,v_attack,v_trump) then raise exception 'Этой картой нельзя побить выбранную карту.'; end if;
    v_ph:=array_remove(v_ph,v_card);
    v_table:=jsonb_set(v_table,array[v_open_index::text,'defense'],to_jsonb(v_card),true);

    -- Hikari may throw in only ranks already present on the table and never beyond the defender's original hand size.
    v_player_limit:=coalesce(nullif(v_state->>'player_limit','')::integer,least(6,cardinality(v_ph)+1));
    v_attack_count:=jsonb_array_length(v_table);
    v_cover:=null;
    if v_attack_count<v_player_limit then
      select x into v_cover from unnest(v_ah) x
      where exists(
        select 1 from jsonb_array_elements(v_table) e
        where (e->>'attack')::integer%9=x%9
           or (e->'defense'<>'null'::jsonb and (e->>'defense')::integer%9=x%9)
      )
      order by case when x/9=v_trump then 1 else 0 end,x%9 limit 1;
    end if;
    if v_cover is not null then
      v_ah:=array_remove(v_ah,v_cover);
      v_table:=v_table||jsonb_build_array(jsonb_build_object('attack',v_cover,'defense',null));
      v_event:='hikari_throwin';
      v_message:='Поймала достоинство на столе — подкидываю ещё одну. Не расслабляйся!';
    else
      v_event:='player_defended';
      v_message:='Хорошо отбился. Все карты на столе закрыты — можешь завершить защиту.';
    end if;
    if v_mode='potainoy' and (v_card/9=v_trump or (v_cover is not null and v_cover/9=v_trump)) then
      v_state:=jsonb_set(v_state,'{trump_hidden}','false'::jsonb,true);
    end if;

  elsif v_action='finish_defense' then
    if v_phase<>'player_defend' or jsonb_array_length(v_table)=0 then raise exception 'Сейчас нечего завершать.'; end if;
    if exists(select 1 from jsonb_array_elements(v_table) e where e->'defense'='null'::jsonb) then
      raise exception 'Сначала отбей все карты или забери их.';
    end if;
    v_table:='[]'::jsonb;
    -- The attacker draws first, then the defender. After a successful defense,
    -- the defender becomes the next attacker: the player must get the next turn.
    while cardinality(v_ah)<6 and cardinality(v_deck)>0 loop
      v_ah:=array_append(v_ah,v_deck[1]);
      v_deck:=case when cardinality(v_deck)>1 then v_deck[2:cardinality(v_deck)] else '{}'::integer[] end;
    end loop;
    while cardinality(v_ph)<6 and cardinality(v_deck)>0 loop
      v_ph:=array_append(v_ph,v_deck[1]);
      v_deck:=case when cardinality(v_deck)>1 then v_deck[2:cardinality(v_deck)] else '{}'::integer[] end;
    end loop;
    if cardinality(v_deck)=0 and cardinality(v_ah)=0 then
      v_winner:='ai';v_phase:='finished';v_event:='hikari_win';v_message:='Хикари закончила карты первой. Победа за ней!';
    elsif cardinality(v_deck)=0 and cardinality(v_ph)=0 then
      v_winner:='player';v_phase:='finished';v_event:='player_win';v_message:='Ты закончил карты первым. Победа!';
    else
      v_phase:='player_attack';
      v_defender_limit:=0;
      v_event:='player_attack';
      v_message:='Отлично отбился. Теперь твой ход — атакуй Хикари!';
    end if;

  elsif v_action='pickup' then
    if v_phase<>'player_defend' then raise exception 'Сейчас нельзя брать карты.'; end if;
    if not exists(select 1 from jsonb_array_elements(v_table) e where e->'defense'='null'::jsonb) then
      raise exception 'Все карты уже побиты — можно завершить защиту.';
    end if;
    for v_i in 0..jsonb_array_length(v_table)-1 loop
      v_entry:=v_table->v_i;
      v_ph:=array_append(v_ph,(v_entry->>'attack')::integer);
      if v_entry->'defense'<>'null'::jsonb then v_ph:=array_append(v_ph,(v_entry->>'defense')::integer); end if;
    end loop;
    v_table:='[]'::jsonb;
    while cardinality(v_ah)<6 and cardinality(v_deck)>0 loop
      v_ah:=array_append(v_ah,v_deck[1]);
      v_deck:=case when cardinality(v_deck)>1 then v_deck[2:cardinality(v_deck)] else '{}'::integer[] end;
    end loop;
    while cardinality(v_ph)<6 and cardinality(v_deck)>0 loop
      v_ph:=array_append(v_ph,v_deck[1]);
      v_deck:=case when cardinality(v_deck)>1 then v_deck[2:cardinality(v_deck)] else '{}'::integer[] end;
    end loop;
    if cardinality(v_deck)=0 and cardinality(v_ah)=0 then
      v_winner:='ai';v_phase:='finished';v_event:='hikari_win';v_message:='Хикари закончила карты, пока ты забирал стол. Победа за ней!';
    else
      if cardinality(v_ah)>0 then
        select x into v_attack from unnest(v_ah) x
          order by case when x/9=v_trump then 1 else 0 end,x%9 limit 1;
        v_ah:=array_remove(v_ah,v_attack);
        v_table:=jsonb_build_array(jsonb_build_object('attack',v_attack,'defense',null));
        v_defender_limit:=least(6,cardinality(v_ph));
        for v_card in
          select x from unnest(v_ah) x
          where x%9=v_attack%9
          order by case when x/9=v_trump then 1 else 0 end,x%9
          limit greatest(0,least(5,v_defender_limit-1))
        loop
          v_ah:=array_remove(v_ah,v_card);
          v_table:=v_table||jsonb_build_array(jsonb_build_object('attack',v_card,'defense',null));
        end loop;
        v_phase:='player_defend';v_player_limit:=least(6,cardinality(v_ph));v_event:='hikari_attack';v_message:='Карты забрал — но атака продолжается. Защищайся!';
      else
        v_phase:='player_attack';v_event:='player_attack';v_message:='Хикари осталась без карт. Твой ход!';
      end if;
    end if;

  elsif v_action='transfer' then
    if v_mode<>'perevodnoy' then raise exception 'Перевод доступен только в режиме «Переводной». '; end if;
    if v_phase<>'player_defend' then raise exception 'Сейчас нельзя переводить атаку.'; end if;
    if exists(select 1 from jsonb_array_elements(v_table) e where e->'defense'<>'null'::jsonb) then
      raise exception 'Перевести можно только до того, как побита первая карта.';
    end if;
    begin v_card:=(p_payload->>'card')::integer; exception when others then raise exception 'Выбери карту для перевода.'; end;
    if not (v_card=any(v_ph)) then raise exception 'Этой карты нет на руке.'; end if;
    if not exists(select 1 from jsonb_array_elements(v_table) e where (e->>'attack')::integer%9=v_card%9) then
      raise exception 'Для перевода нужна карта того же достоинства.';
    end if;
    if cardinality(v_ah)<jsonb_array_length(v_table)+1 then raise exception 'У Хикари недостаточно карт на руке, чтобы принять перевод.'; end if;
    v_ph:=array_remove(v_ph,v_card);
    v_table:=v_table||jsonb_build_array(jsonb_build_object('attack',v_card,'defense',null));
    v_defender_limit:=least(6,cardinality(v_ah));
    v_has_defense:=false;
    for v_i in 0..jsonb_array_length(v_table)-1 loop
      v_entry:=v_table->v_i;
      v_attack:=(v_entry->>'attack')::integer;
      v_cover:=null;
      select x into v_cover from unnest(v_ah) x
        where public.bc_hikari_durak_can_beat(x,v_attack,v_trump)
        order by case when x/9=v_trump then 1 else 0 end,x%9 limit 1;
      if v_cover is null then v_has_defense:=true;exit;end if;
      v_ah:=array_remove(v_ah,v_cover);
      v_table:=jsonb_set(v_table,array[v_i::text,'defense'],to_jsonb(v_cover),true);
    end loop;
    if v_has_defense then
      for v_i in 0..jsonb_array_length(v_table)-1 loop
        v_entry:=v_table->v_i;v_ah:=array_append(v_ah,(v_entry->>'attack')::integer);
        if v_entry->'defense'<>'null'::jsonb then v_ah:=array_append(v_ah,(v_entry->>'defense')::integer);end if;
      end loop;
      v_table:='[]'::jsonb;v_phase:='player_attack';
      v_event:='hikari_pickup';v_message:='Даже перевод не спас — Хикари забирает весь стол. Ты продолжаешь атаку.';
      while cardinality(v_ph)<6 and cardinality(v_deck)>0 loop
        v_ph:=array_append(v_ph,v_deck[1]);v_deck:=case when cardinality(v_deck)>1 then v_deck[2:cardinality(v_deck)] else '{}'::integer[] end;
      end loop;
      while cardinality(v_ah)<6 and cardinality(v_deck)>0 loop
        v_ah:=array_append(v_ah,v_deck[1]);v_deck:=case when cardinality(v_deck)>1 then v_deck[2:cardinality(v_deck)] else '{}'::integer[] end;
      end loop;
    else
      v_phase:='player_attack';v_event:='player_transfer';v_message:='Перевод принят! Хикари отбилась, теперь можешь подкидывать или завершить атаку.';
    end if;
  end if;

  -- Update hidden-trump visibility as soon as any trump appears on the table.
  if v_mode='potainoy' and coalesce((v_state->>'trump_hidden')::boolean,false) then
    if exists(select 1 from jsonb_array_elements(v_table) e
      where (e->>'attack')::integer/9=v_trump
         or (e->'defense'<>'null'::jsonb and (e->>'defense')::integer/9=v_trump)) then
      v_state:=jsonb_set(v_state,'{trump_hidden}','false'::jsonb,true);
    end if;
  end if;

  if v_winner is null then
    v_state:=jsonb_set(v_state,'{deck}',to_jsonb(v_deck),true);
    v_state:=jsonb_set(v_state,'{player_hand}',to_jsonb(v_ph),true);
    v_state:=jsonb_set(v_state,'{ai_hand}',to_jsonb(v_ah),true);
    v_state:=jsonb_set(v_state,'{phase}',to_jsonb(v_phase),true);
    v_state:=jsonb_set(v_state,'{table}',v_table,true);
    v_state:=jsonb_set(v_state,'{defender_limit}',to_jsonb(v_defender_limit),true);
    v_state:=jsonb_set(v_state,'{event}',to_jsonb(v_event),true);
    if v_message<>'' then v_state:=jsonb_set(v_state,'{message}',to_jsonb(v_message),true); end if;
    if v_mode='potainoy' and coalesce((v_state->>'trump_hidden')::boolean,false) then
      v_state:=jsonb_set(v_state,'{trump_hidden}','true'::jsonb,true);
    end if;
    if cardinality(v_deck)=0 and cardinality(v_ph)=0 and jsonb_array_length(v_table)=0 then
      v_winner:='player';
    elsif cardinality(v_deck)=0 and cardinality(v_ah)=0 and jsonb_array_length(v_table)=0 then
      v_winner:='ai';
    end if;
  end if;
  -- Persist the final hands, deck and table even when this action ends the match.
  -- Without this, the terminal response contains the previous turn's stale snapshot.
  if v_winner is not null then
    v_state:=jsonb_set(v_state,'{deck}',to_jsonb(v_deck),true);
    v_state:=jsonb_set(v_state,'{player_hand}',to_jsonb(v_ph),true);
    v_state:=jsonb_set(v_state,'{ai_hand}',to_jsonb(v_ah),true);
    v_state:=jsonb_set(v_state,'{table}',v_table,true);
    v_state:=jsonb_set(v_state,'{defender_limit}',to_jsonb(v_defender_limit),true);
    if v_message<>'' then v_state:=jsonb_set(v_state,'{message}',to_jsonb(v_message),true); end if;
  end if;
  if v_winner is not null then
    v_state:=jsonb_set(v_state,'{winner}',to_jsonb(v_winner),true);
    v_state:=jsonb_set(v_state,'{phase}','"finished"'::jsonb,true);
    v_state:=jsonb_set(v_state,'{event}',to_jsonb(case when v_winner='player' then 'player_win' else 'hikari_win' end),true);
  end if;

  update public.bc_hikari_durak_sessions set state=v_state,turn_count=turn_count+1,updated_at=clock_timestamp(),
    status=case when v_winner is not null then 'completed' else 'active' end,
    winner=v_winner,finished_at=case when v_winner is not null then clock_timestamp() else null end
    where id=v_session.id returning * into v_session;

  if v_winner='player' then
    v_elapsed:=greatest(0,floor(extract(epoch from(clock_timestamp()-v_session.started_at)))::integer);
    if v_elapsed<60 or v_session.turn_count<8 then
      v_reward_reason:='too_fast';
    else
      insert into public.bc_hikari_durak_daily(user_id,reward_date) values(v_user,current_date) on conflict do nothing;
      select wins into v_daily_wins from public.bc_hikari_durak_daily where user_id=v_user and reward_date=current_date for update;
      if v_daily_wins<3 then
        v_reward:=case v_daily_wins when 0 then 300 when 1 then 350 else 400 end;
        v_reward_reason:='awarded';
        update public.bc_hikari_durak_daily set wins=wins+1,rewarded_bc=rewarded_bc+v_reward
          where user_id=v_user and reward_date=current_date;
        insert into public.bc_wallets(user_id) values(v_user) on conflict do nothing;
        update public.bc_wallets set balance=balance+v_reward,lifetime_earned=lifetime_earned+v_reward,updated_at=clock_timestamp()
          where user_id=v_user returning balance into v_balance;
        insert into public.bc_coin_ledger(user_id,amount,reason,reference,idempotency_key)
          values(v_user,v_reward,'hikari_durak_win','hikari-durak:'||v_session.id::text,'hikari-durak:'||v_session.id::text)
          on conflict(user_id,idempotency_key) do nothing;
      else
        v_reward_reason:='daily_cap';
      end if;
    end if;
  end if;
  update public.bc_hikari_durak_sessions set reward_bc=v_reward,reward_reason=v_reward_reason where id=v_session.id;
  v_response:=jsonb_build_object('session_id',v_session.id,'status',v_session.status,
    'game',public.bc_hikari_durak_action_snapshot(v_state),'winner',v_winner,
    'reward_bc',v_reward,'reward_reason',v_reward_reason);
  update public.bc_hikari_durak_requests set response=v_response where user_id=v_user and request_id=p_request_id;
  return v_response;
end;
$function$;
revoke all on function public.bc_hikari_durak_action(uuid,text,jsonb,uuid) from public;

-- Railway marketplace catalog, customer reviews, owner reviews and role assignments.
create table if not exists bc_admin_roles (
  user_id uuid primary key references bc_users(id) on delete cascade,
  role text not null check (role in ('owner','admin','moderator')),
  created_at timestamptz not null default now()
);
create table if not exists bc_market_products (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(btrim(title)) between 2 and 100),
  category text not null default 'other' check (char_length(btrim(category)) between 2 and 40),
  description text not null default '' check (char_length(description) <= 3000),
  price numeric(12,2) not null check (price >= 0),
  currency text not null default 'EUR' check (currency in ('EUR','RUB','USD')),
  image_url text,
  image_path text,
  image_urls jsonb not null default '[]'::jsonb check (jsonb_typeof(image_urls)='array' and jsonb_array_length(image_urls)<=12),
  image_paths jsonb not null default '[]'::jsonb check (jsonb_typeof(image_paths)='array' and jsonb_array_length(image_paths)<=12),
  is_active boolean not null default true,
  is_featured boolean not null default false,
  sort_order integer not null default 0,
  created_by uuid not null references bc_users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists bc_market_products_public_sort_idx
  on bc_market_products(is_active,is_featured desc,sort_order,created_at desc);
create table if not exists bc_market_reviews (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references bc_users(id) on delete cascade,
  author_name text not null default 'Командир',
  body text not null check (char_length(btrim(body)) between 3 and 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(author_id)
);
create index if not exists bc_market_reviews_created_idx on bc_market_reviews(created_at asc,id asc);
create table if not exists bc_market_admin_reviews (
  id uuid primary key default gen_random_uuid(),
  author_name text not null check (char_length(btrim(author_name)) between 1 and 60),
  body text not null check (char_length(btrim(body)) between 3 and 500),
  created_at timestamptz not null default now()
);
create index if not exists bc_market_admin_reviews_created_idx on bc_market_admin_reviews(created_at asc,id asc);


-- Railway moderation, admin audit, notifications and one-time owner bootstrap.
create table if not exists bc_user_reports (
  id bigint generated always as identity primary key,
  reporter_id uuid not null references bc_users(id) on delete cascade,
  reported_id uuid not null references bc_users(id) on delete cascade,
  reason text not null check (char_length(reason) between 1 and 500),
  created_at timestamptz not null default now(),
  status text not null default 'new' check(status in ('new','reviewed','closed')),
  check (reporter_id<>reported_id)
);
create index if not exists bc_user_reports_created_idx on bc_user_reports(created_at desc);
create table if not exists bc_user_sanctions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references bc_users(id) on delete cascade,
  kind text not null check(kind in ('chat_mute','account_lock')),
  reason text not null check(char_length(reason) between 1 and 300),
  expires_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz not null default now(),
  created_by uuid references bc_users(id) on delete set null
);
create index if not exists bc_user_sanctions_active_idx on bc_user_sanctions(user_id,kind,expires_at) where revoked_at is null;
create table if not exists bc_admin_audit (
  id bigint generated always as identity primary key,
  actor_id uuid references bc_users(id) on delete set null,
  action text not null,
  target_id uuid,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create table if not exists bc_notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references bc_users(id) on delete cascade,
  title text not null check(char_length(title) between 1 and 90),
  body text not null default '' check(char_length(body)<=700),
  kind text not null default 'admin' check(kind in ('info','update','reward','admin','warning')),
  read_at timestamptz,
  created_at timestamptz not null default now(),
  created_by uuid references bc_users(id) on delete set null
);
create index if not exists bc_notifications_user_created_idx on bc_notifications(user_id,created_at desc);
create table if not exists bc_admin_bootstrap (
  id boolean primary key default true check(id=true),
  claimed_by uuid not null references bc_users(id) on delete restrict,
  claimed_at timestamptz not null default now()
);
alter table bc_user_restrictions add column if not exists expires_at timestamptz;
create or replace function public.bc_user_is_restricted(p_user_id uuid,p_restriction text)
returns boolean language sql stable security definer set search_path=''
as $$
  select exists(
    select 1 from public.bc_user_restrictions r
    where r.user_id=p_user_id and r.restriction=p_restriction and r.active
      and (r.expires_at is null or r.expires_at>now())
  ) or exists(
    select 1 from public.bc_user_sanctions s
    where s.user_id=p_user_id and s.kind=p_restriction and s.revoked_at is null
      and (s.expires_at is null or s.expires_at>now())
  );
$$;


alter table bc_wallets add column if not exists lifetime_earned bigint not null default 0;
alter table bc_wallets add column if not exists daily_earned bigint not null default 0;
alter table bc_wallets add column if not exists daily_date date;

alter table bc_wallets add column if not exists lifetime_spent bigint not null default 0;

create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;
create table if not exists bc_casino_accounts (
 user_id uuid primary key references bc_users(id) on delete cascade,
 balance bigint not null default 0 check(balance>=0),
 legacy_balance bigint not null default 0 check(legacy_balance>=0),
 daily_date date not null default current_date,
 wheel_spins integer not null default 0 check(wheel_spins between 0 and 5),
 cases_opened integer not null default 0 check(cases_opened between 0 and 3),
 total_spins bigint not null default 0 check(total_spins>=0),
 total_wheels bigint not null default 0 check(total_wheels>=0),
 total_cases bigint not null default 0 check(total_cases>=0),
 total_blackjack bigint not null default 0 check(total_blackjack>=0),
 blackjack_wins bigint not null default 0 check(blackjack_wins>=0),
 jackpots bigint not null default 0 check(jackpots>=0),
 earned bigint not null default 0 check(earned>=0),
 best_win bigint not null default 0 check(best_win>=0),
 collection text[] not null default '{}',
 collection_equipped text[] not null default '{}',
 market_owned text[] not null default '{}',
 market_equipped text[] not null default '{}',
 achievements jsonb not null default '{}'::jsonb check(jsonb_typeof(achievements)='object'),
 last_achievement text not null default '',
 blackjack jsonb not null default '{"active":false,"done":true,"bet":0,"deck":[],"player":[],"dealer":[],"result":""}'::jsonb check(jsonb_typeof(blackjack)='object'),
 last_action_at timestamptz,
 last_load_at timestamptz,
 updated_at timestamptz not null default now()
);
create table if not exists bc_casino_requests (
 user_id uuid not null references bc_users(id) on delete cascade,
 request_id uuid not null,
 action text not null,
 response jsonb,
 created_at timestamptz not null default now(),
 primary key(user_id,request_id)
);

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
create or replace function public.bc_casino_action(
  p_user_id uuid,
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
  v_user uuid := p_user_id;
  v_now timestamptz := clock_timestamp();
  v_action text := lower(trim(coalesce(p_action,'')));
  v_account public.bc_casino_accounts%rowtype;
  v_coin_account public.bc_wallets%rowtype;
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
  perform 1 from public.bc_profiles p where p.user_id=v_user for update;
  if not found then raise exception 'Профиль пользователя не найден.'; end if;
  v_now:=clock_timestamp();
  if public.bc_user_is_restricted(v_user,'account_lock') then raise exception 'Аккаунт ограничен.' using errcode='42501'; end if;
  if p_request_id is null then raise exception 'Missing casino request id'; end if;
  if p_payload is null or jsonb_typeof(p_payload)<>'object' then raise exception 'Invalid casino payload'; end if;
  if v_action not in ('load','slot','wheel','case','blackjack_deal','blackjack_hit','blackjack_stand',
                      'market_buy','market_toggle','collection_toggle','market_event') then
    raise exception 'Unknown casino action';
  end if;

  insert into public.bc_wallets(user_id) values(v_user) on conflict(user_id) do nothing;
  select * into v_coin_account from public.bc_wallets where user_id=v_user for update;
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
    if v_cases_opened>=3 then raise exception 'Дневной лимит кейсов исчерпан.'; end if;
    if v_balance<v_cost then raise exception 'Недостаточно BCoin.'; end if;

    -- Server-only random BCoin prizes. Existing cosmetic collection data is retained,
    -- but new cases no longer add to it. Odds are shown to the player before opening.
    v_random:=public.bc_casino_random();
    if v_case_type='standard' then
      if v_random<0.50 then v_payout:=0;v_chosen_rarity:='БЕЗ ВЫИГРЫША';
      elsif v_random<0.80 then v_payout:=10;v_chosen_rarity:='ОБЫЧНЫЙ';
      elsif v_random<0.95 then v_payout:=25;v_chosen_rarity:='РЕДКИЙ';
      else v_payout:=50;v_chosen_rarity:='ЭПИЧЕСКИЙ'; end if;
    elsif v_case_type='premium' then
      if v_random<0.30 then v_payout:=0;v_chosen_rarity:='БЕЗ ВЫИГРЫША';
      elsif v_random<0.70 then v_payout:=25;v_chosen_rarity:='ОБЫЧНЫЙ';
      elsif v_random<0.90 then v_payout:=50;v_chosen_rarity:='РЕДКИЙ';
      else v_payout:=125;v_chosen_rarity:='ЭПИЧЕСКИЙ'; end if;
    else
      if v_random<0.25 then v_payout:=0;v_chosen_rarity:='БЕЗ ВЫИГРЫША';
      elsif v_random<0.65 then v_payout:=50;v_chosen_rarity:='РЕДКИЙ';
      elsif v_random<0.90 then v_payout:=125;v_chosen_rarity:='ЭПИЧЕСКИЙ';
      else v_payout:=250;v_chosen_rarity:='ЛЕГЕНДАРНЫЙ'; end if;
    end if;

    v_balance:=least(9000000000000000::bigint,v_balance-v_cost+v_payout);
    v_cases_opened:=v_cases_opened+1;
    v_total_cases:=v_total_cases+1;
    v_earned:=v_earned+v_payout;
    v_best_win:=greatest(v_best_win,v_payout);
    v_result:=jsonb_build_object(
      'bcoin_reward',v_payout,'rarity',v_chosen_rarity,'case_type',v_case_type,
      'message',case when v_payout>0 then '+'||v_payout::text||' BCoin' else 'В этот раз без выигрыша' end
    );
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
    update public.bc_wallets set balance=v_balance,
      lifetime_earned=lifetime_earned+greatest(v_delta,0),
      lifetime_spent=lifetime_spent+greatest(-v_delta,0),
      daily_earned=case when daily_date=current_date then daily_earned+greatest(v_delta,0)::integer else greatest(v_delta,0)::integer end,
      daily_date=current_date,updated_at=v_now
    where user_id=v_user returning * into v_coin_account;
    insert into public.bc_coin_ledger(user_id,amount,reason,reference,idempotency_key)
    values(v_user,v_delta,'casino_'||v_action,'casino','casino:'||p_request_id::text)
    on conflict(user_id,idempotency_key) do nothing;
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
    -- Cache the final server-owned response for safe retries. Legacy season XP listeners are detached.
    select response into v_response
    from public.bc_casino_requests
    where user_id=v_user and request_id=p_request_id;
    update public.bc_casino_requests set response=null
    where user_id=v_user and created_at<clock_timestamp()-interval '7 days' and response is not null;
  end if;
  return v_response;
end;
$$;
revoke all on function public.bc_casino_action(uuid,text,jsonb,uuid) from public;


create table if not exists bc_winter_wonder_event_schedule (
 id bigint generated always as identity primary key,
 event_key text not null check(event_key in ('snowstorm','golden_minute','gift_storm')),
 title text not null,starts_at timestamptz not null,ends_at timestamptz not null,
 bonus_coins integer not null default 0 check(bonus_coins>=0),
 check(ends_at>starts_at),unique(event_key,starts_at)
);
create index if not exists bc_winter_wonder_event_schedule_active_idx on bc_winter_wonder_event_schedule(starts_at,ends_at);
create table if not exists bc_winter_wonder_box_catalog (
 box_id text primary key,title text not null,icon text not null,sort_order smallint not null unique
);
insert into bc_winter_wonder_box_catalog(box_id,title,icon,sort_order) values
 ('aurora','Коробка «Северное сияние»','🌌',1),('frost','Коробка «Ледяной кристалл»','💎',2),
 ('santa','Коробка «Мешок Санты»','🎅',3),('snow_maiden','Коробка «Снежная королева»','👑',4),
 ('golden','Коробка «Золотой час»','✨',5),('midnight','Коробка «Полночь»','🌙',6),
 ('candy','Коробка «Мятный сюрприз»','🍬',7),('reindeer','Коробка «Олений след»','🦌',8),
 ('star','Коробка «Рождественская звезда»','⭐',9),('heart','Коробка «Сердце зимы»','❤️',10)
on conflict(box_id) do nothing;
create table if not exists bc_winter_wonder_claims (
 id bigint generated always as identity primary key,
 user_id uuid not null references bc_users(id) on delete cascade,
 request_id uuid not null,rarity text not null check(rarity in ('common','rare','epic','legendary','mythic')),
 reward_code text not null,reward_title text not null,bcoin_awarded integer not null default 0 check(bcoin_awarded>=0),
 box_id text references bc_winter_wonder_box_catalog(box_id),event_key text,event_bonus integer not null default 0,
 created_at timestamptz not null default clock_timestamp(),unique(user_id,request_id)
);
create index if not exists bc_winter_wonder_claims_user_created_idx on bc_winter_wonder_claims(user_id,created_at desc);
create table if not exists bc_winter_wonder_box_collection (
 user_id uuid not null references bc_users(id) on delete cascade,
 box_id text not null references bc_winter_wonder_box_catalog(box_id),
 discovered_at timestamptz not null default clock_timestamp(),primary key(user_id,box_id)
);
create table if not exists bc_winter_wonder_completion_rewards (
 user_id uuid primary key references bc_users(id) on delete cascade,
 reward_amount integer not null default 500 check(reward_amount=500),
 awarded_at timestamptz not null default clock_timestamp(),scene_seen_at timestamptz
);
insert into bc_winter_wonder_event_schedule(event_key,title,starts_at,ends_at,bonus_coins)
select 'snowstorm','СНЕЖНАЯ БУРЯ',((d::date+time '12:00') at time zone 'UTC'),((d::date+time '12:15') at time zone 'UTC'),25
from generate_series(date '2026-12-18',date '2027-01-07',interval '1 day') d on conflict(event_key,starts_at) do nothing;
insert into bc_winter_wonder_event_schedule(event_key,title,starts_at,ends_at,bonus_coins)
select 'golden_minute','ЗОЛОТАЯ МИНУТА',((d::date+time '19:00') at time zone 'UTC'),((d::date+time '19:01') at time zone 'UTC'),100
from generate_series(date '2026-12-18',date '2027-01-07',interval '1 day') d on conflict(event_key,starts_at) do nothing;
insert into bc_winter_wonder_event_schedule(event_key,title,starts_at,ends_at,bonus_coins)
select 'gift_storm','ШТОРМ ПОДАРКОВ',((d::date+time '17:00') at time zone 'UTC'),((d::date+time '17:10') at time zone 'UTC'),75
from generate_series(date '2026-12-18',date '2027-01-07',interval '1 day') d
where extract(isodow from d)::integer in (6,7) on conflict(event_key,starts_at) do nothing;

create or replace function public.bc_winter_wonder_action(
  p_user_id uuid,
  p_action text default 'load',
  p_request_id uuid default null
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := p_user_id;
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
  v_account public.bc_wallets%rowtype;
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
  perform 1 from public.bc_profiles p where p.user_id=v_user for update;
  if not found then raise exception 'Профиль командира не найден.'; end if;
  if public.bc_user_is_restricted(v_user,'account_lock') then raise exception 'Аккаунт ограничен.' using errcode='42501'; end if;
  insert into public.bc_wallets(user_id) values(v_user) on conflict(user_id) do nothing;
  select * into v_account from public.bc_wallets where user_id=v_user for update;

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
  if v_roll<1000 then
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
  end if;

  select event_key,title,bonus_coins into v_event_key,v_event_title,v_event_bonus
  from public.bc_winter_wonder_event_schedule
  where starts_at<=clock_timestamp() and ends_at>clock_timestamp()
  order by starts_at limit 1;
  v_event_bonus:=0;
  v_coins:=v_base_coins;

  select c.box_id,c.title,c.icon into v_box_id,v_box_title,v_box_icon
  from public.bc_winter_wonder_box_catalog c
  where not exists(select 1 from public.bc_winter_wonder_box_collection u
    where u.user_id=v_user and u.box_id=c.box_id)
  order by random() limit 1;
  if v_box_id is not null then
    insert into public.bc_winter_wonder_box_collection(user_id,box_id)
    values(v_user,v_box_id) on conflict(user_id,box_id) do nothing;
  end if;

  update public.bc_wallets
    set balance=balance+v_coins,lifetime_earned=lifetime_earned+v_coins,updated_at=clock_timestamp()
    where user_id=v_user returning * into v_account;
  if v_coins>0 then
    insert into public.bc_coin_ledger(user_id,amount,reason,reference,idempotency_key)
      values(v_user,v_coins,'winter_wonder_reward','winter_wonder','winter-wonder:'||p_request_id::text)
      on conflict(user_id,idempotency_key) do nothing;
  end if;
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
create or replace function public.bc_winter_wonder_award_completion()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_total integer;
  v_inserted_user uuid;
  v_account public.bc_wallets%rowtype;
begin
  select count(*) into v_total from public.bc_winter_wonder_box_catalog;
  if (select count(*) from public.bc_winter_wonder_box_collection where user_id = new.user_id) < v_total then
    return new;
  end if;

  insert into public.bc_winter_wonder_completion_rewards(user_id, reward_amount)
  values (new.user_id, 500)
  on conflict (user_id) do nothing
  returning user_id into v_inserted_user;

  if v_inserted_user is not null then
    update public.bc_wallets
      set balance = balance + 500,
          lifetime_earned = lifetime_earned + 500,
          updated_at = clock_timestamp()
      where user_id = new.user_id
      returning * into v_account;

    if not found then
      raise exception 'Не найден счёт BCoin для награды за коллекцию.';
    end if;

    insert into public.bc_coin_ledger(user_id,amount,reason,reference,idempotency_key)
    values(new.user_id,500,'winter_wonder_completion','winter_wonder','winter-wonder-completion:'||new.user_id::text)
    on conflict(user_id,idempotency_key) do nothing;
  end if;
  return new;
end;
$$;
drop trigger if exists bc_winter_wonder_completion_award on bc_winter_wonder_box_collection;
create trigger bc_winter_wonder_completion_award after insert on bc_winter_wonder_box_collection for each row execute function public.bc_winter_wonder_award_completion();
create or replace function public.bc_winter_wonder_completion_action(
  p_user_id uuid,
  p_action text default 'load'
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := p_user_id;
  v_action text := lower(coalesce(p_action, 'load'));
  v_count integer;
  v_total integer;
  v_reward public.bc_winter_wonder_completion_rewards%rowtype;
begin
  if v_user is null then
    raise exception 'Войди в аккаунт, чтобы открыть секретный финал.' using errcode = '42501';
  end if;
  perform 1 from public.bc_profiles p where p.user_id = v_user for update;
  if not found then raise exception 'Профиль командира не найден.'; end if;
  if public.bc_user_is_restricted(v_user,'account_lock') then
    raise exception 'Аккаунт ограничен.' using errcode = '42501';
  end if;

  select count(*) into v_count
  from public.bc_winter_wonder_box_collection
  where user_id = v_user;
  select count(*) into v_total from public.bc_winter_wonder_box_catalog;

  if v_action = 'scene_seen' then
    if v_count < v_total then
      raise exception 'Секретная сцена откроется после сбора всех коробок.';
    end if;
    update public.bc_winter_wonder_completion_rewards
      set scene_seen_at = coalesce(scene_seen_at, clock_timestamp())
      where user_id = v_user;
  elsif v_action <> 'load' then
    raise exception 'Неизвестное действие финала WINTER WONDER.';
  end if;

  select * into v_reward
  from public.bc_winter_wonder_completion_rewards
  where user_id = v_user;

  return jsonb_build_object(
    'completed', v_count >= v_total,
    'boxCount', v_count,
    'boxTotal', v_total,
    'rewardClaimed', v_reward.user_id is not null,
    'rewardAmount', coalesce(v_reward.reward_amount, 500),
    'awardedAt', v_reward.awarded_at,
    'sceneSeen', v_reward.scene_seen_at is not null,
    'sceneSeenAt', v_reward.scene_seen_at
  );
end;
$$;
revoke all on function public.bc_winter_wonder_action(uuid,text,uuid) from public;
revoke all on function public.bc_winter_wonder_completion_action(uuid,text) from public;


create table if not exists bc_new_year_contest_meta (
 id boolean primary key default true check(id),starts_at timestamptz not null default clock_timestamp(),
 ends_at timestamptz not null default '2027-01-01 00:00:00+03'::timestamptz,finalized_at timestamptz,check(ends_at>starts_at)
);
insert into bc_new_year_contest_meta(id) values(true) on conflict(id) do nothing;
create table if not exists bc_new_year_contest_entries (
 id bigint generated always as identity primary key,user_id uuid not null references bc_users(id) on delete cascade,
 created_at timestamptz not null default clock_timestamp(),unique(user_id)
);
create index if not exists bc_new_year_contest_entries_created_idx on bc_new_year_contest_entries(created_at,id);
create table if not exists bc_new_year_contest_winners (
 id bigint generated always as identity primary key,entry_id bigint not null unique references bc_new_year_contest_entries(id) on delete cascade,
 place smallint not null unique check(place between 1 and 5),selected_at timestamptz not null default clock_timestamp()
);


create table if not exists bc_winter_gift_network_state (
 singleton boolean primary key default true check(singleton),event_id uuid,visitor text,starts_at timestamptz,ends_at timestamptz,
 next_drop_at timestamptz not null default (clock_timestamp()+interval '5 minutes'),updated_at timestamptz not null default clock_timestamp()
);
insert into bc_winter_gift_network_state(singleton) values(true) on conflict(singleton) do nothing;
create table if not exists bc_winter_gift_casino_runs (
 id uuid primary key default extensions.gen_random_uuid(),user_id uuid not null references bc_users(id) on delete cascade,
 gift_event_id uuid not null,stake bigint not null check(stake>0),bank numeric(30,0) not null check(bank>=0),
 rounds integer not null default 0 check(rounds>=0),status text not null default 'open' check(status in ('open','lost','cashed_out')),
 last_request_id uuid,last_response jsonb,created_at timestamptz not null default clock_timestamp(),
 updated_at timestamptz not null default clock_timestamp(),unique(user_id,gift_event_id)
);
create index if not exists bc_winter_gift_casino_user_status_idx on bc_winter_gift_casino_runs(user_id,status);

create or replace function public.bc_new_year_contest_action(p_user_id uuid,p_action text default 'load')
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := p_user_id;
  v_action text := lower(coalesce(p_action, 'load'));
  v_meta public.bc_new_year_contest_meta%rowtype;
  v_entry_id bigint;
  v_inserted integer := 0;
  v_registered bigint := 0;
  v_joined boolean := false;
  v_entries jsonb := '[]'::jsonb;
  v_winners jsonb := '[]'::jsonb;
begin
  if v_user is null then
    raise exception 'Войди или зарегистрируйся, чтобы участвовать в конкурсе.' using errcode = '42501';
  end if;
  if v_action not in ('load', 'join') then
    raise exception 'Неизвестное действие конкурса.';
  end if;

  select * into v_meta
  from public.bc_new_year_contest_meta
  where id = true;

  if not found then
    raise exception 'Настройки конкурса не найдены.';
  end if;

  -- Lock the single contest row only for joins and deadline finalization. Ordinary
  -- participant-list reads remain concurrent instead of queuing behind each other.
  if v_action = 'join' or (clock_timestamp() >= v_meta.ends_at and v_meta.finalized_at is null) then
    select * into v_meta
    from public.bc_new_year_contest_meta
    where id = true
    for update;
  end if;

  -- The draw is finalized once, on the first server request at/after the Moscow deadline.
  -- If the app is open, the client requests this action at the deadline; if it was closed,
  -- the first subsequent visit completes the same one-time server-side draw.
  if clock_timestamp() >= v_meta.ends_at and v_meta.finalized_at is null then
    insert into public.bc_new_year_contest_winners(entry_id, place)
    select ranked.id, ranked.place::smallint
    from (
      select e.id, row_number() over (order by random()) as place
      from public.bc_new_year_contest_entries e
    ) ranked
    where ranked.place <= 5
    on conflict do nothing;

    update public.bc_new_year_contest_meta
      set finalized_at = clock_timestamp()
      where id = true
      returning * into v_meta;
  end if;

  if v_action = 'join' then
    if clock_timestamp() >= v_meta.ends_at then
      raise exception 'Регистрация на конкурс уже завершена.';
    end if;
    insert into public.bc_new_year_contest_entries(user_id)
      values (v_user)
      on conflict (user_id) do nothing
      returning id into v_entry_id;
    get diagnostics v_inserted = row_count;
    v_joined := exists (
      select 1 from public.bc_new_year_contest_entries e where e.user_id = v_user
    );
  else
    v_joined := exists (
      select 1 from public.bc_new_year_contest_entries e where e.user_id = v_user
    );
  end if;

  select count(*) into v_registered from public.bc_new_year_contest_entries;

  select coalesce(jsonb_agg(
    jsonb_build_object(
      'username', coalesce(p.username, 'Командир'),
      'joinedAt', e.created_at
    ) order by e.created_at, e.id
  ), '[]'::jsonb)
  into v_entries
  from public.bc_new_year_contest_entries e
  left join public.bc_profiles p on p.user_id = e.user_id;

  select coalesce(jsonb_agg(
    jsonb_build_object(
      'place', w.place,
      'username', coalesce(p.username, 'Командир')
    ) order by w.place
  ), '[]'::jsonb)
  into v_winners
  from public.bc_new_year_contest_winners w
  join public.bc_new_year_contest_entries e on e.id = w.entry_id
  left join public.bc_profiles p on p.user_id = e.user_id;

  return jsonb_build_object(
    'ok', true,
    'joined', v_joined,
    'newlyJoined', v_inserted = 1,
    'registeredCount', v_registered,
    'displayCount', 75 + v_registered,
    'startingIndicator', 75,
    'startsAt', v_meta.starts_at,
    'endsAt', v_meta.ends_at,
    'finalized', v_meta.finalized_at is not null,
    'finalizedAt', v_meta.finalized_at,
    'entries', v_entries,
    'winners', v_winners
  );
end;
$$;
create or replace function public.bc_winter_gift_network_action(p_user_id uuid,p_action text default 'sync',p_event_id uuid default null,p_request_id uuid default null,p_run_id uuid default null)
returns jsonb language plpgsql security definer set search_path='' as $function$
declare
 v_action text:=lower(coalesce(p_action,'sync'));v_user uuid:=p_user_id;
 v_state public.bc_winter_gift_network_state%rowtype;v_roll integer;v_visitor text;
 v_claim jsonb;v_claim_row public.bc_winter_wonder_claims%rowtype;
 v_account public.bc_wallets%rowtype;v_run public.bc_winter_gift_casino_runs%rowtype;
 v_result text;v_new_bank numeric(30,0);v_amount bigint;
begin
 if v_action='sync' then
  insert into public.bc_winter_gift_network_state(singleton) values(true) on conflict(singleton) do nothing;
  select * into v_state from public.bc_winter_gift_network_state where singleton=true for update;
  if v_state.next_drop_at<=clock_timestamp() and (v_state.ends_at is null or v_state.ends_at<=clock_timestamp()) then
   v_roll:=floor(random()*100)::integer;
   v_visitor:=case when v_roll<44 then 'santa' when v_roll<88 then 'maiden' else 'courier' end;
   update public.bc_winter_gift_network_state set event_id=extensions.gen_random_uuid(),visitor=v_visitor,
    starts_at=clock_timestamp(),ends_at=clock_timestamp()+interval '60 seconds',
    next_drop_at=clock_timestamp()+interval '5 minutes',
    updated_at=clock_timestamp() where singleton=true returning * into v_state;
  end if;
  return jsonb_build_object('serverTime',clock_timestamp(),'event',
   case when v_state.ends_at>clock_timestamp() then jsonb_build_object('id',v_state.event_id,'visitor',v_state.visitor,'startsAt',v_state.starts_at,'endsAt',v_state.ends_at) else null end,
   'nextDropAt',v_state.next_drop_at);
 end if;
 if v_user is null then raise exception 'Войди в аккаунт, чтобы получить подарок и играть в зимнее казино.' using errcode='42501'; end if;
 if public.bc_user_is_restricted(v_user,'account_lock') then raise exception 'Аккаунт ограничен.' using errcode='42501'; end if;
 if v_action='claim' then
  if p_event_id is null then raise exception 'Не указан ID общего подарка.'; end if;
  select * into v_claim_row from public.bc_winter_wonder_claims where user_id=v_user and request_id=p_event_id;
  if found then v_claim:=public.bc_winter_wonder_action(v_user,'claim',p_event_id);return v_claim; end if;
  select * into v_state from public.bc_winter_gift_network_state where singleton=true;
  if v_state.event_id is distinct from p_event_id or v_state.ends_at is null or v_state.ends_at<=clock_timestamp() then
   raise exception 'Этот подарок уже улетел. Лови следующий общий дроп.';
  end if;
  v_claim:=public.bc_winter_wonder_action(v_user,'claim',p_event_id);return v_claim;
 end if;
 if v_action='casino_start' then
  if p_event_id is null then raise exception 'Не указан подарок для игры.'; end if;
  select * into v_claim_row from public.bc_winter_wonder_claims where user_id=v_user and request_id=p_event_id;
  if not found then raise exception 'Сначала получи этот подарок.'; end if;
  select * into v_run from public.bc_winter_gift_casino_runs where user_id=v_user and gift_event_id=p_event_id;
  if found then return jsonb_build_object('runId',v_run.id,'stake',v_run.stake,'bank',v_run.bank,'rounds',v_run.rounds,'status',v_run.status,'replayed',true); end if;
  perform 1 from public.bc_profiles where user_id=v_user for update;
  insert into public.bc_wallets(user_id) values(v_user) on conflict(user_id) do nothing;
  select * into v_account from public.bc_wallets where user_id=v_user for update;
  v_amount:=v_claim_row.bcoin_awarded::bigint;
  if v_amount<=0 or v_account.balance<v_amount then raise exception 'На балансе уже недостаточно BCoin для ставки из подарка.'; end if;
  update public.bc_wallets set balance=balance-v_amount,lifetime_spent=lifetime_spent+v_amount,updated_at=clock_timestamp() where user_id=v_user returning * into v_account;
  insert into public.bc_coin_ledger(user_id,amount,reason,reference,idempotency_key)
   values(v_user,-v_amount,'winter_gift_casino_stake','winter_gift_casino','winter-casino-stake:'||p_event_id::text)
   on conflict(user_id,idempotency_key) do nothing;
  insert into public.bc_winter_gift_casino_runs(user_id,gift_event_id,stake,bank) values(v_user,p_event_id,v_amount,v_amount) returning * into v_run;
  return jsonb_build_object('runId',v_run.id,'stake',v_run.stake,'bank',v_run.bank,'rounds',v_run.rounds,'status',v_run.status,'replayed',false);
 end if;
 if v_action='casino_roll' then
  if p_run_id is null or p_request_id is null then raise exception 'Не хватает данных раунда.'; end if;
  select * into v_run from public.bc_winter_gift_casino_runs where id=p_run_id and user_id=v_user for update;
  if not found then raise exception 'Раунд не найден.'; end if;
  if v_run.last_request_id=p_request_id and v_run.last_response is not null then return v_run.last_response; end if;
  if v_run.status<>'open' then raise exception 'Раунд уже завершён. Забери доступный выигрыш или начни новую игру.'; end if;
  v_roll:=floor((('x'||encode(extensions.gen_random_bytes(4),'hex'))::bit(32)::bigint)::numeric*100/4294967296)::integer;
  if v_roll<50 then v_result:='x2';v_new_bank:=v_run.bank*2;
  elsif v_roll<80 then v_result:='burn';v_new_bank:=0;
  else v_result:='x5';v_new_bank:=v_run.bank*5;end if;
  if v_new_bank>999999999999999999999999999999 then raise exception 'Достигнут технический предел банка. Забери выигрыш.';end if;
  update public.bc_winter_gift_casino_runs set bank=v_new_bank,rounds=rounds+1,status=case when v_result='burn' then 'lost' else 'open' end,
   last_request_id=p_request_id,last_response=jsonb_build_object('result',v_result,'bank',v_new_bank,'rounds',v_run.rounds+1,'status',case when v_result='burn' then 'lost' else 'open' end),
   updated_at=clock_timestamp() where id=v_run.id returning * into v_run;
  return v_run.last_response;
 end if;
 if v_action='casino_cashout' then
  if p_run_id is null then raise exception 'Не указан раунд.'; end if;
  select * into v_run from public.bc_winter_gift_casino_runs where id=p_run_id and user_id=v_user for update;
  if not found then raise exception 'Раунд не найден.'; end if;
  if v_run.status='lost' then return jsonb_build_object('status','lost','paid',0,'bank',0); end if;
  if v_run.status='cashed_out' then return jsonb_build_object('status','cashed_out','paid',v_run.bank,'bank',v_run.bank,'replayed',true); end if;
  if v_run.bank>9223372036854775807 then raise exception 'Слишком большой выигрыш для зачисления. Забери банк до продолжения.'; end if;
  v_amount:=v_run.bank::bigint;
  insert into public.bc_wallets(user_id) values(v_user) on conflict(user_id) do nothing;
  select * into v_account from public.bc_wallets where user_id=v_user for update;
  update public.bc_wallets set balance=balance+v_amount,lifetime_earned=lifetime_earned+v_amount,updated_at=clock_timestamp() where user_id=v_user returning * into v_account;
  insert into public.bc_coin_ledger(user_id,amount,reason,reference,idempotency_key)
   values(v_user,v_amount,'winter_gift_casino_payout','winter_gift_casino','winter-casino-payout:'||v_run.id::text)
   on conflict(user_id,idempotency_key) do nothing;
  update public.bc_winter_gift_casino_runs set status='cashed_out',updated_at=clock_timestamp() where id=v_run.id;
  return jsonb_build_object('status','cashed_out','paid',v_amount,'balance',v_account.balance,'rounds',v_run.rounds);
 end if;
 raise exception 'Неизвестное действие зимней сети подарков.';
end;$function$;
revoke all on function public.bc_new_year_contest_action(uuid,text) from public;
revoke all on function public.bc_winter_gift_network_action(uuid,text,uuid,uuid,uuid) from public;


-- Only Hikari appearance remains; old pet progression/XP gameplay is retired.
create table if not exists bc_pet_accounts (
 user_id uuid primary key references bc_users(id) on delete cascade,
 skin text not null default 'standard' check(skin in ('standard','carbon','frost','inferno','royal')),
 accessory text not null default 'none' check(accessory in ('none','crown','glasses','armor','santa')),
 achievements text[] not null default '{}',legacy_imported_at timestamptz,
 updated_at timestamptz not null default now()
);
create table if not exists bc_pet_requests (
 user_id uuid not null references bc_users(id) on delete cascade,request_id uuid not null,
 action text not null,response jsonb,created_at timestamptz not null default now(),
 primary key(user_id,request_id)
);

create or replace function public.bc_pet_action(
 p_user_id uuid,p_action text,p_payload jsonb default '{}'::jsonb,p_request_id uuid default null
) returns jsonb language plpgsql security definer set search_path='' as $function$
declare
 v_user uuid:=p_user_id;v_action text:=lower(trim(coalesce(p_action,'')));
 v_account public.bc_pet_accounts%rowtype;v_cached_action text;v_cached jsonb;
 v_skin text;v_accessory text;v_achievements text[];v_state jsonb;v_response jsonb;
begin
 if v_user is null then raise exception 'Нужно войти в аккаунт.' using errcode='42501';end if;
 perform 1 from public.bc_profiles p where p.user_id=v_user for update;
 if not found then raise exception 'Профиль пользователя не найден.';end if;
 if public.bc_user_is_restricted(v_user,'account_lock') then raise exception 'Аккаунт ограничен.' using errcode='42501';end if;
 if p_payload is null or jsonb_typeof(p_payload)<>'object' then raise exception 'Invalid Hikari appearance payload';end if;
 if v_action not in ('load','cosmetic_update') then raise exception 'Система питомца выведена из игры. Доступны только настройки внешнего вида Hikari.';end if;
 if v_action='cosmetic_update' and p_request_id is null then raise exception 'Missing Hikari appearance request id';end if;
 insert into public.bc_pet_accounts(user_id) values(v_user) on conflict(user_id) do nothing;
 select * into v_account from public.bc_pet_accounts where user_id=v_user for update;
 if v_action<>'load' then
  select action,response into v_cached_action,v_cached from public.bc_pet_requests where user_id=v_user and request_id=p_request_id;
  if found then
   if v_cached_action<>v_action then raise exception 'Этот идентификатор уже использован для другого действия.';end if;
   if v_cached is null then raise exception 'Этот запрос уже обработан. Обнови внешний вид Hikari.';end if;
   return v_cached;
  end if;
 end if;
 v_skin:=v_account.skin;v_accessory:=v_account.accessory;v_achievements:=v_account.achievements;
 if v_action='cosmetic_update' then
  v_skin:=coalesce(p_payload->>'skin',v_skin);if v_skin not in ('standard','carbon','frost','inferno','royal') then raise exception 'Некорректный образ Hikari.';end if;
  v_accessory:=coalesce(p_payload->>'accessory',v_accessory);if v_accessory not in ('none','crown','glasses','armor','santa') then raise exception 'Некорректный аксессуар Hikari.';end if;
  update public.bc_pet_accounts set skin=v_skin,accessory=v_accessory,updated_at=clock_timestamp() where user_id=v_user returning skin,accessory,achievements into v_skin,v_accessory,v_achievements;
 end if;
 v_state:=jsonb_build_object('skin',v_skin,'accessory',v_accessory,'achievements',to_jsonb(coalesce(v_achievements,'{}'::text[])));
 v_response:=jsonb_build_object('state',v_state,'result',jsonb_build_object('cosmeticUpdated',v_action='cosmetic_update'));
 if v_action<>'load' then
  insert into public.bc_pet_requests(user_id,request_id,action,response) values(v_user,p_request_id,v_action,v_response);
  update public.bc_pet_requests set response=null where user_id=v_user and created_at<clock_timestamp()-interval '7 days' and response is not null;
 end if;
 return v_response;
end;$function$;

create or replace function public.bc_pet_import_legacy(p_user_id uuid,p_state jsonb)
returns jsonb language plpgsql security definer set search_path='' as $function$
declare v_user uuid:=p_user_id;v_account public.bc_pet_accounts%rowtype;v_skin text;v_accessory text;
begin
 if v_user is null then raise exception 'Нужно войти в аккаунт.' using errcode='42501';end if;
 perform 1 from public.bc_profiles p where p.user_id=v_user for update;
 if not found then raise exception 'Профиль пользователя не найден.';end if;
 if public.bc_user_is_restricted(v_user,'account_lock') then raise exception 'Аккаунт ограничен.' using errcode='42501';end if;
 if p_state is null or jsonb_typeof(p_state)<>'object' or pg_column_size(p_state)>16384 then raise exception 'Некорректные данные внешнего вида Hikari.';end if;
 insert into public.bc_pet_accounts(user_id) values(v_user) on conflict(user_id) do nothing;
 select * into v_account from public.bc_pet_accounts where user_id=v_user for update;
 if v_account.legacy_imported_at is not null then return jsonb_build_object('imported',false,'reason','already_imported');end if;
 if v_account.skin<>'standard' or v_account.accessory<>'none' then
  update public.bc_pet_accounts set legacy_imported_at=clock_timestamp() where user_id=v_user;
  return jsonb_build_object('imported',false,'reason','server_progress_exists');
 end if;
 v_skin:=coalesce(p_state->>'skin','standard');v_accessory:=coalesce(p_state->>'accessory','none');
 if v_skin not in ('standard','carbon','frost','inferno','royal') then v_skin:='standard';end if;
 if v_accessory not in ('none','crown','glasses','armor','santa') then v_accessory:='none';end if;
 update public.bc_pet_accounts set skin=v_skin,accessory=v_accessory,legacy_imported_at=clock_timestamp(),updated_at=clock_timestamp() where user_id=v_user;
 return jsonb_build_object('imported',true,'state',jsonb_build_object('skin',v_skin,'accessory',v_accessory));
end;$function$;

revoke all on function public.bc_pet_action(uuid,text,jsonb,uuid) from public;
revoke all on function public.bc_pet_import_legacy(uuid,jsonb) from public;


-- Restore the pre-Railway public storefront catalog and the 17-review snapshot.
-- The old Supabase project remains untouched; imports are idempotent and owned by
-- the first Railway owner who claimed the app.
do $bc_market_restore$
declare
  v_owner uuid;
begin
  select user_id into v_owner
  from public.bc_admin_roles
  where role='owner'
  order by created_at asc
  limit 1;

  if v_owner is not null then
    insert into public.bc_market_products
      (id,title,category,description,price,currency,image_url,image_path,image_urls,image_paths,
       is_active,is_featured,sort_order,created_by,created_at,updated_at)
    select
      p.id,p.title,p.category,p.description,p.price,p.currency,
      p.image_urls->>0,null,p.image_urls,
      coalesce((select jsonb_agg('null'::jsonb) from generate_series(1,jsonb_array_length(p.image_urls))), '[]'::jsonb),
      true,p.is_featured,p.sort_order,v_owner,p.created_at,p.updated_at
    from jsonb_to_recordset($products$
    [
      {"id":"404c9457-1d09-48c4-ac52-e020203d6e79","title":"Набор гиганта","category":"digital","description":"Жирный набор для вашего аккаунта.","price":4500,"currency":"RUB","is_featured":true,"sort_order":0,"created_at":"2026-12-22T20:53:33.793565Z","updated_at":"2026-12-22T21:45:13.676Z","image_urls":["https://xqesmgtcxzafhsclwway.supabase.co/storage/v1/object/public/bc-market-images/53de3136-09b4-4756-a42c-6d8184f74882/404c9457-1d09-48c4-ac52-e020203d6e79/8320655a-2470-4e19-bbc8-cb4d9dd24559.jpg"]},
      {"id":"571249c0-f0c1-4ada-ab47-0398ded2adea","title":"Под основу жирный акк нулевка.","category":"accounts","description":"В ангаре - Т22СР, Т95Е6, Concept 1B, e50m, Chieftain Mk6, Fv217Bagder и по мелочи 8 уровни на скрине видно","price":2500,"currency":"RUB","is_featured":false,"sort_order":0,"created_at":"2026-12-22T21:44:49.06419Z","updated_at":"2026-12-22T21:44:48.762Z","image_urls":["https://xqesmgtcxzafhsclwway.supabase.co/storage/v1/object/public/bc-market-images/53de3136-09b4-4756-a42c-6d8184f74882/571249c0-f0c1-4ada-ab47-0398ded2adea/3389692a-19d6-41ed-a694-4578e82eb9de.jpg","https://xqesmgtcxzafhsclwway.supabase.co/storage/v1/object/public/bc-market-images/53de3136-09b4-4756-a42c-6d8184f74882/571249c0-f0c1-4ada-ab47-0398ded2adea/6b572236-764b-48b1-bb75-2c1269bc1374.jpg","https://xqesmgtcxzafhsclwway.supabase.co/storage/v1/object/public/bc-market-images/53de3136-09b4-4756-a42c-6d8184f74882/571249c0-f0c1-4ada-ab47-0398ded2adea/b8a3d71d-58f4-46c1-b6f5-30e352928c75.jpg","https://xqesmgtcxzafhsclwway.supabase.co/storage/v1/object/public/bc-market-images/53de3136-09b4-4756-a42c-6d8184f74882/571249c0-f0c1-4ada-ab47-0398ded2adea/07d18997-1218-4068-9662-a5f3a1b9b46c.jpg","https://xqesmgtcxzafhsclwway.supabase.co/storage/v1/object/public/bc-market-images/53de3136-09b4-4756-a42c-6d8184f74882/571249c0-f0c1-4ada-ab47-0398ded2adea/1e2875bb-ccc8-4674-b83c-6657816b49de.jpg","https://xqesmgtcxzafhsclwway.supabase.co/storage/v1/object/public/bc-market-images/53de3136-09b4-4756-a42c-6d8184f74882/571249c0-f0c1-4ada-ab47-0398ded2adea/5e1aaac8-ae5b-4037-8a96-40649cc745b1.jpg"]},
      {"id":"3155ab0b-7345-4d7a-bad0-e79e0707c3fa","title":"Жирный акк под основу нулевка.","category":"accounts","description":"В ангаре есть MBT-B очень лютый танк особенно в нубке будет сможете долбить всех кого видете. Так же уже прокачан Батчат 10 уровень. Можно еще восстановить танки. Вообщем под твинк или под основу кто начинает играть очень крутой акк.","price":800,"currency":"RUB","is_featured":false,"sort_order":0,"created_at":"2026-12-22T21:48:49.481671Z","updated_at":"2026-12-22T21:48:49.239Z","image_urls":["https://xqesmgtcxzafhsclwway.supabase.co/storage/v1/object/public/bc-market-images/53de3136-09b4-4756-a42c-6d8184f74882/3155ab0b-7345-4d7a-bad0-e79e0707c3fa/2fbfb556-a06d-4945-8ba1-18c0779d2fc6.jpg","https://xqesmgtcxzafhsclwway.supabase.co/storage/v1/object/public/bc-market-images/53de3136-09b4-4756-a42c-6d8184f74882/3155ab0b-7345-4d7a-bad0-e79e0707c3fa/a195cc39-84a6-4cd7-8d46-2c6764a2e3cc.jpg","https://xqesmgtcxzafhsclwway.supabase.co/storage/v1/object/public/bc-market-images/53de3136-09b4-4756-a42c-6d8184f74882/3155ab0b-7345-4d7a-bad0-e79e0707c3fa/a9f3682b-f1b6-4a48-a3bc-10a72f6490fc.jpg","https://xqesmgtcxzafhsclwway.supabase.co/storage/v1/object/public/bc-market-images/53de3136-09b4-4756-a42c-6d8184f74882/3155ab0b-7345-4d7a-bad0-e79e0707c3fa/dddfbf70-cf65-4dd9-a3d4-b607ff9845e7.jpg","https://xqesmgtcxzafhsclwway.supabase.co/storage/v1/object/public/bc-market-images/53de3136-09b4-4756-a42c-6d8184f74882/3155ab0b-7345-4d7a-bad0-e79e0707c3fa/8ae36221-56cb-4b2f-a2fc-3769b7c60721.jpg"]},
      {"id":"05dcac35-3c2a-4dc6-9712-82d238a6ccc6","title":"Жирнейший акк с 87.000 золота, нулевка, много синих танков.","category":"accounts","description":"Описывать не чего, акк для жесткого нагибатора кто уже готов влетать с двух ног на новом аккаунте. Смотрите на скринах что там есть","price":4300,"currency":"RUB","is_featured":true,"sort_order":0,"created_at":"2026-12-22T21:51:12.07555Z","updated_at":"2026-12-22T21:51:11.867Z","image_urls":["https://xqesmgtcxzafhsclwway.supabase.co/storage/v1/object/public/bc-market-images/53de3136-09b4-4756-a42c-6d8184f74882/05dcac35-3c2a-4dc6-9712-82d238a6ccc6/134de331-0bde-43b3-977a-fcc8d62b246c.jpg","https://xqesmgtcxzafhsclwway.supabase.co/storage/v1/object/public/bc-market-images/53de3136-09b4-4756-a42c-6d8184f74882/05dcac35-3c2a-4dc6-9712-82d238a6ccc6/845292dd-0c14-4d73-853c-1cde8828d39c.jpg","https://xqesmgtcxzafhsclwway.supabase.co/storage/v1/object/public/bc-market-images/53de3136-09b4-4756-a42c-6d8184f74882/05dcac35-3c2a-4dc6-9712-82d238a6ccc6/8d0ddd74-e090-4434-9c75-890155910a3d.jpg","https://xqesmgtcxzafhsclwway.supabase.co/storage/v1/object/public/bc-market-images/53de3136-09b4-4756-a42c-6d8184f74882/05dcac35-3c2a-4dc6-9712-82d238a6ccc6/4a47bb73-17bb-4167-a010-35cf212d6dc9.jpg","https://xqesmgtcxzafhsclwway.supabase.co/storage/v1/object/public/bc-market-images/53de3136-09b4-4756-a42c-6d8184f74882/05dcac35-3c2a-4dc6-9712-82d238a6ccc6/4e6cb5e0-e72c-42e4-8c6d-a1eb9ea7ff12.jpg"]},
      {"id":"4b61fb62-82c0-4c3d-9fa2-0c5b29c9054d","title":"Набор Авторитета","category":"digital","description":"Жирный набор для вашего аккаунта.","price":2700,"currency":"RUB","is_featured":false,"sort_order":0,"created_at":"2026-12-22T21:52:33.866541Z","updated_at":"2026-12-22T21:52:33.64Z","image_urls":["https://xqesmgtcxzafhsclwway.supabase.co/storage/v1/object/public/bc-market-images/53de3136-09b4-4756-a42c-6d8184f74882/4b61fb62-82c0-4c3d-9fa2-0c5b29c9054d/8b5a8d40-33ad-4f1a-8efc-5483fd239fd8.jpg"]},
      {"id":"d7211dc2-a737-47f4-a57b-5dd8fce555c3","title":"Набор Камикадзе","category":"digital","description":"Жирный набор на ваш аккаунт.","price":1500,"currency":"RUB","is_featured":false,"sort_order":0,"created_at":"2026-12-22T21:53:53.051117Z","updated_at":"2026-12-22T21:53:52.81Z","image_urls":["https://xqesmgtcxzafhsclwway.supabase.co/storage/v1/object/public/bc-market-images/53de3136-09b4-4756-a42c-6d8184f74882/d7211dc2-a737-47f4-a57b-5dd8fce555c3/9b904a18-1369-44bc-8d0b-f3a2f06d3668.jpg"]},
      {"id":"e1aaa31d-62a6-41d2-87a0-59a3029122e1","title":"Набор фраера","category":"digital","description":"Жирный набор на ваш аккаунт","price":1900,"currency":"RUB","is_featured":false,"sort_order":0,"created_at":"2026-12-22T21:55:31.301777Z","updated_at":"2026-12-22T21:55:31.066Z","image_urls":["https://xqesmgtcxzafhsclwway.supabase.co/storage/v1/object/public/bc-market-images/53de3136-09b4-4756-a42c-6d8184f74882/e1aaa31d-62a6-41d2-87a0-59a3029122e1/38f65d15-66ac-4f10-8ec4-9d086e4dbe6c.jpg"]}
    ]
    $products$::jsonb)
    as p(id uuid,title text,category text,description text,price numeric,currency text,is_featured boolean,sort_order integer,created_at timestamptz,updated_at timestamptz,image_urls jsonb)
    on conflict(id) do nothing;

    insert into public.bc_market_admin_reviews(id,author_name,body,created_at)
    values
      ('d7832c13-db34-4443-8ed9-213e5855c0cb','Andromeda','Взял набор все четко','2026-12-22T23:28:31.218511Z'),
      ('de4815d8-14e2-48e3-b460-526606f39cc7','Анатолий','Наткнулся на ролик в тиктоке и решил попробовать взять набор, оплатил деньги и быстро получил свой товар! благодарю вас','2026-12-23T16:30:52.34181Z'),
      ('bf08e174-edf9-4ed9-85fd-a5fe935d1a5b','Umi','Не кинули очень рад','2026-12-23T16:34:02.316543Z'),
      ('e1c4fd36-f2eb-4550-8304-e3c4540ad298','Aleksey99','не обманули все сделано быстра','2026-12-23T18:22:38.718077Z'),
      ('46733df4-4064-461d-8be6-3954261fe68d','ragehk','все хорошо, отличный продавец','2026-12-23T19:08:08.079392Z'),
      ('dbde11d4-a504-42f8-833d-2450ef56e96d','CrazzyVenom','Пришлось понервничать потому что пропал после оплаты а потом выяснилось что у него были проблемы с впн и в конечном итоге все получил и продавец извинился рекомендую','2026-12-23T19:09:24.170267Z'),
      ('791d5eca-bba6-4df3-a43a-4d777d95f2b1','Dmytsan','Доволен все хорошо и быстро. спасиб','2026-12-24T14:25:16.055836Z')
    on conflict(id) do nothing;
  end if;
end
$bc_market_restore$;


-- Daily home-screen winter tree riddles. One answer per account/question/day.
create table if not exists bc_winter_tree_riddle_answers (
 user_id uuid not null references bc_users(id) on delete cascade,
 riddle_date date not null default current_date,
 question_id text not null,
 answer_id text not null,
 correct boolean not null,
 reward_bc integer not null default 0 check(reward_bc in (0,50)),
 request_id uuid not null,
 answered_at timestamptz not null default clock_timestamp(),
 primary key(user_id,riddle_date,question_id),
 unique(user_id,request_id)
);
create index if not exists bc_winter_tree_riddle_answers_user_day_idx
 on bc_winter_tree_riddle_answers(user_id,riddle_date,answered_at desc);

create table if not exists bc_winter_tree_riddle_requests (
 user_id uuid not null references bc_users(id) on delete cascade,
 request_id uuid not null,
 response jsonb,
 created_at timestamptz not null default clock_timestamp(),
 primary key(user_id,request_id)
);

-- Server-authoritative Millionaire quiz sessions and one-time BCoin payouts.
create table if not exists bc_millionaire_sessions (
 session_id uuid primary key,
 user_id uuid not null references bc_users(id) on delete cascade,
 question_ids jsonb not null,
 current_index integer not null default 0 check(current_index between 0 and 15),
 safe_reward integer not null default 0 check(safe_reward in (0,5000,25000)),
 status text not null default 'active' check(status in ('active','won','lost','cashed_out','expired')),
 reward_bc integer not null default 0 check(reward_bc between 0 and 100000),
 hints_used jsonb not null default '[]'::jsonb,
 created_at timestamptz not null default now(),
 expires_at timestamptz not null default now()+interval '2 hours',
 finished_at timestamptz
);
create index if not exists bc_millionaire_sessions_user_created_idx on bc_millionaire_sessions(user_id,created_at desc);
