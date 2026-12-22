\set ON_ERROR_STOP on

DO $$
BEGIN
  IF has_function_privilege('anon','public.bc_casino_import_legacy(jsonb)','EXECUTE')
     OR has_function_privilege('anon','public.bc_steel_import_legacy(jsonb)','EXECUTE')
     OR has_function_privilege('anon','public.bc_arcade_action(text,jsonb,uuid)','EXECUTE')
     OR has_function_privilege('anon','public.bc_award_duel_rewards(uuid,uuid,uuid,uuid)','EXECUTE') THEN
    RAISE EXCEPTION 'anon can execute a legacy import or arcade RPC';
  END IF;
  IF NOT has_function_privilege('authenticated','public.bc_casino_import_legacy(jsonb)','EXECUTE')
     OR NOT has_function_privilege('authenticated','public.bc_steel_import_legacy(jsonb)','EXECUTE')
     OR NOT has_function_privilege('authenticated','public.bc_arcade_action(text,jsonb,uuid)','EXECUTE')
     OR has_function_privilege('authenticated','public.bc_award_duel_rewards(uuid,uuid,uuid,uuid)','EXECUTE')
     OR NOT has_function_privilege('service_role','public.bc_award_duel_rewards(uuid,uuid,uuid,uuid)','EXECUTE') THEN
    RAISE EXCEPTION 'authenticated cannot execute a migration RPC';
  END IF;
  IF has_table_privilege('authenticated','public.bc_arcade_accounts','SELECT')
     OR has_table_privilege('authenticated','public.bc_arcade_sessions','SELECT') THEN
    RAISE EXCEPTION 'authenticated can directly read the arcade ledger';
  END IF;
END $$;

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000003',false);
DO $$
DECLARE v_result jsonb; v_state jsonb; v_retry jsonb; v_payload jsonb;
BEGIN
  v_payload:=jsonb_build_object(
    'balance',1234,'totalSpins',8,'totalWheels',3,'totalCases',4,'totalBlackjack',2,
    'blackjackWins',1,'jackpots',1,'earned',250,'bestWin',100,
    'date',to_char(current_date,'YYYY-MM-DD'),'wheelSpins',3,'cases',2,
    'collection',jsonb_build_array('carbon','frost','invalid'),
    'collectionEquipped',jsonb_build_array('frost','invalid'),
    'marketOwned',jsonb_build_array('crimson_frame','invalid'),
    'marketEquipped',jsonb_build_array('crimson_frame','invalid'),
    'achievements',jsonb_build_object('spin1',true,'spin5',true,'fake',true)
  );
  v_result:=public.bc_casino_import_legacy(v_payload);
  IF v_result->>'imported'<>'true' THEN RAISE EXCEPTION 'casino import failed: %',v_result; END IF;
  v_state:=public.bc_casino_action('load','{}'::jsonb,'40000000-0000-0000-0000-000000000001'::uuid)->'state';
  IF (v_state->>'balance')::integer<>0 OR (v_state->>'totalSpins')::integer<>8
     OR (v_state->>'wheelSpins')::integer<>3 OR (v_state->>'cases')::integer<>2
     OR jsonb_array_length(v_state->'collection')<>2 OR jsonb_array_length(v_state->'marketOwned')<>1
     OR jsonb_array_length(v_state->'marketEquipped')<>1 OR v_state->'achievements'->>'spin1'<>'true'
     OR v_state->'achievements'->>'fake' IS NOT NULL THEN
    RAISE EXCEPTION 'casino legacy state was not safely archived: %',v_state;
  END IF;
  v_retry:=public.bc_casino_import_legacy('{"balance":9999}'::jsonb);
  IF v_retry->>'imported'<>'false' OR v_retry->>'reason'<>'already_imported' THEN RAISE EXCEPTION 'casino import was not one-time: %',v_retry; END IF;

  v_result:=public.bc_steel_import_legacy('{"credits":900,"unlocked":{"scout":true,"heavy":false},"selected":"scout","paint":"desert","unlockedPaints":{"desert":true},"bestKills":27}'::jsonb);
  IF v_result->>'imported'<>'true' THEN RAISE EXCEPTION 'Steel garage import failed: %',v_result; END IF;
  v_state:=public.bc_steel_action('load','{}'::jsonb,null)->'state';
  IF (v_state->>'balance')::integer<>0 OR v_state->'unlocked'->>'scout'<>'true'
     OR v_state->>'selected'<>'scout' OR v_state->>'paint'<>'desert' OR (v_state->>'bestKills')::integer<>27 THEN
    RAISE EXCEPTION 'Steel garage legacy state was not safely archived: %',v_state;
  END IF;
