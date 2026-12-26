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
