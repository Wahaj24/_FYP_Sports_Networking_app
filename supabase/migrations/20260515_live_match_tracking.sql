-- Migration: Live Match Tracking
-- Adds score columns, live status, and timing fields to the matches table

-- ============================================================================
-- 1. Add live match tracking columns to matches
-- ============================================================================

-- Score tracking
ALTER TABLE public.matches
  ADD COLUMN IF NOT EXISTS home_score INTEGER NOT NULL DEFAULT 0;

ALTER TABLE public.matches
  ADD COLUMN IF NOT EXISTS away_score INTEGER NOT NULL DEFAULT 0;

-- Winner: 'home', 'away', 'draw', or null (not yet determined)
ALTER TABLE public.matches
  ADD COLUMN IF NOT EXISTS winner_team TEXT;

-- Timing
ALTER TABLE public.matches
  ADD COLUMN IF NOT EXISTS started_at TIMESTAMPTZ;

ALTER TABLE public.matches
  ADD COLUMN IF NOT EXISTS ended_at TIMESTAMPTZ;

-- ============================================================================
-- 2. Add score constraints
-- ============================================================================
ALTER TABLE public.matches
  ADD CONSTRAINT check_home_score_non_negative CHECK (home_score >= 0);

ALTER TABLE public.matches
  ADD CONSTRAINT check_away_score_non_negative CHECK (away_score >= 0);

-- ============================================================================
-- 3. Enable Realtime for the matches table
--    This allows Supabase Realtime subscriptions on score/status changes.
-- ============================================================================
-- NOTE: If you get an error that the publication already exists, that's fine.
-- Run this in Supabase SQL Editor:
--   ALTER PUBLICATION supabase_realtime ADD TABLE public.matches;
-- Or enable realtime on the matches table via the Supabase Dashboard:
--   Database → Replication → Toggle "matches" ON
