import { supabase } from '@/utils/supabase';
import * as FileSystem from 'expo-file-system/legacy';
import { decode } from 'base64-arraybuffer';

export const MAX_VENUE_IMAGES = 5;

export type UploadVenueImageResult = {
  image_url: string;
  storage_path: string;
};

export type VenueImage = {
  id: string;
  venue_id: string;
  image_url: string;
  storage_path: string;
  is_cover?: boolean;
  display_order?: number;
  uploaded_by?: string;
  created_at?: string;
};

type VenueOwnerRow = {
  id: string;
  vendor_id: string | null;
  name: string | null;
};

type VenueUploadDebugStep =
  | 'auth'
  | 'venue-owner-check'
  | 'file-prepare'
  | 'storage-upload'
  | 'public-url'
  | 'venue-images-insert'
  | 'venues-photos-sync'
  | 'final-error';

function getVenueImagePath(vendorId: string, venueId: string) {
  return `vendors/${vendorId}/venues/${venueId}/${Date.now()}`;
}

function getErrorDebug(error: any) {
  if (!error) return null;

  return {
    name: error.name ?? null,
    message: error.message ?? String(error),
    code: error.code ?? null,
    details: error.details ?? null,
    hint: error.hint ?? null,
    status: error.status ?? null,
    statusCode: error.statusCode ?? null,
  };
}

function logVenueUploadDebug(
  step: VenueUploadDebugStep,
  details: Record<string, unknown>
) {
  console.log(`[VenueUploadDebug] step=${step}`, details);
}

async function syncVenuePhotosColumn(
  venueId: string,
  debugContext?: {
    userId: string;
    venueVendorId: string | null;
    userMatchesVenueVendor: boolean;
    storagePath: string;
  }
): Promise<void> {
  try {
    const { data, error } = await supabase
      .from('venue_images')
      .select('image_url, is_cover, display_order, created_at')
      .eq('venue_id', venueId);

    logVenueUploadDebug('venues-photos-sync', {
      userId: debugContext?.userId ?? null,
      venueId,
      venueVendorId: debugContext?.venueVendorId ?? null,
      userMatchesVenueVendor: debugContext?.userMatchesVenueVendor ?? null,
      storagePath: debugContext?.storagePath ?? null,
      phase: 'fetch-images',
      success: !error,
      error: getErrorDebug(error),
      imageCount: data?.length ?? 0,
    });

    if (error) {
      console.warn('[venueImages] Error fetching images to sync:', error);
      return;
    }

    // Sort the URLs exactly as done in normalizeVenueRow
    const sortedUrls = (data || [])
      .sort((a: any, b: any) => {
        if (a.is_cover && !b.is_cover) return -1;
        if (!a.is_cover && b.is_cover) return 1;
        const orderA = Number(a.display_order ?? 0);
        const orderB = Number(b.display_order ?? 0);
        if (orderA !== orderB) return orderA - orderB;
        return new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
      })
      .map((img: any) => img.image_url);

    const { error: updateError } = await supabase
      .from('venues')
      .update({ photos: sortedUrls })
      .eq('id', venueId);

    logVenueUploadDebug('venues-photos-sync', {
      userId: debugContext?.userId ?? null,
      venueId,
      venueVendorId: debugContext?.venueVendorId ?? null,
      userMatchesVenueVendor: debugContext?.userMatchesVenueVendor ?? null,
      storagePath: debugContext?.storagePath ?? null,
      phase: 'update-venues-photos',
      success: !updateError,
      error: getErrorDebug(updateError),
      photoCount: sortedUrls.length,
    });

    if (updateError) {
      console.warn('[venueImages] Error updating venues.photos:', updateError);
    }
  } catch (err) {
    console.warn('[venueImages] Unexpected error syncing photos column:', err);
  }
}

function getImageUploadMeta(imageUri: string) {
  const match = imageUri.toLowerCase().match(/\.([a-z0-9]+)(?:\?|$)/);
  const extension = match?.[1] ?? 'jpg';

  switch (extension) {
    case 'png':
      return { extension: 'png', contentType: 'image/png' };
    case 'webp':
      return { extension: 'webp', contentType: 'image/webp' };
    case 'heic':
    case 'heif':
      return { extension: 'heic', contentType: 'image/heic' };
    case 'jpeg':
    case 'jpg':
    default:
      return { extension: 'jpg', contentType: 'image/jpeg' };
  }
}

