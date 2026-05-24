ALTER TABLE public.profiles
ADD COLUMN IF NOT EXISTS gender text;

UPDATE public.profiles
SET gender = NULL
WHERE gender IS NOT NULL
  AND gender NOT IN ('Male', 'Female', 'Other', 'Prefer not to say');

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'profiles_gender_check'
      AND conrelid = 'public.profiles'::regclass
  ) THEN
    ALTER TABLE public.profiles
    ADD CONSTRAINT profiles_gender_check
    CHECK (
      gender IS NULL
      OR gender IN ('Male', 'Female', 'Other', 'Prefer not to say')
    );
  END IF;
END $$;

COMMENT ON COLUMN public.profiles.gender IS 'Optional user gender for profile and matchmaking preferences.';
