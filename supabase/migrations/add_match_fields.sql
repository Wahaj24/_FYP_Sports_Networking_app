-- Add title and description to matches table
ALTER TABLE public.matches
ADD COLUMN IF NOT EXISTS title text NULL,
ADD COLUMN IF NOT EXISTS description text NULL;
