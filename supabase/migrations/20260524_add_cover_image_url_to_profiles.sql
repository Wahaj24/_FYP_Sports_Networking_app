ALTER TABLE public.profiles
ADD COLUMN IF NOT EXISTS cover_image_url text;

COMMENT ON COLUMN public.profiles.cover_image_url IS 'Optional profile cover/background image URL.';
