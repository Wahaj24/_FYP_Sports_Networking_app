-- Migration: Sports Challenges System
-- Creates challenges and challenge_participants tables with RLS policies

-- ============================================================================
-- 1. Create challenges table
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.challenges (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  description TEXT,
  sport TEXT NOT NULL,
  difficulty TEXT NOT NULL DEFAULT 'medium', -- easy | medium | hard
  start_date TIMESTAMPTZ NOT NULL,
  end_date TIMESTAMPTZ NOT NULL,
  reward_points INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'active', -- active | completed | cancelled
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ============================================================================
-- 2. Create challenge_participants table
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.challenge_participants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  challenge_id UUID NOT NULL REFERENCES public.challenges(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  progress TEXT,           -- free-text progress update
  result TEXT,             -- final result submitted by user
  feedback TEXT,           -- optional feedback
  status TEXT NOT NULL DEFAULT 'joined', -- joined | submitted | completed
  joined_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  completed_at TIMESTAMPTZ,
  UNIQUE (challenge_id, user_id)  -- prevent duplicate joins
);

-- ============================================================================
-- 3. Indexes for performance
-- ============================================================================
CREATE INDEX IF NOT EXISTS idx_challenges_status
  ON public.challenges (status);

CREATE INDEX IF NOT EXISTS idx_challenges_sport
  ON public.challenges (sport);

CREATE INDEX IF NOT EXISTS idx_challenges_end_date
  ON public.challenges (end_date DESC);

CREATE INDEX IF NOT EXISTS idx_challenge_participants_challenge_id
  ON public.challenge_participants (challenge_id);

CREATE INDEX IF NOT EXISTS idx_challenge_participants_user_id
  ON public.challenge_participants (user_id);

CREATE INDEX IF NOT EXISTS idx_challenge_participants_status
  ON public.challenge_participants (challenge_id, status);

-- ============================================================================
-- 4. Enable RLS
-- ============================================================================
ALTER TABLE public.challenges ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.challenge_participants ENABLE ROW LEVEL SECURITY;

-- ============================================================================
-- 5. RLS Policies — challenges
-- ============================================================================

-- Authenticated users can read active challenges
DROP POLICY IF EXISTS "challenges_select_active" ON public.challenges;
CREATE POLICY "challenges_select_active"
  ON public.challenges FOR SELECT
  USING (auth.role() = 'authenticated');

-- ============================================================================
-- 6. RLS Policies — challenge_participants
-- ============================================================================

-- Users can read any participant row (needed for leaderboard)
DROP POLICY IF EXISTS "challenge_participants_select" ON public.challenge_participants;
CREATE POLICY "challenge_participants_select"
  ON public.challenge_participants FOR SELECT
  USING (auth.role() = 'authenticated');

-- Users can insert their own participant row (join a challenge)
DROP POLICY IF EXISTS "challenge_participants_insert_own" ON public.challenge_participants;
CREATE POLICY "challenge_participants_insert_own"
  ON public.challenge_participants FOR INSERT
  WITH CHECK ((SELECT auth.uid()) = user_id);

-- Users can update only their own participant row (submit result / update progress)
DROP POLICY IF EXISTS "challenge_participants_update_own" ON public.challenge_participants;
CREATE POLICY "challenge_participants_update_own"
  ON public.challenge_participants FOR UPDATE
  USING ((SELECT auth.uid()) = user_id);

-- ============================================================================
-- 7. Grant access
-- ============================================================================
GRANT SELECT ON public.challenges TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.challenge_participants TO authenticated;

-- ============================================================================
-- 8. Seed sample challenges (idempotent via DO block)
-- ============================================================================
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.challenges LIMIT 1) THEN
    INSERT INTO public.challenges (title, description, sport, difficulty, start_date, end_date, reward_points, status)
    VALUES
      (
        '30-Day Football Streak',
        'Play at least 3 football matches this month. Track your wins and improve your game.',
        'Football',
        'medium',
        now(),
        now() + INTERVAL '30 days',
        500,
        'active'
      ),
      (
        'Cricket Century Challenge',
        'Score 100+ runs across all your cricket matches this month. Submit your scorecards.',
        'Cricket',
        'hard',
        now(),
        now() + INTERVAL '21 days',
        750,
        'active'
      ),
      (
        'Badminton Beginner Boost',
        'Complete 5 friendly badminton rallies. Perfect for beginners getting started!',
        'Badminton',
        'easy',
        now(),
        now() + INTERVAL '14 days',
        200,
        'active'
      ),
      (
        'Tennis Serve Master',
        'Achieve 20 aces across your tennis sessions this season.',
        'Tennis',
        'hard',
        now(),
        now() + INTERVAL '45 days',
        1000,
        'active'
      ),
      (
        'Basketball Skill Builder',
        'Make 50 successful free throws. Practice daily and submit your tally.',
        'Basketball',
        'medium',
        now(),
        now() + INTERVAL '30 days',
        400,
        'active'
      );
  END IF;
END;
$$;
