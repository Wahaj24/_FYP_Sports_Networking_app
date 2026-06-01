-- Add atomic join guard for match capacity and participant uniqueness
-- Created: 2026-05-25

CREATE UNIQUE INDEX IF NOT EXISTS idx_match_participants_match_user_unique
  ON public.match_participants (match_id, user_id);

CREATE OR REPLACE FUNCTION public.join_match_atomic(match_id_input uuid, user_id_input uuid)
RETURNS TABLE (
  success boolean,
  message text,
  match_id uuid,
  current_players int,
  max_players int,
  status text
)
LANGUAGE plpgsql
AS $$
DECLARE
  current_match record;
  accepted_count int;
  participant record;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'not_authenticated';
  END IF;

  SELECT id, host_user_id, max_players, status
    INTO current_match
    FROM public.matches
    WHERE id = match_id_input
    FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'match_not_found';
  END IF;

  IF current_match.status NOT IN ('open', 'upcoming', 'live') THEN
    RAISE EXCEPTION 'match_not_available';
  END IF;

  SELECT COUNT(*) INTO accepted_count
    FROM public.match_participants
    WHERE match_id = match_id_input AND status = 'accepted';

  IF accepted_count >= current_match.max_players THEN
    RAISE EXCEPTION 'match_full';
  END IF;

  SELECT id, status INTO participant
    FROM public.match_participants
    WHERE match_id = match_id_input AND user_id = user_id_input
    FOR UPDATE;

  IF FOUND THEN
    IF participant.status = 'accepted' THEN
      RAISE EXCEPTION 'already_joined';
    END IF;

    UPDATE public.match_participants
    SET status = 'accepted',
        role = 'player'
    WHERE id = participant.id;
  ELSE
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

  UPDATE public.matches
  SET current_players = accepted_count,
      status = CASE WHEN accepted_count >= max_players THEN 'full' ELSE status END
  WHERE id = match_id_input
  RETURNING current_players, max_players, status INTO current_match.current_players, current_match.max_players, current_match.status;

  RETURN QUERY SELECT true, 'success', match_id_input, current_match.current_players, current_match.max_players, current_match.status;
EXCEPTION WHEN unique_violation THEN
  RAISE EXCEPTION 'already_joined';
END;
$$;
