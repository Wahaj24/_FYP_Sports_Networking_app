import { supabase } from '@/utils/supabase';
import { apiRequest } from '@/services/apiClient';

export interface Venue {
  id: string;
  name: string;
  address: string;
  phone?: string;
  city: string;
  latitude?: number;
  longitude?: number;
  google_maps_url?: string;
  google_maps_embed_url?: string;
  rating?: number;
  reviews_count?: number;
  sports?: string[];
  hours?: string;
  surface_type?: string;
  capacity?: number;
  photos?: string[];
  created_at: string;
  price_per_hour?: number;
  open_time?: string;
  close_time?: string;
  vendor_id?: string;
}

export interface VenueSearchFilters {
  sport?: string;
  minRating?: number;
  city?: string;
}

export interface VenueBookingInput {
  venueId: string;
  startsAt: string;
  durationMinutes: number;
  matchId?: string | null;
}

export interface VenueSlot {
  id: string;
  venue_id: string;
  date: string;
  start_time: string;
  end_time: string;
  status: 'available' | 'booked' | 'blocked' | 'cancelled';
  created_by?: string | null;
  created_at: string;
}

export interface VenueBooking {
  id: string;
  venue_id: string;
  user_id: string;
  match_id?: string | null;
  starts_at: string;
  duration_minutes: number;
  status: 'pending' | 'confirmed' | 'cancelled' | 'completed';
  total_price: number;
  payment_status: 'unpaid' | 'paid';
  cancelled_at?: string | null;
  cancel_reason?: string | null;
  cancelled_by?: 'user' | 'vendor' | 'host' | null;
  created_at: string;
  venue?: Venue;
  slot?: VenueSlot;
}

type VenueBookingRpcResult = {
  success: boolean;
  booking_id?: string;
  total_price?: number;
  error?: string;
  message?: string;
};

type VenueBookingActionResult = {
  success: boolean;
  total_price?: number;
  error?: string;
  errorCode?: string;
};

export function normalizeVenueRow(row: any): Venue {
  const venueImages = Array.isArray(row.venue_images)
    ? row.venue_images
        .filter((img: any) => img?.image_url)
        .sort((a: any, b: any) => {
          if (a.is_cover && !b.is_cover) return -1;
          if (!a.is_cover && b.is_cover) return 1;
          const orderA = Number(a.display_order ?? 0);
          const orderB = Number(b.display_order ?? 0);
          if (orderA !== orderB) return orderA - orderB;
          return new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
        })
        .map((img: any) => img.image_url)
    : [];

  const legacyPhotos = Array.isArray(row.photos)
    ? row.photos.filter(Boolean)
    : row.image_url
    ? [row.image_url]
    : [];

  return {
    ...row,
    photos: venueImages.length > 0 ? venueImages : legacyPhotos,
  };
}

function isMissingVenueImagesTableError(error: any): boolean {
  if (!error) return false;
  const code = String(error.code ?? '').toUpperCase();
  const message = String(error.message ?? '').toLowerCase();
  return (
    code === 'PGRST205' ||
    message.includes("could not find the table 'public.venue_images'") ||
    message.includes('venue_images') && message.includes('schema cache')
  );
}

async function fetchVenueImagesForVenueIds(venueIds: string[]): Promise<Record<string, any[]>> {
  if (!venueIds?.length) {
    return {};
  }

  const { data, error } = await supabase
    .from('venue_images')
    .select('*')
    .in('venue_id', venueIds);

  if (error) {
    if (isMissingVenueImagesTableError(error)) {
      return {};
    }

    console.error('Error fetching venue images:', error);
    return {};
  }

  return (data || []).reduce((grouped: Record<string, any[]>, image: any) => {
    const venueId = String(image.venue_id ?? '');
    if (!venueId) return grouped;
    if (!grouped[venueId]) grouped[venueId] = [];
    grouped[venueId].push(image);
    return grouped;
  }, {});
}

export async function attachVenueImagesToVenueRows(rows: any[]): Promise<Venue[]> {
  if (!rows?.length) {
    return [];
  }

  const venueIds = rows
    .map((row: any) => row?.id)
    .filter((id: any): id is string => typeof id === 'string');

  const imagesByVenueId = await fetchVenueImagesForVenueIds(venueIds);

  return rows.map((row: any) =>
    normalizeVenueRow({
      ...row,
      venue_images: imagesByVenueId[row.id] || [],
    })
  );
}

