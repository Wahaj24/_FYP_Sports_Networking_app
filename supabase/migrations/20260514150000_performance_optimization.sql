-- Performance Optimization Migration
-- Created: 2026-05-14
-- Description: Adds critical indexes for foreign keys and optimizes RLS policies for high-performance scale.

-- 1. CRITICAL INDEXES FOR FOREIGN KEYS
CREATE INDEX IF NOT EXISTS idx_matches_scheduled_at ON public.matches (scheduled_at DESC);
CREATE INDEX IF NOT EXISTS idx_matches_host_user_id ON public.matches (host_user_id);
CREATE INDEX IF NOT EXISTS idx_match_participants_match_id ON public.match_participants (match_id);
CREATE INDEX IF NOT EXISTS idx_match_participants_user_id ON public.match_participants (user_id);
CREATE INDEX IF NOT EXISTS idx_profiles_id ON public.profiles (id);
CREATE INDEX IF NOT EXISTS idx_venue_slots_venue_id ON public.venue_slots (venue_id);
CREATE INDEX IF NOT EXISTS idx_venue_slots_date ON public.venue_slots (date);
CREATE INDEX IF NOT EXISTS idx_venue_bookings_match_id ON public.venue_bookings (match_id);
CREATE INDEX IF NOT EXISTS idx_venue_bookings_user_id ON public.venue_bookings (user_id);
CREATE INDEX IF NOT EXISTS idx_chat_messages_room_id ON public.chat_messages (room_id);
CREATE INDEX IF NOT EXISTS idx_chat_room_members_room_id ON public.chat_room_members (room_id);
CREATE INDEX IF NOT EXISTS idx_match_requests_match_id ON public.match_requests (match_id);
CREATE INDEX IF NOT EXISTS idx_match_requests_requester_id ON public.match_requests (requester_id);

-- 2. RLS POLICY OPTIMIZATION (Consolidation & Performance)

-- --- Matches Table ---
DROP POLICY IF EXISTS "matches_delete_own" ON public.matches;
DROP POLICY IF EXISTS "matches_insert_own" ON public.matches;
DROP POLICY IF EXISTS "matches_select_authenticated" ON public.matches;
DROP POLICY IF EXISTS "matches_update_own" ON public.matches;
DROP POLICY IF EXISTS "Hosts can delete their own matches." ON public.matches;
DROP POLICY IF EXISTS "Hosts can update their own matches." ON public.matches;
DROP POLICY IF EXISTS "Authenticated users can create matches." ON public.matches;
DROP POLICY IF EXISTS "Matches are viewable by everyone." ON public.matches;

CREATE POLICY "matches_select_all" ON public.matches FOR SELECT USING (true);
CREATE POLICY "matches_insert_auth" ON public.matches FOR INSERT WITH CHECK ((SELECT auth.uid()) = host_user_id);
CREATE POLICY "matches_update_host" ON public.matches FOR UPDATE USING ((SELECT auth.uid()) = host_user_id);
CREATE POLICY "matches_delete_host" ON public.matches FOR DELETE USING ((SELECT auth.uid()) = host_user_id);

-- --- Match Participants Table ---
DROP POLICY IF EXISTS "Participants are viewable by everyone." ON public.match_participants;
DROP POLICY IF EXISTS "Users can join matches." ON public.match_participants;
DROP POLICY IF EXISTS "Users can update their own participation." ON public.match_participants;
DROP POLICY IF EXISTS "match_participants_insert_self_or_host" ON public.match_participants;
DROP POLICY IF EXISTS "match_participants_select_related" ON public.match_participants;
DROP POLICY IF EXISTS "match_participants_update_self_or_host" ON public.match_participants;

CREATE POLICY "participants_select_all" ON public.match_participants FOR SELECT USING (true);
CREATE POLICY "participants_insert_self_or_host" ON public.match_participants FOR INSERT WITH CHECK (
  (user_id = (SELECT auth.uid())) OR 
  EXISTS (SELECT 1 FROM matches WHERE id = match_id AND host_user_id = (SELECT auth.uid()))
);
CREATE POLICY "participants_update_self_or_host" ON public.match_participants FOR UPDATE USING (
  (user_id = (SELECT auth.uid())) OR 
  EXISTS (SELECT 1 FROM matches WHERE id = match_id AND host_user_id = (SELECT auth.uid()))
);
CREATE POLICY "participants_delete_self" ON public.match_participants FOR DELETE USING (user_id = (SELECT auth.uid()));

-- --- Profiles Table ---
DROP POLICY IF EXISTS "profiles_insert" ON public.profiles;
DROP POLICY IF EXISTS "profiles_select" ON public.profiles;
DROP POLICY IF EXISTS "profiles_update" ON public.profiles;

CREATE POLICY "profiles_select_all" ON public.profiles FOR SELECT USING (true);
CREATE POLICY "profiles_insert_self" ON public.profiles FOR INSERT WITH CHECK ((SELECT auth.uid()) = id);
CREATE POLICY "profiles_update_self" ON public.profiles FOR UPDATE USING ((SELECT auth.uid()) = id);
