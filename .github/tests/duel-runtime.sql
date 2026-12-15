\set ON_ERROR_STOP on

-- Verify client privileges after the full duel migration chain.
DO $$
BEGIN
  IF has_table_privilege('authenticated','public.duel_rooms','UPDATE') THEN
    RAISE EXCEPTION 'authenticated still has UPDATE on duel_rooms';
  END IF;
  IF has_table_privilege('authenticated','public.duel_rooms','INSERT') THEN
    RAISE EXCEPTION 'authenticated still has INSERT on duel_rooms';
  END IF;
  IF has_function_privilege('authenticated','public.bc_add_xp(integer)','EXECUTE') THEN
    RAISE EXCEPTION 'authenticated can still execute bc_add_xp';
  END IF;
  IF NOT has_function_privilege('service_role','public.bc_add_xp(integer)','EXECUTE') THEN
    RAISE EXCEPTION 'service_role cannot execute bc_add_xp';
  END IF;
  IF NOT has_function_privilege('authenticated',
    'public.bc_duel_submit_input(uuid,bigint,integer,integer,double precision,boolean)','EXECUTE') THEN
    RAISE EXCEPTION 'authenticated cannot execute duel input RPC';
  END IF;
  IF has_function_privilege('anon',
    'public.bc_duel_submit_input(uuid,bigint,integer,integer,double precision,boolean)','EXECUTE') THEN
    RAISE EXCEPTION 'anon can execute duel input RPC';
  END IF;
  IF has_function_privilege('authenticated',
    'public.bc_award_duel_rewards(uuid,uuid,uuid,uuid)','EXECUTE') THEN
    RAISE EXCEPTION 'authenticated can execute internal duel reward RPC';
  END IF;
END $$;

-- Geometry helpers must prevent tanks crossing obstacles and bullets crossing walls.
DO $$
DECLARE v_pos jsonb;
BEGIN
  v_pos := public.bc_duel_next_position(230,110,1,0,0.2);
  IF (v_pos->>'x')::double precision <> 230 THEN
    RAISE EXCEPTION 'tank crossed the first map obstacle';
  END IF;
  IF NOT public.bc_duel_segment_hits_obstacle(200,110,350,110) THEN
    RAISE EXCEPTION 'projectile segment crossed a map obstacle';
  END IF;
  IF public.bc_duel_segment_hits_obstacle(200,200,220,200) THEN
    RAISE EXCEPTION 'clear projectile segment was incorrectly blocked';
  END IF;
END $$;

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',false);

DO $$
BEGIN
  IF public.bc_cancel_duel('10000000-0000-0000-0000-000000000002') IS NOT TRUE THEN
    RAISE EXCEPTION 'host could not cancel own empty waiting room';
  END IF;
END $$;