export async function enrichBookingVenuesWithImages(bookings: any[]): Promise<VenueBooking[]> {
  if (!bookings?.length) {
    return [];
  }

  const venueIds = bookings
    .map((booking: any) => booking?.venue?.id)
    .filter((id: any): id is string => typeof id === 'string');

  const imagesByVenueId = await fetchVenueImagesForVenueIds(venueIds);

  return bookings.map((booking: any) => {
    if (!booking?.venue) {
      return booking;
    }

    return {
      ...booking,
      venue: normalizeVenueRow({
        ...booking.venue,
        venue_images: imagesByVenueId[booking.venue.id] || [],
      }),
    };
  });
}

// Get all venues
export async function getVenues(): Promise<Venue[]> {
  const apiResponse = await apiRequest<Venue[]>("/api/venues", { method: "GET" });
  if (apiResponse) {
    if (apiResponse.error) throw apiResponse.error;
    return attachVenueImagesToVenueRows(apiResponse.data || []);
  }

  const { data, error } = await supabase
    .from('venues')
    .select('*')
    .is('deleted_at', null)
    .order('rating', { ascending: false });

  if (error) {
    console.error('Error fetching venues:', error);
    throw error;
  }

  return attachVenueImagesToVenueRows(data || []);
}

// Get venue by ID
export async function getVenueById(id: string): Promise<Venue | null> {
  const apiResponse = await apiRequest<Venue>(
    `/api/venues/${encodeURIComponent(id)}`,
    { method: "GET" }
  );
  if (apiResponse) {
    if (apiResponse.error) {
      return null;
    }
    if (!apiResponse.data) {
      return null;
    }
    const [venue] = await attachVenueImagesToVenueRows([apiResponse.data]);
    return venue ?? null;
  }

  const { data, error } = await supabase
    .from('venues')
    .select('*')
    .eq('id', id)
    .is('deleted_at', null)
    .maybeSingle();

  if (error) {
    console.error('Error fetching venue:', error);
    return null;
  }

  if (!data) {
    return null;
  }

  const [venue] = await attachVenueImagesToVenueRows([data]);
  return venue ?? null;
}

// Search venues by sport
export async function searchVenuesBySport(sport: string): Promise<Venue[]> {
  const apiResponse = await apiRequest<Venue[]>(
    `/api/venues/search?sport=${encodeURIComponent(sport)}`,
    { method: "GET" }
  );
  if (apiResponse) {
    if (apiResponse.error) throw apiResponse.error;
    return attachVenueImagesToVenueRows(apiResponse.data || []);
  }

  const { data, error } = await supabase
    .from('venues')
    .select('*')
    .is('deleted_at', null)
    .contains('sports', [sport])
    .order('rating', { ascending: false });

  if (error) {
    console.error('Error searching venues by sport:', error);
    throw error;
  }

  return attachVenueImagesToVenueRows(data || []);
}

// Search venues by city
export async function searchVenuesByCity(city: string): Promise<Venue[]> {
  const apiResponse = await apiRequest<Venue[]>(
    `/api/venues/search?city=${encodeURIComponent(city)}`,
    { method: "GET" }
  );
  if (apiResponse) {
    if (apiResponse.error) throw apiResponse.error;
    return attachVenueImagesToVenueRows(apiResponse.data || []);
  }

  const { data, error } = await supabase
    .from('venues')
    .select('*')
    .is('deleted_at', null)
    .eq('city', city)
    .order('rating', { ascending: false });

  if (error) {
    console.error('Error searching venues by city:', error);
    throw error;
  }

  return attachVenueImagesToVenueRows(data || []);
}

// Search venues with multiple filters
export async function searchVenues(filters: VenueSearchFilters): Promise<Venue[]> {
  const params: string[] = [];
  if (filters.sport) params.push(`sport=${encodeURIComponent(filters.sport)}`);
  if (filters.city) params.push(`city=${encodeURIComponent(filters.city)}`);
  if (filters.minRating !== undefined) {
    params.push(`minRating=${encodeURIComponent(String(filters.minRating))}`);
  }

  const apiResponse = await apiRequest<Venue[]>(
    `/api/venues/search${params.length ? `?${params.join("&")}` : ""}`,
    { method: "GET" }
  );
  if (apiResponse) {
    if (apiResponse.error) throw apiResponse.error;
    return attachVenueImagesToVenueRows(apiResponse.data || []);
  }

  let query = supabase.from('venues').select('*').is('deleted_at', null);

  if (filters.sport) {
    query = query.contains('sports', [filters.sport]);
  }

  if (filters.city) {
    query = query.eq('city', filters.city);
  }

  if (filters.minRating) {
    query = query.gte('rating', filters.minRating);
  }

  const { data, error } = await query.order('rating', { ascending: false });

  if (error) {
    console.error('Error searching venues:', error);
    throw error;
  }

  return attachVenueImagesToVenueRows(data || []);
}

