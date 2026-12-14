-- Test-only stand-ins for functions supplied by later application migrations.
-- They let this isolated duel test exercise the 16:00/17:00 migrations without
-- pretending to validate the unrelated moderation migration itself.
CREATE OR REPLACE FUNCTION public.bc_award_duel_rewards(
  p_room_id uuid, p_host_id uuid, p_guest_id uuid, p_winner_id uuid
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF p_room_id IS NULL OR p_host_id IS NULL OR p_guest_id IS NULL
     OR p_host_id = p_guest_id
     OR (p_winner_id IS NOT NULL AND p_winner_id NOT IN (p_host_id,p_guest_id)) THEN
    RAISE EXCEPTION 'Invalid duel reward participants';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.duel_rooms r
    WHERE r.id=p_room_id AND r.host_id=p_host_id AND r.guest_id=p_guest_id
      AND r.status='finished' AND r.winner_id IS NOT DISTINCT FROM p_winner_id
  ) THEN
    RAISE EXCEPTION 'Duel reward participants do not match the room';
  END IF;
  WITH participants(user_id,xp_awarded) AS (
    VALUES
      (p_host_id, CASE WHEN p_winner_id=p_host_id THEN 25 ELSE 10 END),
      (p_guest_id, CASE WHEN p_winner_id=p_guest_id THEN 25 ELSE 10 END)
  ),
  inserted_rewards AS (
    INSERT INTO public.duel_rewards(room_id,user_id,xp_awarded)
    SELECT p_room_id,user_id,xp_awarded FROM participants
    ON CONFLICT(room_id,user_id) DO NOTHING
    RETURNING user_id,xp_awarded
  )
  UPDATE public.profiles p
  SET xp=coalesce(p.xp,0)+r.xp_awarded
  FROM inserted_rewards r
  WHERE p.id=r.user_id;
END;
$$;
REVOKE ALL ON FUNCTION public.bc_award_duel_rewards(uuid,uuid,uuid,uuid) FROM PUBLIC,anon,authenticated;