function isMissingVenueImagesTableError(error: any): boolean {
  if (!error) return false;
  const code = String(error.code ?? '').toUpperCase();
  const message = String(error.message ?? '').toLowerCase();
  return (
    code === 'PGRST205' ||
    message.includes("could not find the table 'public.venue_images'") ||
    (message.includes('venue_images') && message.includes('schema cache'))
  );
}

function isMissingStorageObjectError(error: any) {
  const message = String(error?.message ?? '').toLowerCase();
  const statusCode = String(error?.statusCode ?? error?.status ?? '');
  return (
    statusCode === '404' ||
    message.includes('not found') ||
    message.includes('does not exist') ||
    message.includes('not exist')
  );
}

async function getVenueOwnerRow(venueId: string): Promise<{
  venue: VenueOwnerRow | null;
  error: any;
}> {
  const { data, error } = await supabase
    .from('venues')
    .select('id, vendor_id, name')
    .eq('id', venueId)
    .single();

  return {
    venue: data as VenueOwnerRow | null,
    error,
  };
}

export async function getVenueImages(venueId: string): Promise<VenueImage[]> {
  const { data, error } = await supabase
    .from('venue_images')
    .select('*')
    .eq('venue_id', venueId)
    .order('is_cover', { ascending: false })
    .order('display_order', { ascending: true })
    .order('created_at', { ascending: true });

  if (error) {
    if (isMissingVenueImagesTableError(error)) {
      return [];
    }

    console.error('[venueImages] getVenueImages error:', error);
    return [];
  }

  return (data || []) as VenueImage[];
}

export async function getVenueCoverImage(venueId: string): Promise<VenueImage | null> {
  const images = await getVenueImages(venueId);
  return images.find((image) => image.is_cover) ?? images[0] ?? null;
}

export async function checkVenueOwnership(venueId: string): Promise<boolean> {
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) return false;

  const { venue, error } = await getVenueOwnerRow(venueId);

  if (error || !venue) {
    console.warn('[venueImages] checkVenueOwnership error:', error);
    return false;
  }

  return venue.vendor_id === user.id;
}

