-- Fix venue booking RPC argument names and harden slot booking/cancellation.
-- Root cause addressed here:
-- The client calls public.book_venue_slot_atomic(slot_id_input, user_id_input),
-- while an earlier migration created arguments named p_slot_id_input/p_user_id_input.
-- Supabase/PostgREST RPC payload keys must match argument names exactly.

-- Keep slot statuses consistent.
ALTER TABLE public.venue_slots
  DROP CONSTRAINT IF EXISTS venue_slots_status_check;

ALTER TABLE public.venue_slots
  ADD CONSTRAINT venue_slots_status_check
  CHECK (status IN ('available', 'booked', 'blocked', 'cancelled'));

-- Keep booking ownership wired to auth users.
ALTER TABLE public.venue_bookings
  DROP CONSTRAINT IF EXISTS venue_bookings_user_id_fkey;

ALTER TABLE public.venue_bookings
  ADD CONSTRAINT venue_bookings_user_id_fkey
  FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;

-- Ensure slot foreign key exists.
ALTER TABLE public.venue_bookings
  DROP CONSTRAINT IF EXISTS venue_bookings_slot_id_fkey;

ALTER TABLE public.venue_bookings
  ADD CONSTRAINT venue_bookings_slot_id_fkey
  FOREIGN KEY (slot_id) REFERENCES public.venue_slots(id) ON DELETE CASCADE;

-- Prevent more than one active booking per slot.
DROP INDEX IF EXISTS idx_venue_bookings_active_slot;

CREATE UNIQUE INDEX idx_venue_bookings_active_slot
  ON public.venue_bookings (slot_id)
  WHERE status IN ('pending', 'confirmed', 'completed');

-- Exact RPC signature expected by the app.
DROP FUNCTION IF EXISTS public.book_venue_slot_atomic(uuid, uuid);

