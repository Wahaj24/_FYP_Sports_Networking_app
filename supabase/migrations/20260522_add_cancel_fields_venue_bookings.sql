-- Add cancellation details to venue_bookings and matches
ALTER TABLE public.venue_bookings ADD COLUMN IF NOT EXISTS cancel_reason text;
ALTER TABLE public.venue_bookings ADD COLUMN IF NOT EXISTS cancelled_by text;

ALTER TABLE public.matches ADD COLUMN IF NOT EXISTS cancelled_by text;

-- Update cancel_venue_booking RPC function to support reason & initiator
CREATE OR REPLACE FUNCTION public.cancel_venue_booking(
  p_booking_id uuid,
  p_cancel_reason text DEFAULT NULL,
  p_cancelled_by text DEFAULT NULL
)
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
  
  -- Update booking status, reason and cancelled_by
  UPDATE venue_bookings 
  SET 
    status = 'cancelled', 
    cancelled_at = now(),
    cancel_reason = COALESCE(p_cancel_reason, 'Cancelled'),
    cancelled_by = COALESCE(p_cancelled_by, CASE WHEN v_is_vendor THEN 'vendor' ELSE 'user' END)
  WHERE id = p_booking_id;
  
  -- Free the slot
  IF v_booking.slot_id IS NOT NULL THEN 
    UPDATE venue_slots SET status = 'available' WHERE id = v_booking.slot_id; 
  END IF;
  
  RETURN jsonb_build_object('success', true);
END; $$;