/** Cancel a booking. Works for both the booking owner and the venue vendor. */
export async function cancelBooking(
  bookingId: string,
  cancelReason?: string,
  cancelledBy?: 'user' | 'vendor'
): Promise<{
  success: boolean;
  error?: string;
}> {
  const { data, error } = await supabase.rpc('cancel_venue_booking', {
    p_booking_id: bookingId,
    p_cancel_reason: cancelReason || null,
    p_cancelled_by: cancelledBy || null,
  });

  if (error) {
    console.error('cancelBooking RPC error:', error);
    return { success: false, error: error.message };
  }

  return data as any;
}

// Get venues near a location (simple distance calculation)
export async function getVenuesNearLocation(
  latitude: number,
  longitude: number,
  radiusKm: number = 10
): Promise<Venue[]> {
  const query = `latitude=${encodeURIComponent(String(latitude))}&longitude=${encodeURIComponent(
    String(longitude)
  )}&radiusKm=${encodeURIComponent(String(radiusKm))}`;

  const apiResponse = await apiRequest<Venue[]>(
    `/api/venues/near?${query}`,
    { method: "GET" }
  );
  if (apiResponse) {
    if (apiResponse.error) throw apiResponse.error;
    return attachVenueImagesToVenueRows(apiResponse.data || []);
  }

  const { data, error } = await supabase
    .from('venues')
    .select('*')
    .not('latitude', 'is', null)
    .not('longitude', 'is', null);

  if (error) {
    console.error('Error fetching venues:', error);
    throw error;
  }

  // Filter venues within radius using Haversine formula
  const venuesInRadius = (data || []).filter((venue) => {
    if (!venue.latitude || !venue.longitude) return false;

    const R = 6371; // Earth's radius in km
    const dLat = toRad(Number(venue.latitude) - latitude);
    const dLon = toRad(Number(venue.longitude) - longitude);
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(toRad(latitude)) *
      Math.cos(toRad(Number(venue.latitude))) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    const distance = R * c;

    return distance <= radiusKm;
  });

  return venuesInRadius.sort((a, b) => (b.rating || 0) - (a.rating || 0));
}

function toRad(degrees: number): number {
  return degrees * (Math.PI / 180);
}

// Get popular venues by rating
export async function getPopularVenues(limit: number = 10): Promise<Venue[]> {
  const apiResponse = await apiRequest<Venue[]>(
    `/api/venues/popular?limit=${encodeURIComponent(String(limit))}`,
    { method: "GET" }
  );
  if (apiResponse) {
    if (apiResponse.error) throw apiResponse.error;
    return attachVenueImagesToVenueRows(apiResponse.data || []);
  }

  const { data, error } = await supabase
    .from('venues')
    .select('*')
    .is('deleted_at', null)
    .order('rating', { ascending: false })
    .limit(limit);

  if (error) {
    console.error('Error fetching popular venues:', error);
    throw error;
  }

  return attachVenueImagesToVenueRows(data || []);
}

// Get all unique sports available at venues
export async function getAllAvailableSports(): Promise<string[]> {
  const apiResponse = await apiRequest<string[]>("/api/venues/sports", {
    method: "GET",
  });
  if (apiResponse) {
    if (apiResponse.error) return [];
    return apiResponse.data || [];
  }

  const { data, error } = await supabase
    .from('venues')
    .select('sports');

  if (error) {
    console.error('Error fetching sports:', error);
    return [];
  }

  const sportsSet = new Set<string>();
  (data || []).forEach((venue) => {
    if (venue.sports && Array.isArray(venue.sports)) {
      venue.sports.forEach((sport) => sportsSet.add(sport));
    }
  });

  return Array.from(sportsSet).sort();
}