CREATE FUNCTION public.book_venue_slot_atomic(
  slot_id_input uuid,
  user_id_input uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_slot venue_slots%ROWTYPE;
  v_venue venues%ROWTYPE;
  v_auth_user uuid := auth.uid();
  v_booking_id uuid;
  v_total_price numeric := 0;
  v_slot_timestamp timestamptz;
  v_existing_booking_id uuid;
BEGIN
  IF v_auth_user IS NULL THEN
    RETURN jsonb_build_object(
      'success', false,
      'error', 'booking_failed',
      'message', 'Authentication required.'
    );
  END IF;

  IF user_id_input IS NULL OR v_auth_user <> user_id_input THEN
    RETURN jsonb_build_object(
      'success', false,
      'error', 'booking_failed',
      'message', 'Booking user mismatch.'
    );
  END IF;

  SELECT *
  INTO v_slot
  FROM public.venue_slots
  WHERE id = slot_id_input
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object(
      'success', false,
      'error', 'slot_not_found',
      'message', 'This slot could not be found.'
    );
  END IF;

  IF v_slot.status <> 'available' THEN
    RETURN jsonb_build_object(
      'success', false,
      'error', 'slot_not_available',
      'message', 'This slot is no longer available.'
    );
  END IF;

  v_slot_timestamp := (v_slot.date::text || ' ' || v_slot.start_time::text)::timestamptz;
  IF v_slot_timestamp <= now() THEN
    RETURN jsonb_build_object(
      'success', false,
      'error', 'slot_in_past',
      'message', 'This slot has already passed.'
    );
  END IF;

  SELECT id
  INTO v_existing_booking_id
  FROM public.venue_bookings
  WHERE slot_id = slot_id_input
    AND status IN ('pending', 'confirmed', 'completed')
  LIMIT 1;

  IF v_existing_booking_id IS NOT NULL THEN
    RETURN jsonb_build_object(
      'success', false,
      'error', 'already_booked',
      'message', 'This slot already has an active booking.'
    );
  END IF;

  SELECT *
  INTO v_venue
  FROM public.venues
  WHERE id = v_slot.venue_id;

  v_total_price := COALESCE(v_venue.price_per_hour, 0);

  BEGIN
    INSERT INTO public.venue_bookings (
      venue_id,
      slot_id,
      user_id,
      status,
      total_price,
      payment_status,
      starts_at,
      duration_minutes
    )
    VALUES (
      v_slot.venue_id,
      slot_id_input,
      user_id_input,
      'confirmed',
      v_total_price,
      'unpaid',
      v_slot_timestamp,
      60
    )
    RETURNING id INTO v_booking_id;
  EXCEPTION
    WHEN unique_violation THEN
      RETURN jsonb_build_object(
        'success', false,
        'error', 'already_booked',
        'message', 'This slot already has an active booking.'
      );
    WHEN foreign_key_violation THEN
      RETURN jsonb_build_object(
        'success', false,
        'error', 'booking_failed',
        'message', 'Booking could not be created.'
      );
  END;

  UPDATE public.venue_slots
  SET status = 'booked'
  WHERE id = slot_id_input;

  RETURN jsonb_build_object(
    'success', true,
    'booking_id', v_booking_id,
    'message', 'Venue booked successfully',
    'total_price', v_total_price,
    'venue_name', COALESCE(v_venue.name, ''),
    'date', v_slot.date,
    'start_time', v_slot.start_time,
    'end_time', v_slot.end_time
  );
EXCEPTION
  WHEN OTHERS THEN
    RETURN jsonb_build_object(
      'success', false,
      'error', 'booking_failed',
      'message', 'Unable to book this slot right now.'
    );
END;
$$;

-- Keep cancellation from freeing an invalid slot state.
CREATE OR REPLACE FUNCTION public.cancel_venue_booking(
  p_booking_id uuid,
  p_cancel_reason text DEFAULT NULL,
  p_cancelled_by text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_booking venue_bookings%ROWTYPE;
  v_user_id uuid := auth.uid();
  v_is_vendor boolean;
  v_has_other_active boolean;
BEGIN
  IF v_user_id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'not_authenticated');
  END IF;

  SELECT *
  INTO v_booking
  FROM public.venue_bookings
  WHERE id = p_booking_id;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'booking_not_found');
  END IF;

  SELECT EXISTS (
    SELECT 1
    FROM public.venues
    WHERE id = v_booking.venue_id
      AND vendor_id = v_user_id
  ) INTO v_is_vendor;

  IF v_booking.user_id <> v_user_id AND NOT v_is_vendor THEN
    RETURN jsonb_build_object('success', false, 'error', 'unauthorized');
  END IF;

  IF v_booking.status = 'cancelled' THEN
    RETURN jsonb_build_object('success', false, 'error', 'already_cancelled');
  END IF;

  UPDATE public.venue_bookings
  SET
    status = 'cancelled',
    cancelled_at = now(),
    cancel_reason = COALESCE(p_cancel_reason, 'Cancelled'),
    cancelled_by = COALESCE(p_cancelled_by, CASE WHEN v_is_vendor THEN 'vendor' ELSE 'user' END)
  WHERE id = p_booking_id;

  IF v_booking.slot_id IS NOT NULL THEN
    SELECT EXISTS (
      SELECT 1
      FROM public.venue_bookings
      WHERE slot_id = v_booking.slot_id
        AND status IN ('pending', 'confirmed', 'completed')
        AND id <> p_booking_id
    ) INTO v_has_other_active;

    IF NOT v_has_other_active THEN
      UPDATE public.venue_slots
      SET status = 'available'
      WHERE id = v_booking.slot_id
        AND status = 'booked';
    END IF;
  END IF;

  RETURN jsonb_build_object('success', true);
END;
$$;