END $$;
RESET ROLE;

DO $legacy_archive_check$
BEGIN
  IF (SELECT legacy_balance FROM public.bc_casino_accounts WHERE user_id='00000000-0000-0000-0000-000000000003')<>1234
     OR (SELECT legacy_credits FROM public.bc_steel_accounts WHERE user_id='00000000-0000-0000-0000-000000000003')<>900 THEN
    RAISE EXCEPTION 'Untrusted local casino/garage balances were not preserved in archive columns';
  END IF;
END
$legacy_archive_check$;

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',false);
DO $$
DECLARE v_casino jsonb; v_steel jsonb;
BEGIN
  v_casino:=public.bc_casino_import_legacy('{"balance":9999}'::jsonb);
  v_steel:=public.bc_steel_import_legacy('{"credits":9999}'::jsonb);
  IF v_casino->>'reason'<>'server_progress_exists' OR v_steel->>'reason'<>'server_progress_exists' THEN
    RAISE EXCEPTION 'legacy import overwrote existing server-owned casino/garage state: % / %',v_casino,v_steel;
  END IF;
END $$;
RESET ROLE;

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000003',false);
DO $$
DECLARE v_start jsonb; v_retry_start jsonb; v_session uuid;
BEGIN
  v_start:=public.bc_arcade_action('start','{"game":"range"}'::jsonb,'40000000-0000-0000-0000-000000000010'::uuid);
  v_session:=(v_start->>'session_id')::uuid;
  IF v_session IS NULL THEN RAISE EXCEPTION 'arcade start did not return a server session'; END IF;
  v_retry_start:=public.bc_arcade_action('start','{"game":"range"}'::jsonb,'40000000-0000-0000-0000-000000000010'::uuid);
  IF v_retry_start->>'session_id'<>v_start->>'session_id' THEN RAISE EXCEPTION 'arcade start retry created a second session'; END IF;
  PERFORM set_config('bc.test.range_session_id',v_session::text,false);
END $$;
RESET ROLE;
UPDATE public.bc_arcade_sessions SET started_at=clock_timestamp()-interval '20 seconds'
WHERE id=current_setting('bc.test.range_session_id')::uuid;
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000003',false);
DO $$
DECLARE v_finish jsonb; v_retry jsonb; v_state jsonb; v_start jsonb; v_session uuid;
BEGIN
  v_session:=current_setting('bc.test.range_session_id')::uuid;
  v_finish:=public.bc_arcade_action('finish',jsonb_build_object('session_id',v_session),'40000000-0000-0000-0000-000000000011'::uuid);
  IF v_finish->>'confirmed'<>'true' OR (v_finish->>'reward_bc')::integer<>5 THEN RAISE EXCEPTION 'range session did not award BCoin: %',v_finish; END IF;
  v_retry:=public.bc_arcade_action('finish',jsonb_build_object('session_id',v_session),'40000000-0000-0000-0000-000000000011'::uuid);
  IF v_retry IS DISTINCT FROM v_finish THEN RAISE EXCEPTION 'arcade finish retry was not idempotent'; END IF;
  v_state:=public.bc_arcade_action('load','{}'::jsonb,null)->'state';
  IF (v_state->>'verifiedSessions')::integer<>1 OR (v_state->>'dailySessions')::integer<>1 OR v_state ? 'verifiedXp' OR v_state ? 'dailyXp' THEN RAISE EXCEPTION 'server-confirmed arcade totals are incorrect: %',v_state; END IF;
  v_start:=public.bc_arcade_action('start','{"game":"quiz"}'::jsonb,'40000000-0000-0000-0000-000000000012'::uuid);
  v_session:=(v_start->>'session_id')::uuid;
  PERFORM set_config('bc.test.quiz_session_id',v_session::text,false);