export async function createVenueBooking(input: VenueBookingInput) {
  const apiResponse = await apiRequest<any>("/api/venue-bookings", {
    method: "POST",
    body: JSON.stringify(input),
  });
  if (apiResponse) {
    return { data: apiResponse.data, error: apiResponse.error };
  }

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { data: null, error: authError ?? new Error('You must be logged in') };
  }

  const startsAt = new Date(input.startsAt);
  if (Number.isNaN(startsAt.getTime())) {
    return { data: null, error: new Error('Invalid booking start time') };
  }

  const date = startsAt.toISOString().slice(0, 10);
  const time = startsAt.toTimeString().slice(0, 8);

  const { data: slot, error: slotError } = await supabase
    .from('venue_slots')
    .select('*')
    .eq('venue_id', input.venueId)
    .eq('date', date)
    .eq('start_time', time)
    .maybeSingle();

  if (slotError) {
    return { data: null, error: slotError };
  }

  let resolvedSlot = slot;
  if (!resolvedSlot) {
    const { error: ensureError } = await supabase.rpc('ensure_venue_slots_for_date', {
      p_venue_id: input.venueId,
      p_date: date,
    });

    if (ensureError) {
      return { data: null, error: ensureError };
    }

    const { data: createdSlot, error: createdSlotError } = await supabase
      .from('venue_slots')
      .select('*')
      .eq('venue_id', input.venueId)
      .eq('date', date)
      .eq('start_time', time)
      .maybeSingle();

    if (createdSlotError) {
      return { data: null, error: createdSlotError };
    }

    if (!createdSlot) {
      return { data: null, error: new Error('Slot not found for booking') };
    }

    resolvedSlot = createdSlot;
  }

  const bookingResult = await runVenueBookingRpc(resolvedSlot.id, user.id);

  if (!bookingResult.success) {
    return {
      data: null,
      error: createVenueBookingError(bookingResult.error, bookingResult.errorCode),
    };
  }

  return { data: bookingResult, error: null };
}

export async function getMyVenueBookings() {
  const apiResponse = await apiRequest<any[]>("/api/venue-bookings", {
    method: "GET",
  });
  if (apiResponse) {
    return { data: apiResponse.data ?? [], error: apiResponse.error };
  }

  return supabase
    .from('venue_bookings')
    .select('id, venue_id, match_id, starts_at, duration_minutes, status, total_price, payment_status, created_at, cancel_reason, cancelled_by')
    .order('starts_at', { ascending: true });
}

export async function getMyBookings(): Promise<VenueBooking[]> {
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) {
    return [];
  }

  const { data, error } = await supabase
    .from('venue_bookings')
    .select(`
      id, venue_id, user_id, match_id, slot_id, starts_at, duration_minutes,
      status, total_price, payment_status, created_at,
      cancelled_at, cancel_reason, cancelled_by,
      venue:venues(*),
      slot:venue_slots(*)
    `)
    .eq('user_id', user.id)
    .order('starts_at', { ascending: false });

  if (error) {
    console.error('Error fetching getMyBookings:', error);
    return [];
  }

  return enrichBookingVenuesWithImages(data || []);
}

let bookingsSubscriptionCounter = 0;

export function subscribeToMyBookings(userId: string, callback: () => void): () => void {
  bookingsSubscriptionCounter++;
  const channelName = `my_bookings:${userId}:${bookingsSubscriptionCounter}`;

  // Remove any stale channel with the same name before creating a new one.
  const existing = supabase.getChannels().find(
    (c) => c.topic === `realtime:${channelName}`
  );
  if (existing) {
    void supabase.removeChannel(existing);
  }

  const channel = supabase
    .channel(channelName)
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'venue_bookings',
        filter: `user_id=eq.${userId}`,
      },
      () => {
        callback();
      }
    )
    .subscribe();

  return () => {
    void supabase.removeChannel(channel);
  };
}

export async function getSlotsByVenueAndDate(venueId: string, dateStr: string): Promise<VenueSlot[]> {
  await supabase.rpc('ensure_venue_slots_for_date', {
    p_venue_id: venueId,
    p_date: dateStr,
  });

  const { data, error } = await supabase
    .from('venue_slots')
    .select('*')
    .eq('venue_id', venueId)
    .eq('date', dateStr)
    .order('start_time', { ascending: true });

  if (error) {
    console.error('Error in getSlotsByVenueAndDate:', error);
    return [];
  }
  return data || [];
}

