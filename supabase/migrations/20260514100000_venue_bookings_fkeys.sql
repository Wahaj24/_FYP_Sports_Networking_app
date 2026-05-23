-- Add missing foreign key constraints for venue_bookings safely.
-- Postgres does not natively support `ADD CONSTRAINT IF NOT EXISTS`, so we use an anonymous DO block.

-- 1. Foreign Key: venue_bookings(venue_id) -> venues(id)
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'venue_bookings_venue_id_fkey') THEN
        ALTER TABLE public.venue_bookings 
        ADD CONSTRAINT venue_bookings_venue_id_fkey 
        FOREIGN KEY (venue_id) REFERENCES public.venues(id);
    END IF;
END $$;

-- 2. Foreign Key: venue_bookings(slot_id) -> venue_slots(id)
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'venue_bookings_slot_id_fkey') THEN
        ALTER TABLE public.venue_bookings 
        ADD CONSTRAINT venue_bookings_slot_id_fkey 
        FOREIGN KEY (slot_id) REFERENCES public.venue_slots(id);
    END IF;
END $$;

-- 3. Foreign Key: venue_bookings(user_id) -> profiles(id)
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'venue_bookings_user_id_fkey') THEN
        ALTER TABLE public.venue_bookings 
        ADD CONSTRAINT venue_bookings_user_id_fkey 
        FOREIGN KEY (user_id) REFERENCES public.profiles(id);
    END IF;
END $$;

-- Reload PostgREST schema cache to ensure the API immediately recognizes the relational links
NOTIFY pgrst, 'reload schema';