END $$;
RESET ROLE;
UPDATE public.bc_arcade_sessions SET started_at=clock_timestamp()-interval '1 second'
WHERE id=current_setting('bc.test.quiz_session_id')::uuid;
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000003',false);
DO $$
DECLARE v_finish jsonb; v_state jsonb; v_session uuid;
BEGIN
  v_session:=current_setting('bc.test.quiz_session_id')::uuid;
  v_finish:=public.bc_arcade_action('finish',jsonb_build_object('session_id',v_session),'40000000-0000-0000-0000-000000000013'::uuid);
  IF v_finish->>'confirmed'<>'false' OR v_finish->>'reason'<>'too_short' THEN RAISE EXCEPTION 'too-short arcade session was incorrectly confirmed: %',v_finish; END IF;
  v_state:=public.bc_arcade_action('load','{}'::jsonb,null)->'state';
  IF (v_state->>'verifiedSessions')::integer<>1 OR (v_state->>'dailySessions')::integer<>1 OR v_state ? 'verifiedXp' OR v_state ? 'dailyXp' THEN RAISE EXCEPTION 'unconfirmed arcade session changed verified totals: %',v_state; END IF;
END $$;
RESET ROLE;

DO $duel_runtime$
DECLARE v_room uuid; v_run uuid; v_host_balance bigint; v_guest_balance bigint; v_count integer; v_steel_count integer;
BEGIN
  INSERT INTO public.duel_rooms(code,host_id,guest_id,status,winner_id)
  VALUES('BCOINRT1','00000000-0000-0000-0000-000000000001',
         '00000000-0000-0000-0000-000000000003','finished',
         '00000000-0000-0000-0000-000000000003')
  RETURNING id INTO v_room;

  PERFORM public.bc_award_duel_rewards(
    v_room,'00000000-0000-0000-0000-000000000001',
    '00000000-0000-0000-0000-000000000003',
    '00000000-0000-0000-0000-000000000003'
  );
  -- Retry must not create another reward row or mint a second BCoin reward.
  PERFORM public.bc_award_duel_rewards(
    v_room,'00000000-0000-0000-0000-000000000001',
    '00000000-0000-0000-0000-000000000003',
    '00000000-0000-0000-0000-000000000003'
  );

  INSERT INTO public.bc_steel_runs(
    user_id,mode,map,tank_class,status,started_at,finished_at,elapsed_seconds,
    claimed_kills,validated_kills,claimed_wave,validated_wave,claimed_bosses,validated_bosses,won,xp_awarded,credits_awarded
  ) VALUES (
    '00000000-0000-0000-0000-000000000003','capture','depot','scout','finished',
    clock_timestamp()-interval '45 seconds',clock_timestamp(),45,1,1,1,1,0,0,true,0,0
  ) RETURNING id INTO v_run;
  INSERT INTO public.bc_steel_rewards(run_id,user_id,kills,wave,bosses,won)
  VALUES(v_run,'00000000-0000-0000-0000-000000000003',1,1,0,true);

  SELECT balance INTO v_host_balance FROM public.bc_coin_accounts
  WHERE user_id='00000000-0000-0000-0000-000000000001';
  SELECT balance INTO v_guest_balance FROM public.bc_coin_accounts
  WHERE user_id='00000000-0000-0000-0000-000000000003';
  SELECT count(*)::integer INTO v_count FROM public.bc_coin_ledger
  WHERE source='tank_duel' AND source_key='duel-room:'||v_room::text;
  SELECT count(*)::integer INTO v_steel_count FROM public.bc_coin_ledger
  WHERE source='steel_arena' AND source_key='steel-run:'||v_run::text;
  IF v_host_balance<>1070 OR v_guest_balance<>15 OR v_count<>2 OR v_steel_count<>1
     OR (SELECT count(*) FROM public.duel_rewards WHERE room_id=v_room AND xp_awarded<>0)<>0
     OR (SELECT xp FROM public.bc_steel_rewards WHERE run_id=v_run AND user_id='00000000-0000-0000-0000-000000000003')<>0 THEN
    RAISE EXCEPTION 'Verified Duel/Steel BCoin reward or idempotency failed: host %, guest %, duel rows %, steel rows %',
      v_host_balance,v_guest_balance,v_count,v_steel_count;
  END IF;
