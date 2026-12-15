-- Isolated PostgreSQL fixture for the real account/chat/moderation migration.
-- Test-only scaffolding. Never run this file against Supabase production.
CREATE EXTENSION IF NOT EXISTS pgcrypto;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='anon') THEN CREATE ROLE anon NOLOGIN; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN CREATE ROLE authenticated NOLOGIN; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='service_role') THEN CREATE ROLE service_role NOLOGIN; END IF;
END $$;

CREATE SCHEMA auth;
CREATE TABLE auth.users (
  id uuid PRIMARY KEY,
  email text,
  raw_user_meta_data jsonb NOT NULL DEFAULT '{}'::jsonb
);
CREATE FUNCTION auth.uid()
RETURNS uuid LANGUAGE sql STABLE
AS $$ SELECT nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
GRANT USAGE ON SCHEMA auth TO PUBLIC;
GRANT EXECUTE ON FUNCTION auth.uid() TO PUBLIC;
GRANT USAGE ON SCHEMA public TO anon,authenticated,service_role;

CREATE TABLE public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  username text NOT NULL UNIQUE,
  xp integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.chat_messages (
  id bigserial PRIMARY KEY,
  room_id text NOT NULL DEFAULT 'general',
  user_id uuid NOT NULL REFERENCES public.profiles(id),
  username text NOT NULL,
  content text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.direct_messages (
  id bigserial PRIMARY KEY,
  sender_id uuid NOT NULL REFERENCES public.profiles(id),
  recipient_id uuid NOT NULL REFERENCES public.profiles(id),
  content text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.user_blocks (
  blocker_id uuid NOT NULL REFERENCES public.profiles(id),
  blocked_id uuid NOT NULL REFERENCES public.profiles(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(blocker_id,blocked_id)
);
CREATE TABLE public.user_reports (
  id bigserial PRIMARY KEY,
  reporter_id uuid NOT NULL REFERENCES public.profiles(id),
  reported_id uuid NOT NULL REFERENCES public.profiles(id),
  reason text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  status text NOT NULL DEFAULT 'new'
);
CREATE TABLE public.xp_ledger (
  id bigserial PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES public.profiles(id),
  amount integer NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.duel_rooms (
  id uuid PRIMARY KEY,
  code text,
  host_id uuid NOT NULL REFERENCES auth.users(id),
  guest_id uuid REFERENCES auth.users(id),
  status text NOT NULL,
  winner_id uuid REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.duel_rewards (
  room_id uuid NOT NULL REFERENCES public.duel_rooms(id),
  user_id uuid NOT NULL REFERENCES auth.users(id),
  xp_awarded integer NOT NULL,
  PRIMARY KEY(room_id,user_id)
);
CREATE TABLE public.duel_authority (
  room_id uuid PRIMARY KEY REFERENCES public.duel_rooms(id),
  state jsonb NOT NULL DEFAULT '{}'::jsonb
);
ALTER TABLE public.duel_rooms ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.duel_authority ENABLE ROW LEVEL SECURITY;

CREATE FUNCTION public.bc_add_xp(p_amount integer)
RETURNS integer LANGUAGE sql AS $$ SELECT coalesce(p_amount,0) $$;
GRANT EXECUTE ON FUNCTION public.bc_add_xp(integer) TO PUBLIC,anon,authenticated;

INSERT INTO auth.users(id,email,raw_user_meta_data) VALUES
 ('00000000-0000-0000-0000-000000000001','owner@example.test','{"username":"OwnerOne"}'),
 ('00000000-0000-0000-0000-000000000002','admin@example.test','{"username":"AdminTwo"}'),
 ('00000000-0000-0000-0000-000000000003','moderator@example.test','{"username":"ModThree"}'),
 ('00000000-0000-0000-0000-000000000004','player@example.test','{"username":"PlayerFour"}'),
 ('00000000-0000-0000-0000-000000000005','target@example.test','{"username":"TargetFive"}'),
 ('00000000-0000-0000-0000-000000000006','locked@example.test','{"username":"LockedSix"}'),
 ('00000000-0000-0000-0000-000000000007','owner2@example.test','{"username":"OwnerSeven"}');
INSERT INTO public.profiles(id,username,xp) VALUES
 ('00000000-0000-0000-0000-000000000001','OwnerOne',0),
 ('00000000-0000-0000-0000-000000000002','AdminTwo',0),
 ('00000000-0000-0000-0000-000000000003','ModThree',0),
 ('00000000-0000-0000-0000-000000000004','PlayerFour',0),
 ('00000000-0000-0000-0000-000000000005','TargetFive',0),
 ('00000000-0000-0000-0000-000000000006','LockedSix',0),
 ('00000000-0000-0000-0000-000000000007','OwnerSeven',0);

INSERT INTO public.chat_messages(user_id,username,content)
VALUES ('00000000-0000-0000-0000-000000000004','PlayerFour','fixture chat');
INSERT INTO public.direct_messages(sender_id,recipient_id,content)
VALUES ('00000000-0000-0000-0000-000000000004',
        '00000000-0000-0000-0000-000000000005','fixture dm');
INSERT INTO public.user_reports(reporter_id,reported_id,reason)
VALUES ('00000000-0000-0000-0000-000000000004',
        '00000000-0000-0000-0000-000000000005','fixture report');
