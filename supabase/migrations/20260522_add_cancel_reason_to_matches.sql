-- Add cancel_reason to matches table safely
ALTER TABLE public.matches ADD COLUMN IF NOT EXISTS cancel_reason text;
