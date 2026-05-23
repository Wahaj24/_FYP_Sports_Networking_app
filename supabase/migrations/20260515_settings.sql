-- Migration: Settings & Privacy System
-- Creates user_settings table to store privacy, notifications, and preferences

-- ============================================================================
-- 1. Create user_settings table
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.user_settings (
  user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  
  -- Privacy
  profile_visibility boolean DEFAULT true,
  show_location boolean DEFAULT true,
  show_ratings boolean DEFAULT true,
  allow_matchmaking boolean DEFAULT true,
  allow_invites boolean DEFAULT true,
  allow_messages boolean DEFAULT true,
  
  -- Notifications
  notify_match_invites boolean DEFAULT true,
  notify_messages boolean DEFAULT true,
  notify_match_reminders boolean DEFAULT true,
  notify_venue_updates boolean DEFAULT true,
  notify_challenge_updates boolean DEFAULT true,
  
  -- Future Push Notification Prep
  push_token text,
  
  -- Preferences
  language text DEFAULT 'en',
  distance_unit text DEFAULT 'km',
  theme text DEFAULT 'system',
  
  updated_at timestamp with time zone DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.user_settings ENABLE ROW LEVEL SECURITY;

-- Policies
-- Users can see their own settings
DROP POLICY IF EXISTS "user_settings_select" ON public.user_settings;
CREATE POLICY "user_settings_select"
  ON public.user_settings FOR SELECT
  USING ((SELECT auth.uid()) = user_id);

-- Users can insert their own settings (upsert via RPC or direct insert)
DROP POLICY IF EXISTS "user_settings_insert" ON public.user_settings;
CREATE POLICY "user_settings_insert"
  ON public.user_settings FOR INSERT
  WITH CHECK ((SELECT auth.uid()) = user_id);

-- Users can update their own settings
DROP POLICY IF EXISTS "user_settings_update" ON public.user_settings;
CREATE POLICY "user_settings_update"
  ON public.user_settings FOR UPDATE
  USING ((SELECT auth.uid()) = user_id);

-- Grant access
GRANT SELECT, INSERT, UPDATE, DELETE ON public.user_settings TO authenticated;
