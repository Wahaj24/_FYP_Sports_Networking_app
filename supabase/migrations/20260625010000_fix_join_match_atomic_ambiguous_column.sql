-- Fix: join_match_atomic — ambiguous column reference 42702
-- Root cause: RETURNING ... INTO current_match.max_players / current_match.status
-- caused PostgreSQL error 42702 (ambiguous column) because max_players and status
-- are both columns in the `matches` table AND output columns in RETURNS TABLE(...).
--
-- Fix: Use dedicated scalar variables (v_new_current_players, v_new_max_players,
-- v_new_status) to capture RETURNING values, eliminating the ambiguity entirely.
--
-- Also adds SECURITY DEFINER to ensure the function runs with elevated privileges
-- needed to bypass RLS on matches/match_participants tables when called by invited users.
--
-- Affects flow: Invite → Accept, Re-invite → Accept, Join Request → Accept

CREATE OR REPLACE FUNCTION public.join_match_atomic(match_id_input uuid, user_id_input uuid)
 RETURNS TABLE(success boolean, message text, match_id uuid, current_players integer, max_players integer, status text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  current_match record;
  accepted_count int;
  participant record;
  -- Dedicated scalar variables to avoid RETURNING INTO ambiguity (error 42702).
  -- Using record-field targets (current_match.max_players) is ambiguous when
  -- the same names appear in the function's RETURNS TABLE column list.
  v_new_current_players integer;
  v_new_max_players integer;
  v_new_status text;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'not_authenticated';
  END IF;

  -- Lock the match row to prevent concurrent joins from exceeding capacity.
  SELECT m.id, m.host_user_id, m.current_players, m.max_players, m.status
    INTO current_match
    FROM public.matches m
    WHERE m.id = match_id_input
    FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'match_not_found';
  END IF;

  IF current_match.status NOT IN ('open', 'upcoming', 'live') THEN
    RAISE EXCEPTION 'match_not_available';
  END IF;

  -- Count actual accepted participants (source of truth, not cached current_players).
  SELECT COUNT(*) INTO accepted_count
    FROM public.match_participants mp
    WHERE mp.match_id = match_id_input AND mp.status = 'accepted';

  IF accepted_count >= current_match.max_players THEN
    RAISE EXCEPTION 'match_full';
  END IF;

  -- Check if a participant row already exists for this user (e.g. from a prior join/leave).
  SELECT mp.id, mp.status INTO participant
    FROM public.match_participants mp
    WHERE mp.match_id = match_id_input AND mp.user_id = user_id_input
    FOR UPDATE;

  IF FOUND THEN
    IF participant.status = 'accepted' THEN
      RAISE EXCEPTION 'already_joined';
    END IF;

    -- Reactivate a previously left/removed participant row.
    UPDATE public.match_participants mp
    SET status = 'accepted',
        role = 'player'
    WHERE mp.id = participant.id;
  ELSE
    -- Fresh join: insert a new participant row.
    INSERT INTO public.match_participants (
      match_id,
      user_id,
      role,
      status
    ) VALUES (
      match_id_input,
      user_id_input,
      'player',
      'accepted'
    );
  END IF;

  accepted_count := accepted_count + 1;

  -- Update match capacity and status.
  -- FIX: Use scalar variables v_new_* instead of record-field targets to avoid
  -- ambiguous column reference error (42702) between RETURNS TABLE column names
  -- and the actual columns being returned.
  UPDATE public.matches m
  SET current_players = accepted_count,
      status = CASE WHEN accepted_count >= m.max_players THEN 'full' ELSE m.status END
  WHERE m.id = match_id_input
  RETURNING m.current_players, m.max_players, m.status
    INTO v_new_current_players, v_new_max_players, v_new_status;

  RETURN QUERY SELECT
    true,
    'success'::text,
    match_id_input,
    v_new_current_players,
    v_new_max_players,
    v_new_status;

EXCEPTION WHEN unique_violation THEN
  RAISE EXCEPTION 'already_joined';
END;
$function$
;