export async function uploadVenueImage(
  venueId: string,
  imageUri: string
): Promise<{ image: VenueImage | null; error: Error | null }> {
  let failingStep: VenueUploadDebugStep = 'auth';
  let currentUserId: string | null = null;
  let venue: VenueOwnerRow | null = null;
  let userMatchesVenueVendor = false;
  let storagePath: string | null = null;

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  currentUserId = user?.id ?? null;

  logVenueUploadDebug('auth', {
    userId: currentUserId,
    venueId,
    venueVendorId: null,
    userMatchesVenueVendor: null,
    storagePath: null,
    success: !authError && !!user,
    error: getErrorDebug(authError),
  });

  if (authError || !user) {
    const error = authError ?? new Error('Authentication required.');
    logVenueUploadDebug('final-error', {
      failedStep: failingStep,
      userId: currentUserId,
      venueId,
      venueVendorId: null,
      userMatchesVenueVendor: null,
      storagePath: null,
      error: getErrorDebug(error),
    });
    return { image: null, error: new Error('Authentication required.') };
  }

  failingStep = 'venue-owner-check';
  const { venue: venueRow, error: venueError } = await getVenueOwnerRow(venueId);
  venue = venueRow;
  userMatchesVenueVendor = !!venue && venue.vendor_id === user.id;

  logVenueUploadDebug('venue-owner-check', {
    userId: user.id,
    venueId,
    venueVendorId: venue?.vendor_id ?? null,
    venue: venue ? { id: venue.id, vendor_id: venue.vendor_id, name: venue.name } : null,
    userMatchesVenueVendor,
    storagePath: null,
    success: !venueError && !!venue && userMatchesVenueVendor,
    error: getErrorDebug(venueError),
  });

  if (!userMatchesVenueVendor) {
    const ownershipError = new Error('You can only upload photos for your own venues.');
    (ownershipError as Error & { code?: string }).code = venueError
      ? 'venue_owner_lookup_failed'
      : 'venue_owner_mismatch';
    logVenueUploadDebug('final-error', {
      failedStep: failingStep,
      userId: user.id,
      venueId,
      venueVendorId: venue?.vendor_id ?? null,
      userMatchesVenueVendor,
      storagePath: null,
      error: getErrorDebug(ownershipError),
    });
    return { image: null, error: ownershipError };
  }

  const uploadMeta = getImageUploadMeta(imageUri);
  storagePath = `${getVenueImagePath(user.id, venueId)}.${uploadMeta.extension}`;

  try {
    failingStep = 'file-prepare';
    let fileBuffer: ArrayBuffer;
    try {
      const base64 = await FileSystem.readAsStringAsync(imageUri, {
        encoding: 'base64',
      });
      fileBuffer = decode(base64);

      logVenueUploadDebug('file-prepare', {
        userId: user.id,
        venueId,
        venueVendorId: venue?.vendor_id ?? null,
        userMatchesVenueVendor,
        storagePath,
        success: true,
        error: null,
        contentType: uploadMeta.contentType,
        byteLength: fileBuffer.byteLength,
      });
    } catch (fileError) {
      logVenueUploadDebug('file-prepare', {
        userId: user.id,
        venueId,
        venueVendorId: venue?.vendor_id ?? null,
        userMatchesVenueVendor,
        storagePath,
        success: false,
        error: getErrorDebug(fileError),
        contentType: uploadMeta.contentType,
      });
      throw fileError;
    }

    failingStep = 'storage-upload';
    const { error: storageError } = await supabase.storage
      .from('venue-images')
      .upload(storagePath, fileBuffer, {
        contentType: uploadMeta.contentType,
        upsert: false,
      });

    logVenueUploadDebug('storage-upload', {
      userId: user.id,
      venueId,
      venueVendorId: venue?.vendor_id ?? null,
      userMatchesVenueVendor,
      storagePath,
      success: !storageError,
      error: getErrorDebug(storageError),
    });

    if (storageError) {
      throw storageError;
    }

    failingStep = 'public-url';
    const { data: publicUrlData } = supabase.storage
      .from('venue-images')
      .getPublicUrl(storagePath);

    logVenueUploadDebug('public-url', {
      userId: user.id,
      venueId,
      venueVendorId: venue?.vendor_id ?? null,
      userMatchesVenueVendor,
      storagePath,
      success: !!publicUrlData?.publicUrl,
      publicUrl: publicUrlData?.publicUrl ?? null,
      error: null,
    });

    if (!publicUrlData?.publicUrl) {
      throw new Error('Could not generate image URL.');
    }

    const { data: existingCover, error: coverError } = await supabase
      .from('venue_images')
      .select('id')
      .eq('venue_id', venueId)
      .eq('is_cover', true)
      .maybeSingle();

    if (coverError) {
      console.warn('[venueImages] uploadVenueImage cover lookup failed:', getErrorDebug(coverError));
    }

    const isCover = !existingCover?.id;

    failingStep = 'venue-images-insert';
    const { data, error: insertError } = await supabase
      .from('venue_images')
      .insert({
        venue_id: venueId,
        image_url: publicUrlData.publicUrl,
        storage_path: storagePath,
        is_cover: isCover,
        uploaded_by: user.id,
      })
      .select('*')
      .single();

    logVenueUploadDebug('venue-images-insert', {
      userId: user.id,
      venueId,
      venueVendorId: venue?.vendor_id ?? null,
      userMatchesVenueVendor,
      storagePath,
      success: !insertError && !!data,
      error: getErrorDebug(insertError),
      imageId: data?.id ?? null,
    });

    if (insertError || !data) {
      const { error: cleanupError } = await supabase.storage
        .from('venue-images')
        .remove([storagePath]);

      if (cleanupError && !isMissingStorageObjectError(cleanupError)) {
        console.warn('[venueImages] cleanup failed after DB insert error:', getErrorDebug(cleanupError));
      }

      throw insertError ?? new Error('Could not save image metadata.');
    }

    // Sync database venues.photos column with latest images
    failingStep = 'venues-photos-sync';
    await syncVenuePhotosColumn(venueId, {
      userId: user.id,
      venueVendorId: venue?.vendor_id ?? null,
      userMatchesVenueVendor,
      storagePath,
    });

    return { image: data as VenueImage, error: null };
  } catch (err: any) {
    logVenueUploadDebug('final-error', {
      failedStep: failingStep,
      userId: user.id,
      venueId,
      venueVendorId: venue?.vendor_id ?? null,
      userMatchesVenueVendor,
      storagePath,
      error: getErrorDebug(err),
    });
    console.warn('[venueImages] uploadVenueImage failed:', {
      failedStep: failingStep,
      userId: user.id,
      venueId,
      venueVendorId: venue?.vendor_id ?? null,
      userMatchesVenueVendor,
      storagePath,
      error: getErrorDebug(err),
    });
    return {
      image: null,
      error: err instanceof Error ? err : new Error(getErrorDebug(err)?.message ?? 'Upload failed'),
    };
  }
}

