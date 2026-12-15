\set ON_ERROR_STOP on

-- Verify only authenticated users can call the season and backup RPCs.
DO $$
BEGIN
  IF has_function_privilege('anon','public.bc_season_action(text,jsonb)','EXECUTE') THEN
    RAISE EXCEPTION 'anon can execute season RPC';
  END IF;
  IF NOT has_function_privilege('authenticated','public.bc_season_action(text,jsonb)','EXECUTE') THEN
    RAISE EXCEPTION 'authenticated cannot execute season RPC';
  END IF;
  IF has_function_privilege('anon','public.bc_merge_user_backup(jsonb,text[])','EXECUTE') THEN
    RAISE EXCEPTION 'anon can execute backup merge RPC';
  END IF;
  IF NOT has_function_privilege('authenticated','public.bc_merge_user_backup(jsonb,text[])','EXECUTE') THEN
    RAISE EXCEPTION 'authenticated cannot execute backup merge RPC';
  END IF;
  IF has_table_privilege('authenticated','public.bc_season_accounts','SELECT') THEN
    RAISE EXCEPTION 'authenticated can directly read server season table';
  END IF;
  IF has_table_privilege('authenticated','public.user_backups','INSERT')
     OR has_table_privilege('authenticated','public.user_backups','UPDATE') THEN
    RAISE EXCEPTION 'authenticated can directly write cloud backups';
  END IF;
END $$;

-- Daily login awards 35 XP once per calendar day, regardless of repeated calls.
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',false);
DO $$
DECLARE v_result jsonb;
BEGIN
  v_result:=public.bc_season_action('daily_login','{}'::jsonb);
  IF (v_result->>'xp')::integer<>35 OR (v_result->>'visits')::integer<>1 THEN
    RAISE EXCEPTION 'first daily login reward is incorrect: %',v_result;
  END IF;
END $$;
SELECT pg_sleep(0.12);
DO $$
DECLARE v_result jsonb;
BEGIN
  v_result:=public.bc_season_action('daily_login','{}'::jsonb);
  IF (v_result->>'xp')::integer<>35 OR (v_result->>'visits')::integer<>1 THEN
    RAISE EXCEPTION 'daily login was awarded more than once: %',v_result;
  END IF;
END $$;
RESET ROLE;

-- Casino request trigger advances only valid tasks and refreshes the cached balance
-- after a season token reward is unlocked.
INSERT INTO public.bc_season_accounts(user_id,xp)
VALUES ('00000000-0000-0000-0000-000000000002',199)
ON CONFLICT(user_id) DO UPDATE SET xp=excluded.xp;
SELECT set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000002',false);
INSERT INTO public.bc_casino_requests(user_id,request_id,action,response)
VALUES (
 '00000000-0000-0000-0000-000000000002',
 '20000000-0000-0000-0000-000000000001',
 'slot',
 '{"state":{"balance":100},"result":{"won":false}}'::jsonb
);
DO $$
DECLARE v_xp integer; v_balance bigint; v_response_balance bigint; v_unlocked text[];
BEGIN
  SELECT xp,unlocked INTO v_xp,v_unlocked FROM public.bc_season_accounts
  WHERE user_id='00000000-0000-0000-0000-000000000002';
  SELECT balance INTO v_balance FROM public.bc_casino_accounts
  WHERE user_id='00000000-0000-0000-0000-000000000002';
  SELECT (response #>> '{state,balance}')::bigint INTO v_response_balance
  FROM public.bc_casino_requests
  WHERE request_id='20000000-0000-0000-0000-000000000001';
  IF v_xp<>203 OR NOT (v_unlocked @> ARRAY['tokens_100'])
     OR v_balance<>200 OR v_response_balance<>200 THEN
    RAISE EXCEPTION 'season token reward/cache mismatch: xp %, wallet %, response %, unlocked %',
      v_xp,v_balance,v_response_balance,v_unlocked;
  END IF;
END $$;

-- A completed collection refund must not count as a case-opening task.
INSERT INTO public.bc_casino_requests(user_id,request_id,action,response)
VALUES (
 '00000000-0000-0000-0000-000000000001',
 '20000000-0000-0000-0000-000000000002',
 'case',
 '{"state":{"balance":100},"result":{"complete":true}}'::jsonb
);
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM public.bc_season_accounts
    WHERE user_id='00000000-0000-0000-0000-000000000001'
      AND daily_tasks ? 'case'
  ) THEN
    RAISE EXCEPTION 'completed collection refund incorrectly advanced case task';
  END IF;
END $$;

