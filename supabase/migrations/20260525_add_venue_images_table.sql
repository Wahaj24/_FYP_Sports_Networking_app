INSERT INTO storage.buckets (id, name, public)
VALUES ('venue-images', 'venue-images', true)
ON CONFLICT (id) DO UPDATE
SET public = true;

-- Venue gallery metadata table for vendor-managed venue photos.
CREATE TABLE IF NOT EXISTS public.venue_images (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  venue_id uuid NOT NULL,
  image_url text NOT NULL,
  storage_path text NOT NULL,
  is_cover boolean NOT NULL DEFAULT false,
  display_order integer NOT NULL DEFAULT 0,
  uploaded_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT venue_images_venue_fk FOREIGN KEY (venue_id) REFERENCES public.venues(id) ON DELETE CASCADE,
  CONSTRAINT venue_images_uploaded_by_fk FOREIGN KEY (uploaded_by) REFERENCES auth.users(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_venue_images_venue_id ON public.venue_images (venue_id);
CREATE INDEX IF NOT EXISTS idx_venue_images_uploaded_by ON public.venue_images (uploaded_by);
CREATE INDEX IF NOT EXISTS idx_venue_images_is_cover ON public.venue_images (venue_id, is_cover);

-- Enforce one cover image per venue.
CREATE UNIQUE INDEX IF NOT EXISTS uix_venue_images_venue_cover
ON public.venue_images (venue_id)
WHERE is_cover = true;

ALTER TABLE public.venue_images ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'venue_images'
      AND policyname = 'venue_images_public_select'
  ) THEN
    CREATE POLICY venue_images_public_select
      ON public.venue_images
      FOR SELECT
      USING (true);
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'venue_images'
      AND policyname = 'venue_images_owner_manage'
  ) THEN
    CREATE POLICY venue_images_owner_manage
      ON public.venue_images
      FOR ALL
      TO authenticated
      USING (
        EXISTS (
          SELECT 1
          FROM public.venues v
          WHERE v.id = venue_images.venue_id
            AND v.vendor_id = auth.uid()
        )
      )
      WITH CHECK (
        EXISTS (
          SELECT 1
          FROM public.venues v
          WHERE v.id = venue_images.venue_id
            AND v.vendor_id = auth.uid()
        )
      );
  END IF;
END $$;

-- Storage policies for bucket venue-images.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_policies
    WHERE schemaname = 'storage'
      AND tablename = 'objects'
      AND policyname = 'venue_images_public_read'
  ) THEN
    CREATE POLICY venue_images_public_read
      ON storage.objects
      FOR SELECT
      TO public
      USING (bucket_id = 'venue-images');
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_policies
    WHERE schemaname = 'storage'
      AND tablename = 'objects'
      AND policyname = 'venue_images_insert_own_venue'
  ) THEN
    CREATE POLICY venue_images_insert_own_venue
      ON storage.objects
      FOR INSERT
      TO authenticated
      WITH CHECK (
        bucket_id = 'venue-images'
        AND EXISTS (
          SELECT 1
          FROM public.venues v
          WHERE v.id = (storage.foldername(name))[1]::uuid
            AND v.vendor_id = auth.uid()
        )
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_policies
    WHERE schemaname = 'storage'
      AND tablename = 'objects'
      AND policyname = 'venue_images_update_own_venue'
  ) THEN
    CREATE POLICY venue_images_update_own_venue
      ON storage.objects
      FOR UPDATE
      TO authenticated
      USING (
        bucket_id = 'venue-images'
        AND EXISTS (
          SELECT 1
          FROM public.venues v
          WHERE v.id = (storage.foldername(name))[1]::uuid
            AND v.vendor_id = auth.uid()
        )
      )
      WITH CHECK (
        bucket_id = 'venue-images'
        AND EXISTS (
          SELECT 1
          FROM public.venues v
          WHERE v.id = (storage.foldername(name))[1]::uuid
            AND v.vendor_id = auth.uid()
        )
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_policies
    WHERE schemaname = 'storage'
      AND tablename = 'objects'
      AND policyname = 'venue_images_delete_own_venue'
  ) THEN
    CREATE POLICY venue_images_delete_own_venue
      ON storage.objects
      FOR DELETE
      TO authenticated
      USING (
        bucket_id = 'venue-images'
        AND EXISTS (
          SELECT 1
          FROM public.venues v
          WHERE v.id = (storage.foldername(name))[1]::uuid
            AND v.vendor_id = auth.uid()
        )
      );
  END IF;
END $$;
