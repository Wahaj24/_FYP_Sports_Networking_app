-- Migration: Safety System (Blocking & Reporting)
-- Creates blocked_users and reports tables with RLS policies

-- ============================================================================
-- 1. Create blocked_users table
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.blocked_users (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  blocker_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  blocked_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at timestamp with time zone DEFAULT now(),
  
  -- Prevent user from blocking themselves
  CONSTRAINT no_self_block CHECK (blocker_id != blocked_id),
  -- Prevent duplicate block records
  CONSTRAINT unique_block UNIQUE (blocker_id, blocked_id)
);

-- Index for fast lookup when querying who blocked whom
CREATE INDEX IF NOT EXISTS idx_blocked_users_blocker ON public.blocked_users(blocker_id);
CREATE INDEX IF NOT EXISTS idx_blocked_users_blocked ON public.blocked_users(blocked_id);

-- Enable RLS
ALTER TABLE public.blocked_users ENABLE ROW LEVEL SECURITY;

-- Policies
-- Users can see records where they are the blocker OR the blocked (so they know they are blocked)
DROP POLICY IF EXISTS "blocked_users_select" ON public.blocked_users;
CREATE POLICY "blocked_users_select"
  ON public.blocked_users FOR SELECT
  USING ((SELECT auth.uid()) = blocker_id OR (SELECT auth.uid()) = blocked_id);

-- Users can insert their own block records
DROP POLICY IF EXISTS "blocked_users_insert" ON public.blocked_users;
CREATE POLICY "blocked_users_insert"
  ON public.blocked_users FOR INSERT
  WITH CHECK ((SELECT auth.uid()) = blocker_id);

-- Users can delete their own block records (Unblock)
DROP POLICY IF EXISTS "blocked_users_delete" ON public.blocked_users;
CREATE POLICY "blocked_users_delete"
  ON public.blocked_users FOR DELETE
  USING ((SELECT auth.uid()) = blocker_id);

-- ============================================================================
-- 2. Create reports table
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.reports (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  reporter_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  
  -- Target references (all nullable depending on report_type)
  reported_user_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  reported_message_id uuid, -- We don't enforce foreign key strictly here in case msg is deleted
  reported_match_id uuid REFERENCES public.matches(id) ON DELETE SET NULL,
  
  report_type text NOT NULL CHECK (report_type IN ('user', 'message', 'match')),
  reason text NOT NULL,
  description text,
  
  -- Moderation tracking
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'reviewed', 'resolved', 'dismissed')),
  reviewed_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  reviewed_at timestamp with time zone,
  admin_notes text,
  
  created_at timestamp with time zone DEFAULT now()
);

-- Index for querying reports
CREATE INDEX IF NOT EXISTS idx_reports_reporter ON public.reports(reporter_id);
CREATE INDEX IF NOT EXISTS idx_reports_status ON public.reports(status);

-- Enable RLS
ALTER TABLE public.reports ENABLE ROW LEVEL SECURITY;

-- Policies
-- Users can read their own reports
DROP POLICY IF EXISTS "reports_select_own" ON public.reports;
CREATE POLICY "reports_select_own"
  ON public.reports FOR SELECT
  USING ((SELECT auth.uid()) = reporter_id);

-- Users can insert their own reports
DROP POLICY IF EXISTS "reports_insert" ON public.reports;
CREATE POLICY "reports_insert"
  ON public.reports FOR INSERT
  WITH CHECK ((SELECT auth.uid()) = reporter_id);

-- Note: Admins can be granted global read/update access later via role checks.
-- For now, regular users cannot update reports (e.g. they cannot change status).

-- ============================================================================
-- 3. Grant access
-- ============================================================================
GRANT SELECT, INSERT, DELETE ON public.blocked_users TO authenticated;
GRANT SELECT, INSERT ON public.reports TO authenticated;