-- Cloud merge preserves unrelated keys, filters server-owned/secrets, supports
-- deletions, and increments revision only when the stored snapshot changes.
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000003',false);
DO $$
DECLARE v_result jsonb; v_revision bigint;
BEGIN
  v_result:=public.bc_merge_user_backup(
    '{"settings":"device-A","progress":"keep","bc_tank_pet_local_v1":"{\"personality\":\"brave\",\"memories\":[]}", "bc_tank_pet_v1":"forged-server-pet","bc_casino_v1":"forged","bc_supabase_config":"secret","sb-access-token":"secret"}'::jsonb,
    '{}'::text[]
  );
  IF v_result->'payload'->>'settings'<>'device-A'
     OR v_result->'payload'->>'progress'<>'keep'
     OR v_result->'payload' ? 'bc_casino_v1'
     OR v_result->'payload' ? 'bc_supabase_config'
     OR v_result->'payload' ? 'sb-access-token'
     OR v_result->'payload'->>'bc_tank_pet_local_v1' IS DISTINCT FROM '{"personality":"brave","memories":[]}'
     OR v_result->'payload' ? 'bc_tank_pet_v1' THEN
    RAISE EXCEPTION 'backup merge did not preserve/filter keys: %',v_result;
  END IF;
  v_revision:=(v_result->>'revision')::bigint;

  v_result:=public.bc_merge_user_backup(
    '{"settings":"device-B","new-key":"value"}'::jsonb,
    ARRAY['progress']::text[]
  );
  IF v_result->'payload'->>'settings'<>'device-B'
     OR v_result->'payload'->>'new-key'<>'value'
     OR v_result->'payload' ? 'progress'
     OR (v_result->>'revision')::bigint<>v_revision+1 THEN
    RAISE EXCEPTION 'backup delta merge/deletion failed: %',v_result;
  END IF;

  v_revision:=(v_result->>'revision')::bigint;
  v_result:=public.bc_merge_user_backup('{}'::jsonb,'{}'::text[]);
  IF (v_result->>'revision')::bigint<>v_revision THEN
    RAISE EXCEPTION 'no-op backup merge changed revision: %',v_result;
  END IF;
END $$;

DO $$
BEGIN
  PERFORM public.bc_merge_user_backup('{"invalid":7}'::jsonb,'{}'::text[]);
  RAISE EXCEPTION 'non-string backup value was accepted';
EXCEPTION WHEN others THEN
  IF SQLERRM NOT LIKE '%Значения облачного сохранения должны быть строками%' THEN RAISE; END IF;
END $$;
RESET ROLE;

-- Account sanctions must block both season and cloud-backup actions.
INSERT INTO public.bc_user_sanctions(user_id,kind)
VALUES ('00000000-0000-0000-0000-000000000002','account_lock');
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000002',false);
DO $$
BEGIN
  PERFORM public.bc_season_action('load','{}'::jsonb);
  RAISE EXCEPTION 'restricted account loaded season state';
EXCEPTION WHEN others THEN
  IF SQLERRM NOT LIKE '%Аккаунт ограничен%' THEN RAISE; END IF;
END $$;
DO $$
BEGIN
  PERFORM public.bc_merge_user_backup('{"blocked":"no"}'::jsonb,'{}'::text[]);
  RAISE EXCEPTION 'restricted account merged cloud backup';
EXCEPTION WHEN others THEN
  IF SQLERRM NOT LIKE '%Аккаунт ограничен%' THEN RAISE; END IF;
END $$;
RESET ROLE;

-- 30-level LAST BLOOD pass unlocks every reward exactly once at the final threshold.
INSERT INTO public.bc_casino_accounts(user_id,balance)
VALUES ('00000000-0000-0000-0000-000000000003',0)
ON CONFLICT(user_id) DO UPDATE SET balance=0;
INSERT INTO public.bc_season_accounts(user_id,xp)
VALUES ('00000000-0000-0000-0000-000000000003',2250)
ON CONFLICT(user_id) DO UPDATE SET xp=excluded.xp,unlocked='{}'::text[];
SELECT public.bc_season_unlock_rewards('00000000-0000-0000-0000-000000000003'::uuid);
-- A retry must not grant the same token rewards twice.
SELECT public.bc_season_unlock_rewards('00000000-0000-0000-0000-000000000003'::uuid);
DO $$
DECLARE v_count integer; v_unlocked text[]; v_balance bigint;
BEGIN
  SELECT cardinality(unlocked),unlocked INTO v_count,v_unlocked
  FROM public.bc_season_accounts WHERE user_id='00000000-0000-0000-0000-000000000003';
  SELECT balance INTO v_balance FROM public.bc_casino_accounts
  WHERE user_id='00000000-0000-0000-0000-000000000003';
  IF v_count<>30 OR NOT (v_unlocked @> ARRAY['frost_warden','obsidian_frame','aurora_bg','mythic_red_frame','eternal_blood_set']) THEN
    RAISE EXCEPTION '30-level season pass reward set is incomplete: count %, unlocked %',v_count,v_unlocked;
  END IF;
  IF v_balance<>2500 THEN
    RAISE EXCEPTION '30-level season token bonuses mismatch: %',v_balance;
  END IF;
END $$;

-- CI: exercise the expanded 30-level season reward ladder and idempotent token grants.

SELECT 'BLOODCHAOS season, backup and 30-level pass runtime tests passed' AS result;

-- Runtime validation trigger for the expanded reward ladder.