-- Vendors can never change a booked slot directly.
CREATE OR REPLACE FUNCTION public.vendor_toggle_slot(
  p_slot_id uuid,
  p_action text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_slot venue_slots%ROWTYPE;
  v_user_id uuid := auth.uid();
  v_is_vendor boolean;
  v_has_active_booking boolean;
BEGIN
  IF v_user_id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'not_authenticated');
  END IF;

  SELECT *
  INTO v_slot
  FROM public.venue_slots
  WHERE id = p_slot_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'slot_not_found');
  END IF;

  SELECT EXISTS (
    SELECT 1
    FROM public.venues
    WHERE id = v_slot.venue_id
      AND vendor_id = v_user_id
  ) INTO v_is_vendor;

  IF NOT v_is_vendor THEN
    RETURN jsonb_build_object('success', false, 'error', 'unauthorized');
  END IF;

  SELECT EXISTS (
    SELECT 1
    FROM public.venue_bookings
    WHERE slot_id = p_slot_id
      AND status IN ('pending', 'confirmed', 'completed')
  ) INTO v_has_active_booking;

  IF v_slot.status = 'booked' OR v_has_active_booking THEN
    RETURN jsonb_build_object('success', false, 'error', 'slot_is_booked');
  END IF;

  IF p_action = 'block' THEN
    UPDATE public.venue_slots
    SET status = 'blocked'
    WHERE id = p_slot_id
      AND status <> 'cancelled';

    RETURN jsonb_build_object('success', true, 'new_status', 'blocked');
  ELSIF p_action = 'unblock' THEN
    IF v_slot.status <> 'blocked' THEN
      RETURN jsonb_build_object('success', false, 'error', 'slot_not_blocked');
    END IF;

    UPDATE public.venue_slots
    SET status = 'available'
    WHERE id = p_slot_id;

    RETURN jsonb_build_object('success', true, 'new_status', 'available');
  END IF;

  RETURN jsonb_build_object('success', false, 'error', 'invalid_action');
END;
$$;

GRANT EXECUTE ON FUNCTION public.book_venue_slot_atomic(uuid, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.cancel_venue_booking(uuid, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.vendor_toggle_slot(uuid, text) TO authenticated;

ALTER TABLE public.venues ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.venue_slots ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.venue_bookings ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'venues'
      AND policyname = 'venues_public_read'
  ) THEN
    CREATE POLICY venues_public_read
      ON public.venues
      FOR SELECT
      TO authenticated, anon
      USING (true);
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'venue_slots'
      AND policyname = 'venue_slots_public_read'
  ) THEN
    CREATE POLICY venue_slots_public_read
      ON public.venue_slots
      FOR SELECT
      TO authenticated, anon
      USING (true);
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'venue_bookings'
      AND policyname = 'venue_bookings_user_read_own'
  ) THEN
    CREATE POLICY venue_bookings_user_read_own
      ON public.venue_bookings
      FOR SELECT
      TO authenticated
      USING (user_id = auth.uid());
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'venue_bookings'
      AND policyname = 'venue_bookings_vendor_read_own_venues'
  ) THEN
    CREATE POLICY venue_bookings_vendor_read_own_venues
      ON public.venue_bookings
      FOR SELECT
      TO authenticated
      USING (
        EXISTS (
          SELECT 1
          FROM public.venues
          WHERE venues.id = venue_bookings.venue_id
            AND venues.vendor_id = auth.uid()
        )
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'venue_slots'
      AND policyname = 'venue_slots_vendor_manage_own'
  ) THEN
    CREATE POLICY venue_slots_vendor_manage_own
      ON public.venue_slots
      FOR ALL
      TO authenticated
      USING (
        EXISTS (
          SELECT 1
          FROM public.venues
          WHERE venues.id = venue_slots.venue_id
            AND venues.vendor_id = auth.uid()
        )
      )
      WITH CHECK (
        EXISTS (
          SELECT 1
          FROM public.venues
          WHERE venues.id = venue_slots.venue_id
            AND venues.vendor_id = auth.uid()
        )
      );
  END IF;
END
$$;

COMMENT ON FUNCTION public.book_venue_slot_atomic(uuid, uuid) IS
'Books a venue slot atomically. If Supabase still reports schema cache issues after deploy, re-run this migration or refresh the API schema cache so public.book_venue_slot_atomic(slot_id_input uuid, user_id_input uuid) is visible.';
