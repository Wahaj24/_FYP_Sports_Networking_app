-- ============================================================
-- MIGRATION: Apply chat_clears table for "Clear Chat for Me"
-- Run this in your Supabase Dashboard > SQL Editor
-- ============================================================

-- 1. Add soft-delete columns to messages (safe if already exists)
ALTER TABLE public.messages
  ADD COLUMN IF NOT EXISTS is_deleted boolean NOT NULL DEFAULT false;

ALTER TABLE public.messages
  ADD COLUMN IF NOT EXISTS deleted_at timestamptz;

-- 2. Create chat_clears table (safe if already exists)
CREATE TABLE IF NOT EXISTS public.chat_clears (
  id          uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  chat_id     uuid        NOT NULL REFERENCES public.conversations(id) ON DELETE CASCADE,
  user_id     uuid        NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  cleared_at  timestamptz NOT NULL DEFAULT now(),
  created_at  timestamptz NOT NULL DEFAULT now(),
  UNIQUE (chat_id, user_id)
);

-- 3. Index for fast lookup
CREATE INDEX IF NOT EXISTS idx_chat_clears_chat_user
  ON public.chat_clears (chat_id, user_id);

-- 4. Enable Row Level Security
ALTER TABLE public.chat_clears ENABLE ROW LEVEL SECURITY;

-- 5. RLS Policies (users can only access their own clear records)
DROP POLICY IF EXISTS chat_clears_select_owner ON public.chat_clears;
CREATE POLICY chat_clears_select_owner
  ON public.chat_clears FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS chat_clears_insert_owner ON public.chat_clears;
CREATE POLICY chat_clears_insert_owner
  ON public.chat_clears FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS chat_clears_update_owner ON public.chat_clears;
CREATE POLICY chat_clears_update_owner
  ON public.chat_clears FOR UPDATE
  TO authenticated
  USING  (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- 6. Grant access to authenticated role (needed for PostgREST Data API)
GRANT SELECT, INSERT, UPDATE ON public.chat_clears TO authenticated;

-- 7. Messages update policy (allow sender/receiver to update their own messages)
DROP POLICY IF EXISTS messages_update_sender_or_receiver ON public.messages;
CREATE POLICY messages_update_sender_or_receiver
  ON public.messages FOR UPDATE
  TO authenticated
  USING (
    auth.uid() = sender_id
    OR auth.uid() = receiver_id
  )
  WITH CHECK (
    auth.uid() = sender_id
    OR auth.uid() = receiver_id
  );

-- 8. Add to Supabase Realtime publication (safe if already added)
DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.chat_clears;
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;
