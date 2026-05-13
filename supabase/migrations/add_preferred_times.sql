ALTER TABLE public.profiles 
ADD COLUMN IF NOT EXISTS preferred_times text[] DEFAULT '{}';
