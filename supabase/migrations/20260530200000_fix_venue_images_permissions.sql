-- Ensure venue image metadata remains readable to users and manageable by venue owners.

GRANT SELECT ON TABLE public.venue_images TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON TABLE public.venue_images TO authenticated;

COMMENT ON TABLE public.venue_images IS
'Stores vendor-managed venue gallery metadata. Public read is allowed; only the owning vendor may manage rows via RLS.';
