\set ON_ERROR_STOP on

DO $$
BEGIN
  IF has_function_privilege('anon','public.bc_pet_import_legacy(jsonb)','EXECUTE') THEN
    RAISE EXCEPTION 'anon can execute the legacy pet import RPC';
  END IF;
  IF NOT has_function_privilege('authenticated','public.bc_pet_import_legacy(jsonb)','EXECUTE') THEN
    RAISE EXCEPTION 'authenticated cannot execute the legacy pet import RPC';
  END IF;
END $$;

-- User 2 has no pet account yet: the bounded one-time legacy import should succeed.
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000003',false);
DO $$
DECLARE v_import jsonb; v_state jsonb; v_retry jsonb; v_payload jsonb;
BEGIN
  v_payload:=jsonb_build_object(
    'level',12,'xp',47,'rations',88,'bond',9,'happiness',91,'energy',63,
    'plays',17,'feeds',8,'dances',3,'tricks',5,'skin','frost','accessory','glasses',
    'achievements',jsonb_build_array('first_feed','pet_friend','INVALID!'),
    'routineDate',to_char(current_date,'YYYY-MM-DD'),
    'routineActions',jsonb_build_array('feed','play'),'routineClaimed',true,
    'trainingDate',to_char(current_date,'YYYY-MM-DD'),'trainingHits',3,'trainingClaimed',true,
    'expeditionDate',to_char(current_date,'YYYY-MM-DD'),'expeditionClaimed',true
  );
  v_import:=public.bc_pet_import_legacy(v_payload);
  IF v_import->>'imported'<>'true' THEN
    RAISE EXCEPTION 'legacy pet import failed: %',v_import;
  END IF;
  v_state:=public.bc_pet_action('load','{}'::jsonb,'30000000-0000-0000-0000-000000000011'::uuid)->'state';
  IF (v_state->>'level')::integer<>12 OR (v_state->>'xp')::integer<>47
     OR (v_state->>'rations')::integer<>88 OR v_state->>'skin'<>'frost'
     OR v_state->>'accessory'<>'glasses'
     OR jsonb_array_length(v_state->'achievements')<>2
     OR v_state->>'trainingClaimed'<>'true' OR (v_state->>'trainingHits')::integer<>3
     OR v_state->>'expeditionClaimed'<>'true' THEN
    RAISE EXCEPTION 'imported pet state does not match the bounded legacy snapshot: %',v_state;
  END IF;
  v_retry:=public.bc_pet_import_legacy('{"level":50,"xp":99,"rations":9999}'::jsonb);
  IF v_retry->>'imported'<>'false' OR v_retry->>'reason'<>'already_imported' THEN
    RAISE EXCEPTION 'legacy pet import was not one-time: %',v_retry;
  END IF;
END $$;
RESET ROLE;

-- User 1 already has a server-owned training action from economy-runtime.sql.
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',false);
DO $$
DECLARE v_result jsonb;
BEGIN
  v_result:=public.bc_pet_import_legacy('{"level":40,"xp":99,"rations":9999}'::jsonb);
  IF v_result->>'imported'<>'false' OR v_result->>'reason'<>'server_progress_exists' THEN
    RAISE EXCEPTION 'legacy data overwrote or bypassed existing server progress: %',v_result;
  END IF;
END $$;
RESET ROLE;
