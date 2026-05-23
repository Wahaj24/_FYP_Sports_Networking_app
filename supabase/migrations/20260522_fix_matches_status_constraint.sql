-- Migration: Fix matches status check constraint
-- The original constraint only allowed: 'open', 'full', 'cancelled', 'completed'
-- This blocked startMatch() from setting status = 'live' or 'upcoming'.
-- Drop and recreate with the full set of valid statuses.

ALTER TABLE public.matches
  DROP CONSTRAINT IF EXISTS matches_status_check;

ALTER TABLE public.matches
  ADD CONSTRAINT matches_status_check
    CHECK (status IN ('open', 'full', 'upcoming', 'live', 'cancelled', 'completed'));
