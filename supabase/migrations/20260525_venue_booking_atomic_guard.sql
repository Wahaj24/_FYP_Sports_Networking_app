-- Add atomic venue booking guard and strengthen cancel logic

-- 1. New RPC: book_venue_slot_atomic
CREATE OR REPLACE FUNCTION public.book_venue_slot_atomic(
  p_slot_id_input uuid,
  p_user_id_input uuid
)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_slot venue_slots%ROWTYPE;
  v_venue venues%ROWTYPE;
  v_auth_user uuid := auth.uid();
  v_booking_id uuid;
  v_total_price numeric;
  v_slot_timestamp timestamptz;
BEGIN
  IF v_auth_user IS NULL THEN
    RETURN jsonb_build_object('error', 'not_authenticated');
  END IF;

  IF p_user_id_input IS NULL OR v_auth_user != p_user_id_input THEN
    RETURN jsonb_build_object('error', 'unauthorized');
  END IF;

  SELECT * INTO v_slot
  FROM venue_slots
  WHERE id = p_slot_id_input
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('error', 'slot_not_found');
  END IF;

  IF v_slot.status != 'available' THEN
    RETURN jsonb_build_object('error', 'slot_not_available', 'status', v_slot.status);
  END IF;

  v_slot_timestamp := (v_slot.date::text || ' ' || v_slot.start_time::text)::timestamptz;
  IF v_slot_timestamp < now() THEN
    RETURN jsonb_build_object('error', 'slot_in_past');
  END IF;

  SELECT * INTO v_venue FROM venues WHERE id = v_slot.venue_id;
  v_total_price := COALESCE(v_venue.price_per_hour, 0);

  INSERT INTO venue_bookings (
    venue_id,
    slot_id,
    user_id,
    status,
    total_price,
    payment_status,
    starts_at,
    duration_minutes
  ) VALUES (
    v_slot.venue_id,
    p_slot_id_input,
    p_user_id_input,
    'confirmed',
    v_total_price,
    'unpaid',
    v_slot_timestamp,
    60
  ) RETURNING id INTO v_booking_id;

  UPDATE venue_slots
  SET status = 'booked'
  WHERE id = p_slot_id_input;

  RETURN jsonb_build_object(
    'success', true,
    'booking_id', v_booking_id,
    'total_price', v_total_price,
    'venue_name', v_venue.name,
    'date', v_slot.date,
    'start_time', v_slot.start_time,
    'end_time', v_slot.end_time
  );
END; $$;

-- 2. Strengthen cancel_venue_booking to avoid freeing slot if another active booking exists
CREATE OR REPLACE FUNCTION public.cancel_venue_booking(
  p_booking_id uuid,
  p_cancel_reason text DEFAULT NULL,
  p_cancelled_by text DEFAULT NULL
)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_booking venue_bookings%ROWTYPE;
  v_user_id uuid := auth.uid();
  v_is_vendor boolean;
  v_has_other_active boolean;
BEGIN
  IF v_user_id IS NULL THEN
    RETURN jsonb_build_object('error', 'not_authenticated');
  END IF;

  SELECT * INTO v_booking FROM venue_bookings WHERE id = p_booking_id;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('error', 'booking_not_found');
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM venues WHERE id = v_booking.venue_id AND vendor_id = v_user_id
  ) INTO v_is_vendor;

  IF v_booking.user_id != v_user_id AND NOT v_is_vendor THEN
    RETURN jsonb_build_object('error', 'unauthorized');
  END IF;

  IF v_booking.status = 'cancelled' THEN
    RETURN jsonb_build_object('error', 'already_cancelled');
  END IF;

  UPDATE venue_bookings
  SET
    status = 'cancelled',
    cancelled_at = now(),
    cancel_reason = COALESCE(p_cancel_reason, 'Cancelled'),
    cancelled_by = COALESCE(p_cancelled_by, CASE WHEN v_is_vendor THEN 'vendor' ELSE 'user' END)
  WHERE id = p_booking_id;

  IF v_booking.slot_id IS NOT NULL THEN
    SELECT EXISTS (
      SELECT 1 FROM venue_bookings
      WHERE slot_id = v_booking.slot_id
        AND status != 'cancelled'
        AND id != p_booking_id
    ) INTO v_has_other_active;

    IF NOT v_has_other_active THEN
      UPDATE venue_slots
      SET status = 'available'
      WHERE id = v_booking.slot_id;
    END IF;
  END IF;

  RETURN jsonb_build_object('success', true);
END; $$;
