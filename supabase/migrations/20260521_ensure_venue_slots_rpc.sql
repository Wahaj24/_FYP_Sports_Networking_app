-- ============================================================
-- Ensure Venue Slots RPC
-- Date: 2026-05-21
-- Creates missing venue_slots rows for a venue/date using
-- the venue's operating hours, without requiring direct
-- client inserts into venue_slots.
-- ============================================================

CREATE OR REPLACE FUNCTION public.ensure_venue_slots_for_date(
  p_venue_id uuid,
  p_date date
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_venue venues%ROWTYPE;
  v_created_count integer := 0;
  v_existing_count integer := 0;
  v_open_minutes integer;
  v_close_minutes integer;
  v_start_minutes integer;
BEGIN
  IF p_venue_id IS NULL OR p_date IS NULL THEN
    RETURN jsonb_build_object(
      'success', false,
      'error', 'invalid_input',
      'created', 0,
      'skipped', 0
    );
  END IF;

  SELECT *
  INTO v_venue
  FROM public.venues
  WHERE id = p_venue_id;

  IF NOT FOUND THEN
    RETURN jsonb_build_object(
      'success', false,
      'error', 'venue_not_found',
      'created', 0,
      'skipped', 0
    );
  END IF;

  IF v_venue.open_time IS NULL OR v_venue.close_time IS NULL THEN
    RETURN jsonb_build_object(
      'success', false,
      'error', 'missing_operating_hours',
      'created', 0,
      'skipped', 0
    );
  END IF;

  v_open_minutes :=
    split_part(v_venue.open_time::text, ':', 1)::integer * 60 +
    split_part(v_venue.open_time::text, ':', 2)::integer;
  v_close_minutes :=
    split_part(v_venue.close_time::text, ':', 1)::integer * 60 +
    split_part(v_venue.close_time::text, ':', 2)::integer;

  IF v_close_minutes <= v_open_minutes THEN
    RETURN jsonb_build_object(
      'success', false,
      'error', 'invalid_operating_hours',
      'created', 0,
      'skipped', 0
    );
  END IF;

  SELECT count(*)
  INTO v_existing_count
  FROM public.venue_slots
  WHERE venue_id = p_venue_id
    AND date = p_date;

  FOR v_start_minutes IN v_open_minutes..(v_close_minutes - 60) BY 60 LOOP
    INSERT INTO public.venue_slots (
      venue_id,
      date,
      start_time,
      end_time,
      status,
      created_by
    )
    VALUES (
      p_venue_id,
      p_date,
      make_time(v_start_minutes / 60, v_start_minutes % 60, 0),
      make_time((v_start_minutes + 60) / 60, (v_start_minutes + 60) % 60, 0),
      'available',
      auth.uid()
    )
    ON CONFLICT (venue_id, date, start_time) DO NOTHING;

    IF FOUND THEN
      v_created_count := v_created_count + 1;
    END IF;
  END LOOP;

  RETURN jsonb_build_object(
    'success', true,
    'created', v_created_count,
    'skipped', GREATEST(v_existing_count, 0)
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.ensure_venue_slots_for_date(uuid, date) TO authenticated;
GRANT EXECUTE ON FUNCTION public.ensure_venue_slots_for_date(uuid, date) TO anon;