export async function deleteVenueImage(
  imageId: string,
  storagePath: string
): Promise<{ success: boolean; error: Error | null }> {
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { success: false, error: new Error('Authentication required.') };
  }

  const { data: imageRow, error: imageError } = await supabase
    .from('venue_images')
    .select('venue_id, is_cover')
    .eq('id', imageId)
    .single();

  if (imageError || !imageRow) {
    return { success: false, error: imageError ?? new Error('Image record not found.') };
  }

  const isOwner = await checkVenueOwnership(imageRow.venue_id);
  if (!isOwner) {
    return { success: false, error: new Error('Only the venue owner can delete images.') };
  }

  try {
    const { error: deleteError } = await supabase.storage
      .from('venue-images')
      .remove([storagePath]);

    if (deleteError && !isMissingStorageObjectError(deleteError)) {
      throw deleteError;
    }

    const { error: dbError } = await supabase
      .from('venue_images')
      .delete()
      .eq('id', imageId);

    if (dbError) {
      return { success: false, error: dbError }; 
    }

    // Sync database venues.photos column with latest images
    await syncVenuePhotosColumn(imageRow.venue_id);

    if (imageRow.is_cover) {
      const { data: remainingImages, error: remainingError } = await supabase
        .from('venue_images')
        .select('id')
        .eq('venue_id', imageRow.venue_id)
        .order('display_order', { ascending: true })
        .order('created_at', { ascending: true })
        .limit(1);

      if (remainingError) {
        return { success: false, error: remainingError };
      }

      const nextCoverId = remainingImages?.[0]?.id;
      if (nextCoverId) {
        const { error: promoteError } = await supabase
          .from('venue_images')
          .update({ is_cover: true })
          .eq('id', nextCoverId)
          .eq('venue_id', imageRow.venue_id);

        if (promoteError) {
          return { success: false, error: promoteError };
        }

        // Sync again because cover is updated
        await syncVenuePhotosColumn(imageRow.venue_id);
      }
    }

    return { success: true, error: null };
  } catch (err: any) {
    return { success: false, error: err instanceof Error ? err : new Error('Delete failed') };
  }
}

export async function setCoverImage(
  venueId: string,
  imageId: string
): Promise<{ success: boolean; error: Error | null }> {
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { success: false, error: new Error('Authentication required.') };
  }

  const isOwner = await checkVenueOwnership(venueId);
  if (!isOwner) {
    return { success: false, error: new Error('Only the venue owner can change the cover image.') };
  }

  try {
    const { error: resetError } = await supabase
      .from('venue_images')
      .update({ is_cover: false })
      .eq('venue_id', venueId);

    if (resetError) {
      throw resetError;
    }

    const { error: setError } = await supabase
      .from('venue_images')
      .update({ is_cover: true })
      .eq('id', imageId)
      .eq('venue_id', venueId);

    if (setError) {
      throw setError;
    }

    // Sync database venues.photos column with latest images
    await syncVenuePhotosColumn(venueId);

    return { success: true, error: null };
  } catch (err: any) {
    return { success: false, error: err instanceof Error ? err : new Error('Could not set cover image.') };
  }
}

export async function reorderVenueImages(
  venueId: string,
  orderedImageIds: string[]
): Promise<{ success: boolean; error: Error | null }> {
  const isOwner = await checkVenueOwnership(venueId);
  if (!isOwner) {
    return { success: false, error: new Error('Only the venue owner can reorder images.') };
  }

  try {
    const updates = orderedImageIds.map((id, index) =>
      supabase
        .from('venue_images')
        .update({ display_order: index })
        .eq('id', id)
        .eq('venue_id', venueId)
    );

    const results = await Promise.all(updates);
    const failed = results.find((result) => result.error);
    if (failed?.error) {
      throw failed.error;
    }

    // Sync database venues.photos column with latest images
    await syncVenuePhotosColumn(venueId);

    return { success: true, error: null };
  } catch (err: any) {
    return { success: false, error: err instanceof Error ? err : new Error('Could not reorder images.') };
  }
}
