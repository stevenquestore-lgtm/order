\set ON_ERROR_STOP on

-- Public RPCs are authenticated-only; state tables and internal helpers stay private.
DO $$
BEGIN
  IF has_function_privilege('anon','public.bc_casino_action(text,jsonb,uuid)','EXECUTE')
     OR has_function_privilege('anon','public.bc_pet_action(text,jsonb,uuid)','EXECUTE')
     OR has_function_privilege('anon','public.bc_steel_action(text,jsonb,uuid)','EXECUTE') THEN
    RAISE EXCEPTION 'anon can execute a server-authoritative game RPC';
  END IF;
  IF NOT has_function_privilege('authenticated','public.bc_casino_action(text,jsonb,uuid)','EXECUTE')
     OR NOT has_function_privilege('authenticated','public.bc_pet_action(text,jsonb,uuid)','EXECUTE')
     OR NOT has_function_privilege('authenticated','public.bc_steel_action(text,jsonb,uuid)','EXECUTE') THEN
    RAISE EXCEPTION 'authenticated cannot execute a game RPC';
  END IF;
  IF has_function_privilege('authenticated','public.bc_casino_random()','EXECUTE')
     OR has_function_privilege('authenticated','public.bc_casino_hand_score(jsonb)','EXECUTE')
     OR has_function_privilege('authenticated','public.bc_pet_random()','EXECUTE')
     OR has_function_privilege('authenticated','public.bc_steel_rate_limit(text,integer,integer)','EXECUTE') THEN
    RAISE EXCEPTION 'authenticated can execute an internal game helper';
  END IF;
  IF has_table_privilege('authenticated','public.bc_casino_accounts','SELECT')
     OR has_table_privilege('authenticated','public.bc_pet_accounts','SELECT')
     OR has_table_privilege('authenticated','public.bc_steel_accounts','SELECT')
     OR has_table_privilege('authenticated','public.bc_steel_runs','SELECT') THEN
    RAISE EXCEPTION 'authenticated can directly read server-owned game state';
  END IF;
END $$;

-- Exercise casino deck shuffling (extensions.gen_random_bytes under an empty search_path)
-- and ensure a retried request cannot debit the wallet a second time.
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',false);
DO $$
DECLARE v_first jsonb; v_retry jsonb;
BEGIN
  v_first:=public.bc_casino_action(
    'blackjack_deal','{"bet":5}'::jsonb,
    '30000000-0000-0000-0000-000000000001'
  );
  v_retry:=public.bc_casino_action(
    'blackjack_deal','{"bet":5}'::jsonb,
    '30000000-0000-0000-0000-000000000001'
  );
  IF v_first IS DISTINCT FROM v_retry OR v_first->'state' IS NULL THEN
    RAISE EXCEPTION 'casino request retry or blackjack deck initialization failed: % / %',v_first,v_retry;
  END IF;
END $$;

