-- Migration: add structured availability to profiles for AI matchmaking

ALTER TABLE public.profiles
ADD COLUMN IF NOT EXISTS availability jsonb DEFAULT '[]'::jsonb;

ALTER TABLE public.profiles
DROP CONSTRAINT IF EXISTS profiles_availability_is_array;

ALTER TABLE public.profiles
ADD CONSTRAINT profiles_availability_is_array
CHECK (
  availability IS NULL OR jsonb_typeof(availability) = 'array'
);