DO $$
DECLARE v_result jsonb; v_x double precision; v_bullets integer;
BEGIN
  v_result := public.bc_duel_submit_input(
    '10000000-0000-0000-0000-000000000001',1,1,0,0,true
  );
  v_x := (v_result #>> '{state,host,x}')::double precision;
  v_bullets := jsonb_array_length(v_result #> '{state,bullets}');
  IF v_result->>'status' <> 'playing' OR v_x <= 115 OR v_bullets <> 1 THEN
    RAISE EXCEPTION 'server-authoritative movement/fire did not behave as expected';
  END IF;
END $$;

DO $$
DECLARE v_count integer;
BEGIN
  SELECT count(*) INTO v_count FROM public.duel_authority;
  IF v_count <> 1 THEN RAISE EXCEPTION 'participant cannot read their duel state'; END IF;
END $$;

-- Accepted retries are idempotent after the request rate window.
SELECT pg_sleep(0.06);
DO $$
DECLARE v_result jsonb; v_x double precision; v_bullets integer;
BEGIN
  v_result := public.bc_duel_submit_input(
    '10000000-0000-0000-0000-000000000001',1,0,0,0,false
  );
  v_x := (v_result #>> '{state,host,x}')::double precision;
  v_bullets := jsonb_array_length(v_result #> '{state,bullets}');
  IF v_result->>'next_seq' <> '2' OR v_x <= 115 OR v_bullets <> 1 THEN
    RAISE EXCEPTION 'accepted retry was not read-only/idempotent';
  END IF;
END $$;

SELECT pg_sleep(0.06);
DO $$
BEGIN
  PERFORM public.bc_duel_submit_input(
    '10000000-0000-0000-0000-000000000001',3,0,0,0,false
  );
  RAISE EXCEPTION 'sequence gap was unexpectedly accepted';
EXCEPTION WHEN others THEN
  IF SQLERRM NOT LIKE '%Duel input sequence gap%' THEN RAISE; END IF;
END $$;

SELECT pg_sleep(0.06);
DO $$
BEGIN
  PERFORM public.bc_duel_submit_input(
    '10000000-0000-0000-0000-000000000001',2,0,0,'NaN'::double precision,false
  );
  RAISE EXCEPTION 'NaN aim was unexpectedly accepted';
EXCEPTION WHEN others THEN
  IF SQLERRM NOT LIKE '%Invalid aim angle%' THEN RAISE; END IF;
END $$;

RESET ROLE;

UPDATE public.duel_authority
SET state=jsonb_set(state,'{guest,hp}','0'::jsonb,true)
WHERE room_id='10000000-0000-0000-0000-000000000001';
SELECT pg_sleep(0.06);
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',false);
DO $$
DECLARE v_result jsonb;
BEGIN
  v_result := public.bc_duel_submit_input(
    '10000000-0000-0000-0000-000000000001',2,0,0,0,false
  );
  IF v_result->>'status' <> 'finished' THEN
    RAISE EXCEPTION 'lethal state did not finish duel';
  END IF;
END $$;
RESET ROLE;

DO $$
DECLARE v_host integer; v_guest integer; v_rewards integer;
BEGIN
  SELECT xp INTO v_host FROM public.profiles WHERE id='00000000-0000-0000-0000-000000000001';
  SELECT xp INTO v_guest FROM public.profiles WHERE id='00000000-0000-0000-0000-000000000002';
  SELECT count(*) INTO v_rewards FROM public.duel_rewards
    WHERE room_id='10000000-0000-0000-0000-000000000001';
  IF v_host<>25 OR v_guest<>10 OR v_rewards<>2 THEN
    RAISE EXCEPTION 'unexpected one-time rewards: host %, guest %, rows %',v_host,v_guest,v_rewards;
  END IF;
END $$;

-- The real moderation reward function must exclude an actively account-locked player.
INSERT INTO public.duel_rooms(id,code,host_id,guest_id,status,winner_id)
VALUES (
 '10000000-0000-0000-0000-000000000003','LOCK01',
 '00000000-0000-0000-0000-000000000001',
 '00000000-0000-0000-0000-000000000002',
 'finished','00000000-0000-0000-0000-000000000001'
);
INSERT INTO public.bc_user_sanctions(user_id,kind)
VALUES ('00000000-0000-0000-0000-000000000002','account_lock');
SELECT public.bc_award_duel_rewards(
 '10000000-0000-0000-0000-000000000003',
 '00000000-0000-0000-0000-000000000001',
 '00000000-0000-0000-0000-000000000002',
 '00000000-0000-0000-0000-000000000001'
);
DO $$
DECLARE v_host integer; v_guest integer; v_rewards integer;
BEGIN
  SELECT xp INTO v_host FROM public.profiles WHERE id='00000000-0000-0000-0000-000000000001';
  SELECT xp INTO v_guest FROM public.profiles WHERE id='00000000-0000-0000-0000-000000000002';
  SELECT count(*) INTO v_rewards FROM public.duel_rewards
    WHERE room_id='10000000-0000-0000-0000-000000000003';
  IF v_host<>50 OR v_guest<>10 OR v_rewards<>1 THEN
    RAISE EXCEPTION 'locked participant received duel reward: host %, guest %, rows %',
      v_host,v_guest,v_rewards;
  END IF;
END $$;

-- Room creation and failed room-code attempts must really increment rate limits.
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000003',false);
DO $$
DECLARE i integer;
BEGIN
  FOR i IN 1..5 LOOP
    PERFORM public.bc_create_duel_room();
  END LOOP;
END $$;
DO $$
BEGIN
  PERFORM public.bc_create_duel_room();
  RAISE EXCEPTION 'room-create rate limit was not enforced';
EXCEPTION WHEN others THEN
  IF SQLERRM NOT LIKE '%Слишком часто создаёшь комнаты%' THEN RAISE; END IF;
END $$;

DO $$
DECLARE i integer;
BEGIN
  FOR i IN 1..8 LOOP
    PERFORM public.bc_join_duel('NOTFOUND');
  END LOOP;
END $$;
DO $$
BEGIN
  PERFORM public.bc_join_duel('NOTFOUND');
  RAISE EXCEPTION 'failed room-code attempts were not rate-limited';
EXCEPTION WHEN others THEN
  IF SQLERRM NOT LIKE '%Слишком много попыток входа%' THEN RAISE; END IF;
END $$;
RESET ROLE;

SELECT 'BLOODCHAOS duel migration runtime tests passed' AS result;