-- Exercise pet randomness and make sure training start is idempotent.
DO $$
DECLARE v_first jsonb; v_retry jsonb;
BEGIN
  v_first:=public.bc_pet_action(
    'training_start','{}'::jsonb,
    '30000000-0000-0000-0000-000000000002'
  );
  v_retry:=public.bc_pet_action(
    'training_start','{}'::jsonb,
    '30000000-0000-0000-0000-000000000002'
  );
  IF v_first IS DISTINCT FROM v_retry
     OR coalesce((v_first #>> '{state,trainingActive}')::boolean,false) IS NOT TRUE THEN
    RAISE EXCEPTION 'pet training start or retry failed: % / %',v_first,v_retry;
  END IF;
END $;

SELECT pg_sleep(0.12);

-- Exercise both CASE-based cosmetic level checks on PostgreSQL, not only a SQL parser.
DO $$
DECLARE v_first jsonb; v_retry jsonb;
BEGIN
  v_first:=public.bc_pet_action(
    'cosmetic_update','{"skin":"standard","accessory":"none"}'::jsonb,
    '30000000-0000-0000-0000-000000000004'
  );
  v_retry:=public.bc_pet_action(
    'cosmetic_update','{"skin":"standard","accessory":"none"}'::jsonb,
    '30000000-0000-0000-0000-000000000004'
  );
  IF v_first IS DISTINCT FROM v_retry
     OR v_first #>> '{state,skin}'<>'standard'
     OR v_first #>> '{state,accessory}'<>'none' THEN
    RAISE EXCEPTION 'pet cosmetic level validation or retry failed: % / %',v_first,v_retry;
  END IF;
END $$;

-- Start a server-owned Steel Arena run and confirm retry returns the cached response.
DO $$
DECLARE v_first jsonb; v_retry jsonb;
BEGIN
  v_first:=public.bc_steel_action(
    'start','{}'::jsonb,
    '30000000-0000-0000-0000-000000000003'
  );
  v_retry:=public.bc_steel_action(
    'start','{}'::jsonb,
    '30000000-0000-0000-0000-000000000003'
  );
  IF v_first IS DISTINCT FROM v_retry OR v_first->'state' IS NULL THEN
    RAISE EXCEPTION 'Steel Arena run start or retry failed: % / %',v_first,v_retry;
  END IF;
END $$;
RESET ROLE;

-- Confirm each idempotency key created exactly one mutation/request row.
DO $$
BEGIN
  IF (SELECT count(*) FROM public.bc_casino_requests
      WHERE user_id='00000000-0000-0000-0000-000000000001'
        AND request_id='30000000-0000-0000-0000-000000000001')<>1 THEN
    RAISE EXCEPTION 'casino retry created duplicate request rows';
  END IF;
  IF (SELECT count(*) FROM public.bc_pet_requests
      WHERE user_id='00000000-0000-0000-0000-000000000001'
        AND request_id='30000000-0000-0000-0000-000000000002')<>1 THEN
    RAISE EXCEPTION 'pet retry created duplicate request rows';
  END IF;
  IF (SELECT count(*) FROM public.bc_steel_requests
      WHERE user_id='00000000-0000-0000-0000-000000000001'
        AND request_id='30000000-0000-0000-0000-000000000003')<>1 THEN
    RAISE EXCEPTION 'Steel Arena retry created duplicate request rows';
  END IF;
  IF (SELECT count(*) FROM public.bc_pet_requests
      WHERE user_id='00000000-0000-0000-0000-000000000001'
        AND request_id='30000000-0000-0000-0000-000000000004')<>1 THEN
    RAISE EXCEPTION 'pet cosmetic retry created duplicate request rows';
  END IF;
  IF (SELECT count(*) FROM public.bc_steel_runs
      WHERE user_id='00000000-0000-0000-0000-000000000001' AND status='active')<>1 THEN
    RAISE EXCEPTION 'Steel Arena retry created duplicate active runs';
  END IF;
END $$;

-- A locked account cannot use any of the three game RPCs.
INSERT INTO public.bc_user_sanctions(user_id,kind)
VALUES ('00000000-0000-0000-0000-000000000002','account_lock');
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000002',false);
DO $$
BEGIN
  BEGIN
    PERFORM public.bc_casino_action('load','{}'::jsonb,'40000000-0000-0000-0000-000000000001');
    RAISE EXCEPTION 'locked account loaded casino state';
  EXCEPTION WHEN others THEN
    IF SQLERRM NOT LIKE '%Аккаунт ограничен%' THEN RAISE; END IF;
  END;
  BEGIN
    PERFORM public.bc_pet_action('load','{}'::jsonb,'40000000-0000-0000-0000-000000000002');
    RAISE EXCEPTION 'locked account loaded pet state';
  EXCEPTION WHEN others THEN
    IF SQLERRM NOT LIKE '%Аккаунт ограничен%' THEN RAISE; END IF;
  END;
  BEGIN
    PERFORM public.bc_steel_action('load','{}'::jsonb,NULL);
    RAISE EXCEPTION 'locked account loaded Steel Arena state';
  EXCEPTION WHEN others THEN
    IF SQLERRM NOT LIKE '%Аккаунт ограничен%' THEN RAISE; END IF;
  END;
END $$;
RESET ROLE;

SELECT 'BLOODCHAOS casino, pet and Steel Arena runtime tests passed' AS result;
