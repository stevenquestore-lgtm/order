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
  primary key(user_id,namespace),
  check (char_length(namespace) between 1 and 64)
);
create index if not exists bc_user_state_updated_idx on bc_user_state(user_id,updated_at desc);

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
  game text not null check (game in ('range','quiz','blastar','brick_blast','snappy_frog')),
  status text not null default 'active' check (status in ('active','completed','rejected','expired','abandoned')),
  started_at timestamptz not null default clock_timestamp(),
  finished_at timestamptz,
  elapsed_seconds integer not null default 0 check (elapsed_seconds >= 0),
  reward_bc integer not null default 0 check (reward_bc between 0 and 10)
);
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
