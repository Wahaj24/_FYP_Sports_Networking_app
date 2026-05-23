-- Migration: Player Ratings & Feedback System
-- Creates the player_ratings table and adds rating_count to profiles

-- ============================================================================
-- 1. Add rating_count column to profiles (if not exists)
-- ============================================================================
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS rating_count INTEGER DEFAULT 0;

-- ============================================================================
-- 2. Create player_ratings table
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.player_ratings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  match_id UUID NOT NULL REFERENCES public.matches(id) ON DELETE CASCADE,
  rater_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  rated_user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  skill_rating SMALLINT NOT NULL CHECK (skill_rating BETWEEN 1 AND 5),
  sportsmanship_rating SMALLINT NOT NULL CHECK (sportsmanship_rating BETWEEN 1 AND 5),
  teamwork_rating SMALLINT NOT NULL CHECK (teamwork_rating BETWEEN 1 AND 5),
  overall_rating NUMERIC(2,1) NOT NULL,
  feedback TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),

  -- Prevent duplicate ratings: one user can only rate another user once per match
  CONSTRAINT unique_match_rater_rated UNIQUE (match_id, rater_id, rated_user_id),

  -- Prevent self-rating at the database level
  CONSTRAINT no_self_rating CHECK (rater_id != rated_user_id)
);

-- ============================================================================
-- 3. Indexes for common query patterns
-- ============================================================================
CREATE INDEX IF NOT EXISTS idx_player_ratings_rated_user
  ON public.player_ratings (rated_user_id);

CREATE INDEX IF NOT EXISTS idx_player_ratings_rater
  ON public.player_ratings (rater_id);

CREATE INDEX IF NOT EXISTS idx_player_ratings_match
  ON public.player_ratings (match_id);

-- ============================================================================
-- 4. Enable RLS
-- ============================================================================
ALTER TABLE public.player_ratings ENABLE ROW LEVEL SECURITY;

-- ============================================================================
-- 5. RLS Policies
-- ============================================================================

-- Anyone can read ratings (public reviews)
DROP POLICY IF EXISTS "player_ratings_select_all" ON public.player_ratings;
CREATE POLICY "player_ratings_select_all"
  ON public.player_ratings FOR SELECT
  USING (true);

-- Users can insert ratings only for themselves as rater
-- Additional checks (match completed, user participated) are enforced in the service layer
DROP POLICY IF EXISTS "player_ratings_insert_self" ON public.player_ratings;
CREATE POLICY "player_ratings_insert_self"
  ON public.player_ratings FOR INSERT
  WITH CHECK (
    (SELECT auth.uid()) = rater_id
    AND rater_id != rated_user_id
  );

-- No updates allowed — ratings are immutable
-- No deletes allowed — ratings are permanent

-- ============================================================================
-- 6. Grant access to authenticated and anon roles (for Data API exposure)
-- ============================================================================
GRANT SELECT ON public.player_ratings TO anon, authenticated;
GRANT INSERT ON public.player_ratings TO authenticated;
