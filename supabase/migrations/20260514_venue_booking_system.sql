-- ============================================================
-- PlayPal Venue Booking System Migration
-- Date: 2026-05-14
-- ============================================================

-- 1. Add role to profiles
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS role text NOT NULL DEFAULT 'user'
  CHECK (role IN ('user', 'vendor', 'admin'));

-- 2. Extend venue_slots
ALTER TABLE public.venue_slots
  ADD COLUMN IF NOT EXISTS created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL;

ALTER TABLE public.venue_slots
  ALTER COLUMN venue_id SET NOT NULL;

ALTER TABLE public.venue_slots
  DROP CONSTRAINT IF EXISTS venue_slots_unique_slot;

ALTER TABLE public.venue_slots
  ADD CONSTRAINT venue_slots_unique_slot UNIQUE (venue_id, date, start_time);

-- 3. Extend venue_bookings
ALTER TABLE public.venue_bookings
  ADD COLUMN IF NOT EXISTS cancelled_at timestamptz;

ALTER TABLE public.venue_bookings
  DROP CONSTRAINT IF EXISTS venue_bookings_slot_id_key;

DROP INDEX IF EXISTS idx_venue_bookings_active_slot;

CREATE UNIQUE INDEX idx_venue_bookings_active_slot
  ON public.venue_bookings (slot_id)
  WHERE status != 'cancelled';

-- 4. RPC: book_venue_slot
CREATE OR REPLACE FUNCTION public.book_venue_slot(p_slot_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_slot        venue_slots%ROWTYPE;
  v_venue       venues%ROWTYPE;
  v_user_id     uuid := auth.uid();
  v_booking_id  uuid;
  v_total_price numeric;
BEGIN
  IF v_user_id IS NULL THEN RETURN jsonb_build_object('error', 'not_authenticated'); END IF;
  SELECT * INTO v_slot FROM venue_slots WHERE id = p_slot_id FOR UPDATE;
  IF NOT FOUND THEN RETURN jsonb_build_object('error', 'slot_not_found'); END IF;
  IF v_slot.status != 'available' THEN RETURN jsonb_build_object('error', 'slot_not_available', 'status', v_slot.status); END IF;
  SELECT * INTO v_venue FROM venues WHERE id = v_slot.venue_id;
  v_total_price := COALESCE(v_venue.price_per_hour, 0);
  INSERT INTO venue_bookings (venue_id, slot_id, user_id, status, total_price, payment_status, starts_at, duration_minutes)
  VALUES (v_slot.venue_id, p_slot_id, v_user_id, 'confirmed', v_total_price, 'unpaid', (v_slot.date::text || ' ' || v_slot.start_time::text)::timestamptz, 60)
  RETURNING id INTO v_booking_id;
  UPDATE venue_slots SET status = 'booked' WHERE id = p_slot_id;
  RETURN jsonb_build_object('success', true, 'booking_id', v_booking_id, 'total_price', v_total_price, 'venue_name', v_venue.name, 'date', v_slot.date, 'start_time', v_slot.start_time, 'end_time', v_slot.end_time);
END; $$;

-- 5. RPC: cancel_venue_booking
CREATE OR REPLACE FUNCTION public.cancel_venue_booking(p_booking_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_booking   venue_bookings%ROWTYPE;
  v_user_id   uuid := auth.uid();
  v_is_vendor boolean;
BEGIN
  IF v_user_id IS NULL THEN RETURN jsonb_build_object('error', 'not_authenticated'); END IF;
  SELECT * INTO v_booking FROM venue_bookings WHERE id = p_booking_id;
  IF NOT FOUND THEN RETURN jsonb_build_object('error', 'booking_not_found'); END IF;
  SELECT EXISTS (SELECT 1 FROM venues WHERE id = v_booking.venue_id AND vendor_id = v_user_id) INTO v_is_vendor;
  IF v_booking.user_id != v_user_id AND NOT v_is_vendor THEN RETURN jsonb_build_object('error', 'unauthorized'); END IF;
  IF v_booking.status = 'cancelled' THEN RETURN jsonb_build_object('error', 'already_cancelled'); END IF;
  UPDATE venue_bookings SET status = 'cancelled', cancelled_at = now() WHERE id = p_booking_id;
  IF v_booking.slot_id IS NOT NULL THEN UPDATE venue_slots SET status = 'available' WHERE id = v_booking.slot_id; END IF;
  RETURN jsonb_build_object('success', true);
END; $$;

-- 6. RPC: vendor_toggle_slot
CREATE OR REPLACE FUNCTION public.vendor_toggle_slot(p_slot_id uuid, p_action text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_slot      venue_slots%ROWTYPE;
  v_user_id   uuid := auth.uid();
  v_is_vendor boolean;
BEGIN
  IF v_user_id IS NULL THEN RETURN jsonb_build_object('error', 'not_authenticated'); END IF;
  SELECT * INTO v_slot FROM venue_slots WHERE id = p_slot_id;
  IF NOT FOUND THEN RETURN jsonb_build_object('error', 'slot_not_found'); END IF;
  SELECT EXISTS (SELECT 1 FROM venues WHERE id = v_slot.venue_id AND vendor_id = v_user_id) INTO v_is_vendor;
  IF NOT v_is_vendor THEN RETURN jsonb_build_object('error', 'unauthorized'); END IF;
  IF p_action = 'block' THEN
    IF v_slot.status = 'booked' THEN RETURN jsonb_build_object('error', 'slot_is_booked'); END IF;
    UPDATE venue_slots SET status = 'blocked' WHERE id = p_slot_id;
    RETURN jsonb_build_object('success', true, 'new_status', 'blocked');
  ELSIF p_action = 'unblock' THEN
    IF v_slot.status != 'blocked' THEN RETURN jsonb_build_object('error', 'slot_not_blocked'); END IF;
    UPDATE venue_slots SET status = 'available' WHERE id = p_slot_id;
    RETURN jsonb_build_object('success', true, 'new_status', 'available');
  ELSE
    RETURN jsonb_build_object('error', 'invalid_action');
  END IF;
END; $$;

-- 7. RLS Policies (see applied via execute_sql above)

-- 8. Realtime already enabled on venue_slots and venue_bookings