export async function resolveVenueSlotForAction(slot: VenueSlot): Promise<VenueSlot | null> {
  const { data, error } = await supabase
    .from('venue_slots')
    .select('*')
    .eq('id', slot.id)
    .single();
  if (error || !data) {
    return null;
  }
  return data as VenueSlot;
}

let slotSubscriptionCounter = 0;

export function subscribeToVenueSlots(
  venueId: string,
  dateStr: string,
  callback: (slots: VenueSlot[]) => void
): () => void {
  slotSubscriptionCounter++;
  const channelName = `venue_slots:${venueId}:${dateStr}:${slotSubscriptionCounter}`;

  // Remove any stale channel to avoid "cannot add callbacks after subscribe()" error
  const existing = supabase.getChannels().find(
    (c) => c.topic === `realtime:${channelName}`
  );
  if (existing) {
    void supabase.removeChannel(existing);
  }

  const channel = supabase
    .channel(channelName)
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'venue_slots',
        filter: `venue_id=eq.${venueId}`,
      },
      async () => {
        const slots = await getSlotsByVenueAndDate(venueId, dateStr);
        callback(slots);
      }
    )
    .subscribe();

  return () => {
    void supabase.removeChannel(channel);
  };
}

export async function bookSlot(slotId: string): Promise<VenueBookingActionResult> {
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return {
      success: false,
      error: authError?.message ?? 'You must be logged in to book this slot.',
      errorCode: 'not_authenticated',
    };
  }

  return runVenueBookingRpc(slotId, user.id);
}

function createVenueBookingError(message?: string, code?: string) {
  const error = new Error(message || 'Unable to book this slot. Please try again.');
  (error as Error & { code?: string }).code = code;
  return error;
}

async function runVenueBookingRpc(slotId: string, userId: string): Promise<VenueBookingActionResult> {
  const { data, error } = await supabase.rpc('book_venue_slot_atomic', {
    slot_id_input: slotId,
    user_id_input: userId,
  });

  if (error) {
    const errorCode = String((error as any)?.code ?? '');
    const errorMessage = String(error.message ?? '');
    const isMissingRpc =
      errorCode === 'PGRST202' ||
      errorMessage.toLowerCase().includes('book_venue_slot_atomic');

    if (__DEV__ && isMissingRpc) {
      console.error(
        '[venues] Missing RPC public.book_venue_slot_atomic(slot_id_input uuid, user_id_input uuid). ' +
        'Check that the migration is applied in the public schema and Supabase schema cache is refreshed.',
        error
      );
    } else {
      console.error('book_venue_slot_atomic RPC error:', error);
    }

    return {
      success: false,
      error: 'Unable to book this slot. Please try again.',
      errorCode: isMissingRpc ? 'rpc_missing' : errorCode || 'rpc_error',
    };
  }

  const result = (data ?? {}) as VenueBookingRpcResult;

  if (!result.success) {
    return {
      success: false,
      error: 'Unable to book this slot. Please try again.',
      errorCode: result.error || 'booking_failed',
    };
  }

  return {
    success: true,
    total_price: result.total_price,
  };
}

export async function getAllVenueCities(): Promise<string[]> {
  const { data, error } = await supabase
    .from('venues')
    .select('city');

  if (error) {
    console.error('Error fetching venue cities:', error);
    return [];
  }

  const cities = new Set<string>();
  (data || []).forEach((v) => {
    if (v.city) {
      cities.add(v.city);
    }
  });

  return Array.from(cities).sort();
}

export function formatVenueHours(
  open_time?: string | null,
  close_time?: string | null,
  hoursStr?: string | null
): string {
  if (open_time && close_time) {
    const format12Hour = (timeStr: string) => {
      const [h, m] = timeStr.split(':').map(Number);
      const period = h >= 12 ? 'PM' : 'AM';
      const hour = h % 12 || 12;
      return `${hour}:${m.toString().padStart(2, '0')} ${period}`;
    };
    return `${format12Hour(open_time)} – ${format12Hour(close_time)}`;
  }

  if ((open_time && !close_time) || (!open_time && close_time)) {
    return "Hours not available";
  }

  if (!open_time && !close_time && hoursStr === "Open 24 hours") {
    return "Open 24 hours";
  }

  return "Hours not available";
}
