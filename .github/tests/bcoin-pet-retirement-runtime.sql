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

CREATE TABLE public.profiles(id uuid PRIMARY KEY);
CREATE TABLE public.bc_pet_accounts(
  user_id uuid PRIMARY KEY,
  level integer NOT NULL DEFAULT 1,
  xp integer NOT NULL DEFAULT 0,
  rations integer NOT NULL DEFAULT 25,
  bond integer NOT NULL DEFAULT 0,
  happiness integer NOT NULL DEFAULT 82,
  energy integer NOT NULL DEFAULT 100,
  skin text NOT NULL DEFAULT 'standard',
  accessory text NOT NULL DEFAULT 'none',
  achievements text[] NOT NULL DEFAULT '{}',
  legacy_imported_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE TABLE public.bc_pet_requests(
  user_id uuid NOT NULL,
  request_id uuid NOT NULL,
  action text NOT NULL,
  response jsonb,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY(user_id,request_id)
);
CREATE FUNCTION public.bc_user_is_restricted(p_kind text)
RETURNS boolean LANGUAGE sql STABLE
AS $restricted$ SELECT false $restricted$;

INSERT INTO public.profiles(id) VALUES
 ('00000000-0000-0000-0000-000000000001');
INSERT INTO public.bc_pet_accounts(user_id,level,xp,rations,bond,happiness,energy,skin,accessory,achievements)
VALUES
 ('00000000-0000-0000-0000-000000000001',12,47,88,9,91,63,'frost','glasses',ARRAY['first','friend']);

\i bloodchaos-ban/supabase/migrations/20261220142000_bc_retire_pet_progression_keep_hikari_appearance.sql

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',false);

DO $test$
DECLARE v_load jsonb; v_update jsonb; v_retry jsonb;
BEGIN
  v_load:=public.bc_pet_action('load','{}'::jsonb,NULL);
  IF v_load #>> '{state,skin}'<>'frost'
     OR v_load #>> '{state,accessory}'<>'glasses'
     OR v_load ? 'xp'
     OR (v_load->'state') ? 'xp'
     OR (v_load->'result') ? 'xpGain' THEN
    RAISE EXCEPTION 'Hikari appearance snapshot is incorrect or exposes XP: %',v_load;
  END IF;

  v_update:=public.bc_pet_action(
    'cosmetic_update',
    '{"skin":"royal","accessory":"crown"}'::jsonb,
    '30000000-0000-0000-0000-000000000001'::uuid
  );
  v_retry:=public.bc_pet_action(
    'cosmetic_update',
    '{"skin":"royal","accessory":"crown"}'::jsonb,
    '30000000-0000-0000-0000-000000000001'::uuid
  );
  IF v_update IS DISTINCT FROM v_retry
     OR v_update #>> '{state,skin}'<>'royal'
     OR v_update #>> '{state,accessory}'<>'crown' THEN
    RAISE EXCEPTION 'Hikari cosmetic update or idempotent retry failed: % / %',v_update,v_retry;
  END IF;

  BEGIN
    PERFORM public.bc_pet_action(
      'feed','{}'::jsonb,
      '30000000-0000-0000-0000-000000000002'::uuid
    );
    RAISE EXCEPTION 'Retired pet feed action was accepted';
  EXCEPTION WHEN others THEN
    IF SQLERRM NOT LIKE '%Система питомца выведена из игры%' THEN RAISE; END IF;
  END;

  BEGIN
    PERFORM public.bc_pet_action(
      'training_start','{}'::jsonb,
      '30000000-0000-0000-0000-000000000003'::uuid
    );
    RAISE EXCEPTION 'Retired pet training action was accepted';
  EXCEPTION WHEN others THEN
    IF SQLERRM NOT LIKE '%Система питомца выведена из игры%' THEN RAISE; END IF;
  END;
END
$test$;

RESET ROLE;

INSERT INTO public.profiles(id) VALUES ('00000000-0000-0000-0000-000000000002');

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000002',false);
DO $appearance_import$
DECLARE v_result jsonb;
BEGIN
  v_result:=public.bc_pet_import_legacy(
    '{"skin":"royal","accessory":"crown","level":50,"xp":999999,"rations":0,"bond":999,"happiness":0,"energy":0,"achievements":["level50"]}'::jsonb
  );
  IF v_result->>'imported'<>'true'
     OR v_result #>> '{state,skin}'<>'royal'
     OR v_result #>> '{state,accessory}'<>'crown'
     OR (v_result->'state') ? 'xp' OR v_result ? 'xp' THEN
    RAISE EXCEPTION 'Legacy Hikari import did not return appearance-only state: %',v_result;
  END IF;
END
$appearance_import$;
RESET ROLE;

DO $appearance_archive$
DECLARE v_row public.bc_pet_accounts%rowtype;
BEGIN
  SELECT * INTO v_row FROM public.bc_pet_accounts
  WHERE user_id='00000000-0000-0000-0000-000000000002';
  IF v_row.skin<>'royal' OR v_row.accessory<>'crown'
     OR v_row.level<>1 OR v_row.xp<>0 OR v_row.rations<>25
     OR v_row.bond<>0 OR v_row.happiness<>82 OR v_row.energy<>100
     OR cardinality(v_row.achievements)<>0 THEN
    RAISE EXCEPTION 'Legacy Hikari import changed more than appearance: %',row_to_json(v_row);
  END IF;
END
$appearance_archive$;

DO $archive$
DECLARE v_row public.bc_pet_accounts%rowtype;
BEGIN
  SELECT * INTO v_row FROM public.bc_pet_accounts
  WHERE user_id='00000000-0000-0000-0000-000000000001';
  IF v_row.level<>12 OR v_row.xp<>47 OR v_row.rations<>88
     OR v_row.bond<>9 OR v_row.happiness<>91 OR v_row.energy<>63 THEN
    RAISE EXCEPTION 'Archived legacy pet progress was modified: %',row_to_json(v_row);
  END IF;
END
$archive$;

DO $security$
BEGIN
  IF has_function_privilege('anon','public.bc_pet_action(text,jsonb,uuid)','EXECUTE') THEN
    RAISE EXCEPTION 'anon can execute Hikari appearance RPC';
  END IF;
  IF NOT has_function_privilege('authenticated','public.bc_pet_action(text,jsonb,uuid)','EXECUTE') THEN
    RAISE EXCEPTION 'authenticated cannot execute Hikari appearance RPC';
  END IF;
  IF has_table_privilege('authenticated','public.bc_pet_accounts','SELECT') THEN
    RAISE EXCEPTION 'authenticated can directly read archived companion state';
  END IF;
  IF has_function_privilege('anon','public.bc_pet_import_legacy(jsonb)','EXECUTE')
     OR NOT has_function_privilege('authenticated','public.bc_pet_import_legacy(jsonb)','EXECUTE') THEN
    RAISE EXCEPTION 'Hikari appearance-only importer permissions are incorrect';
  END IF;
END
$security$;

SELECT 'Hikari appearance retained; legacy pet gameplay retired; XP/archive state preserved.' AS result;
