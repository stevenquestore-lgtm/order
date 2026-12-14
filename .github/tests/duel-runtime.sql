\set ON_ERROR_STOP on

-- Verify that migration 1 actually removed client-side write privileges.
DO $$
BEGIN
  IF has_table_privilege('authenticated', 'public.duel_rooms', 'UPDATE') THEN
    RAISE EXCEPTION 'authenticated still has UPDATE on duel_rooms';
  END IF;
  IF has_function_privilege('authenticated', 'public.bc_add_xp(integer)', 'EXECUTE') THEN
    RAISE EXCEPTION 'authenticated can still execute bc_add_xp';
  END IF;
  IF NOT has_function_privilege('service_role', 'public.bc_add_xp(integer)', 'EXECUTE') THEN
    RAISE EXCEPTION 'service_role cannot execute bc_add_xp';
  END IF;
  IF NOT has_function_privilege('authenticated',
    'public.bc_duel_submit_input(uuid,bigint,integer,integer,double precision,boolean)', 'EXECUTE') THEN
    RAISE EXCEPTION 'authenticated cannot execute duel input RPC';
  END IF;
  IF has_function_privilege('anon',
    'public.bc_duel_submit_input(uuid,bigint,integer,integer,double precision,boolean)', 'EXECUTE') THEN
    RAISE EXCEPTION 'anon can execute duel input RPC';
  END IF;
END $$;

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000001', false);

DO $$
BEGIN
  IF public.bc_cancel_duel('10000000-0000-0000-0000-000000000002') IS NOT TRUE THEN
    RAISE EXCEPTION 'host could not cancel own empty waiting room';
  END IF;
END $$;

DO $$
DECLARE
  v_result jsonb;
  v_x double precision;
  v_bullet_count integer;
BEGIN
  v_result := public.bc_duel_submit_input(
    '10000000-0000-0000-0000-000000000001', 1, 1, 0, 0, true
  );
  v_x := (v_result #>> '{state,host,x}')::double precision;
  v_bullet_count := jsonb_array_length(v_result #> '{state,bullets}');
  IF v_result->>'status' <> 'playing' THEN
    RAISE EXCEPTION 'new duel did not remain playing';
  END IF;
  IF v_x <= 115 THEN
    RAISE EXCEPTION 'server did not apply bounded host movement';
  END IF;
  IF v_bullet_count <> 1 THEN
    RAISE EXCEPTION 'server did not create exactly one server-owned projectile';
  END IF;
END $$;

-- A participant can read their authoritative state; a nonparticipant cannot.
DO $$
DECLARE v_count integer;
BEGIN
  SELECT count(*) INTO v_count FROM public.duel_authority;
  IF v_count <> 1 THEN
    RAISE EXCEPTION 'participant cannot read their duel state';
  END IF;
END $$;

-- Replaying the same sequence must be rejected, not applied twice.
DO $$
BEGIN
  PERFORM public.bc_duel_submit_input(
    '10000000-0000-0000-0000-000000000001', 1, 0, 0, 0, false
  );
  RAISE EXCEPTION 'stale sequence was unexpectedly accepted';
EXCEPTION WHEN others THEN
  IF SQLERRM NOT LIKE '%Stale or replayed duel input%' THEN
    RAISE;
  END IF;
END $$;

RESET ROLE;

-- Simulate a lethal server-side state transition, then verify transactional,
-- one-time XP issuance on the next authenticated input.
UPDATE public.duel_authority
SET state = jsonb_set(state, '{guest,hp}', '0'::jsonb, true)
WHERE room_id = '10000000-0000-0000-0000-000000000001';
SELECT pg_sleep(0.06);

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000001', false);
DO $$
DECLARE v_result jsonb;
BEGIN
  v_result := public.bc_duel_submit_input(
    '10000000-0000-0000-0000-000000000001', 2, 0, 0, 0, false
  );
  IF v_result->>'status' <> 'finished' THEN
    RAISE EXCEPTION 'lethal state did not finish duel';
  END IF;
END $$;
RESET ROLE;

DO $$
DECLARE v_host_xp integer; v_guest_xp integer; v_rewards integer;
BEGIN
  SELECT xp INTO v_host_xp FROM public.profiles
    WHERE id = '00000000-0000-0000-0000-000000000001';
  SELECT xp INTO v_guest_xp FROM public.profiles
    WHERE id = '00000000-0000-0000-0000-000000000002';
  SELECT count(*) INTO v_rewards FROM public.duel_rewards
    WHERE room_id = '10000000-0000-0000-0000-000000000001';
  IF v_host_xp <> 25 OR v_guest_xp <> 10 OR v_rewards <> 2 THEN
    RAISE EXCEPTION 'unexpected one-time rewards: host %, guest %, rows %',
      v_host_xp, v_guest_xp, v_rewards;
  END IF;
END $$;

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000001', false);
SELECT public.bc_duel_submit_input(
  '10000000-0000-0000-0000-000000000001', 3, 0, 0, 0, false
);
RESET ROLE;

DO $$
DECLARE v_host_xp integer; v_guest_xp integer; v_rewards integer;
BEGIN
  SELECT xp INTO v_host_xp FROM public.profiles
    WHERE id = '00000000-0000-0000-0000-000000000001';
  SELECT xp INTO v_guest_xp FROM public.profiles
    WHERE id = '00000000-0000-0000-0000-000000000002';
  SELECT count(*) INTO v_rewards FROM public.duel_rewards
    WHERE room_id = '10000000-0000-0000-0000-000000000001';
  IF v_host_xp <> 25 OR v_guest_xp <> 10 OR v_rewards <> 2 THEN
    RAISE EXCEPTION 'finished-duel retry duplicated XP rewards';
  END IF;
END $$;

SELECT 'BLOODCHAOS duel migration runtime tests passed' AS result;