END
$duel_runtime$;


INSERT INTO public.bc_coin_accounts(user_id,balance) VALUES('00000000-0000-0000-0000-000000000003',1000) ON CONFLICT(user_id) DO UPDATE SET balance=excluded.balance;
UPDATE public.bc_casino_accounts SET cases_opened=0,daily_date=current_date,last_action_at=NULL WHERE user_id='00000000-0000-0000-0000-000000000003';
SELECT set_config('bc.test.casino_collection',(SELECT to_jsonb(collection)::text FROM public.bc_casino_accounts WHERE user_id='00000000-0000-0000-0000-000000000003'),false);
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000003',false);
DO $casino_bcoin_case_runtime$
DECLARE
  v_before jsonb:=current_setting('bc.test.casino_collection')::jsonb;
  v_case jsonb; v_case2 jsonb; v_case3 jsonb; v_retry jsonb;
  v_reward integer; v_reward2 integer; v_reward3 integer;
BEGIN
  v_case:=public.bc_casino_action('case',jsonb_build_object('case_type','standard'),'40000000-0000-0000-0000-000000000020'::uuid);
  v_reward:=(v_case->'result'->>'bcoin_reward')::integer;
  IF v_reward NOT IN (0,10,25,50) THEN RAISE EXCEPTION 'standard case returned an invalid BCoin prize: %',v_case; END IF;
  IF (v_case->'state'->>'balance')::integer<>975+v_reward THEN RAISE EXCEPTION 'standard case balance delta is incorrect: %',v_case; END IF;

  PERFORM pg_sleep(0.12);
  v_case2:=public.bc_casino_action('case',jsonb_build_object('case_type','premium'),'40000000-0000-0000-0000-000000000022'::uuid);
  v_reward2:=(v_case2->'result'->>'bcoin_reward')::integer;
  IF v_reward2 NOT IN (0,25,50,125) THEN RAISE EXCEPTION 'premium case returned an invalid BCoin prize: %',v_case2; END IF;
  IF (v_case2->'state'->>'balance')::integer<>925+v_reward+v_reward2 THEN RAISE EXCEPTION 'premium case balance delta is incorrect: %',v_case2; END IF;

  PERFORM pg_sleep(0.12);
  v_case3:=public.bc_casino_action('case',jsonb_build_object('case_type','legendary'),'40000000-0000-0000-0000-000000000023'::uuid);
  v_reward3:=(v_case3->'result'->>'bcoin_reward')::integer;
  IF v_reward3 NOT IN (0,50,125,250) THEN RAISE EXCEPTION 'legendary case returned an invalid BCoin prize: %',v_case3; END IF;
  IF (v_case3->'state'->>'balance')::integer<>845+v_reward+v_reward2+v_reward3 THEN RAISE EXCEPTION 'legendary case balance delta is incorrect: %',v_case3; END IF;
  IF (v_case3->'state'->>'cases')::integer<>3 THEN RAISE EXCEPTION 'daily case limit counter is incorrect: %',v_case3; END IF;
  IF NOT (v_case3->'state' ? 'collection') THEN RAISE EXCEPTION 'case response omitted archived collection state'; END IF;

  v_retry:=public.bc_casino_action('case',jsonb_build_object('case_type','legendary'),'40000000-0000-0000-0000-000000000023'::uuid);
  IF v_retry IS DISTINCT FROM v_case3 THEN RAISE EXCEPTION 'case retry was not idempotent'; END IF;
END
$casino_bcoin_case_runtime$;
RESET ROLE;
DO $casino_collection_preservation$
DECLARE v_before jsonb:=current_setting('bc.test.casino_collection')::jsonb; v_after jsonb;
BEGIN
  SELECT to_jsonb(collection) INTO v_after FROM public.bc_casino_accounts
  WHERE user_id='00000000-0000-0000-0000-000000000003';
  IF v_after IS DISTINCT FROM v_before THEN
    RAISE EXCEPTION 'new BCoin cases changed archived cosmetic collection: before %, after %',v_before,v_after;
  END IF;
END
$casino_collection_preservation$;

SELECT 'BLOODCHAOS legacy imports, BCoin-only arcade confirmation, casino BCoin case and duel reward tests passed' AS result;
