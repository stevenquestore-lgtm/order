\set ON_ERROR_STOP on

DO $roles$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='anon') THEN CREATE ROLE anon NOLOGIN; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN CREATE ROLE authenticated NOLOGIN; END IF;
END
$roles$;

CREATE SCHEMA auth;
CREATE FUNCTION auth.uid()
RETURNS uuid LANGUAGE sql STABLE
AS $uid$ SELECT nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $uid$;
GRANT USAGE ON SCHEMA auth TO PUBLIC;
GRANT EXECUTE ON FUNCTION auth.uid() TO PUBLIC;

CREATE TABLE public.profiles(
  id uuid PRIMARY KEY,
  username text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  xp integer NOT NULL DEFAULT 0
);
CREATE TABLE public.bc_arcade_sessions(
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL,
  status text NOT NULL,
  finished_at timestamptz
);
CREATE TABLE public.duel_rooms(
  id uuid PRIMARY KEY,
  status text NOT NULL,
  winner_id uuid
);
CREATE TABLE public.duel_rewards(
  room_id uuid NOT NULL,
  user_id uuid NOT NULL
);
CREATE TABLE public.bc_steel_runs(
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL,
  status text NOT NULL,
  elapsed_seconds integer NOT NULL,
  mode text NOT NULL
);
CREATE TABLE public.bc_steel_rewards(
  run_id uuid NOT NULL,
  user_id uuid NOT NULL
);
CREATE TABLE public.bc_commander_achievement_unlocks(
  user_id uuid NOT NULL,
  achievement_id text NOT NULL,
  unlocked_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY(user_id,achievement_id)
);
CREATE FUNCTION public.bc_user_is_restricted(p_kind text)
RETURNS boolean LANGUAGE sql STABLE
AS $restricted$ SELECT false $restricted$;

INSERT INTO public.profiles(id,username,xp) VALUES
 ('00000000-0000-0000-0000-000000000001','CommanderTest',0),
 ('00000000-0000-0000-0000-000000000002','SecondTest',1300);
INSERT INTO public.bc_arcade_sessions(id,user_id,status,finished_at) VALUES
 ('10000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000001','completed',now()),
 ('10000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-000000000001','completed',now());
INSERT INTO public.duel_rooms(id,status,winner_id) VALUES
 ('20000000-0000-0000-0000-000000000001','finished','00000000-0000-0000-0000-000000000001');
INSERT INTO public.duel_rewards(room_id,user_id) VALUES
 ('20000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000001');
INSERT INTO public.bc_steel_runs(id,user_id,status,elapsed_seconds,mode) VALUES
 ('30000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000001','finished',90,'capture');
INSERT INTO public.bc_steel_rewards(run_id,user_id) VALUES
 ('30000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000001');

\i bloodchaos-ban/supabase/migrations/20261220120000_bc_commander_rating_replaces_xp.sql

DO $privileges$
BEGIN
  IF has_function_privilege('anon','public.bc_commander_progress_action(text)','EXECUTE') THEN
    RAISE EXCEPTION 'anon can execute Commander rating RPC';
  END IF;
  IF NOT has_function_privilege('authenticated','public.bc_commander_progress_action(text)','EXECUTE') THEN
    RAISE EXCEPTION 'authenticated cannot execute Commander rating RPC';
  END IF;
  IF has_table_privilege('authenticated','public.bc_commander_achievement_unlocks','SELECT') THEN
    RAISE EXCEPTION 'authenticated can directly read achievement unlocks';
  END IF;
END
$privileges$;

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',false);
DO $test$
DECLARE v_result jsonb;
BEGIN
  v_result:=public.bc_commander_progress_action('load');
  IF (v_result->>'rating')::integer<>80
     OR (v_result->>'rank')::integer<>1
     OR (v_result->>'nextRating')::integer<>100
     OR v_result #>> '{stats,arcade}'<>'2'
     OR v_result #>> '{stats,duelWins}'<>'1'
     OR v_result #>> '{stats,steel}'<>'1'
     OR v_result ? 'xp'
     OR (v_result->'stats') ? 'xp' THEN
    RAISE EXCEPTION 'Commander rating calculation is incorrect or leaks XP: %',v_result;
  END IF;
  IF NOT ((v_result->'achievements') @> '[{"id":"first_duel","unlocked":true}]'::jsonb) THEN
    RAISE EXCEPTION 'Verified duel did not unlock the first-duel achievement: %',v_result->'achievements';
  END IF;
END
$test$;
RESET ROLE;

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000002',false);
DO $legacy_rank$
DECLARE v_result jsonb;
BEGIN
  v_result:=public.bc_commander_progress_action('load');
  IF (v_result->>'rating')::integer<>1300 OR (v_result->>'rank')::integer<>6 THEN
    RAISE EXCEPTION 'Legacy Commander rank was not preserved: %',v_result;
  END IF;
  IF NOT ((v_result->'leaderboard') @> '[{"username":"SecondTest","rating":1300,"rank":6}]'::jsonb) THEN
    RAISE EXCEPTION 'Commander leaderboard does not use the preserved rating: %',v_result->'leaderboard';
  END IF;
END
$legacy_rank$;
RESET ROLE;

SELECT 'Commander rating runtime, legacy rank preservation and authenticated-only RPC checks passed.' AS result;
