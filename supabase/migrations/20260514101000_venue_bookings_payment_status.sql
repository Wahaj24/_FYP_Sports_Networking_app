-- Fix payment_status constraint to allow 'unpaid' inserted by the book_venue_slot RPC.
-- By default, it previously only allowed 'pending', 'paid', or 'refunded'.

DO $$
BEGIN
    -- Safely drop old constraint first
    ALTER TABLE public.venue_bookings DROP CONSTRAINT IF EXISTS venue_bookings_payment_status_check;
    
    -- Normalize any existing 'pending' statuses to 'unpaid'
    UPDATE public.venue_bookings SET payment_status = 'unpaid' WHERE payment_status = 'pending';
    
    -- Add the new constraint allowing standard FYP statuses
    ALTER TABLE public.venue_bookings ADD CONSTRAINT venue_bookings_payment_status_check 
    CHECK (payment_status IN ('unpaid', 'paid', 'refunded'));
END $$;
