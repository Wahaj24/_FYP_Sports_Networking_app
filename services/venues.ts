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
  status: 'available' | 'booked' | 'blocked';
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


// Get all venues
export async function getVenues(): Promise<Venue[]> {
  const apiResponse = await apiRequest<Venue[]>("/api/venues", { method: "GET" });
  if (apiResponse) {
    if (apiResponse.error) throw apiResponse.error;
    return apiResponse.data || [];
  }

  const { data, error } = await supabase
    .from('venues')
    .select('*')
    .order('rating', { ascending: false });

  if (error) {
    console.error('Error fetching venues:', error);
    throw error;
  }

  return data || [];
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
    return apiResponse.data || null;
  }

  const { data, error } = await supabase
    .from('venues')
    .select('*')
    .eq('id', id)
    .single();

  if (error) {
    console.error('Error fetching venue:', error);
    return null;
  }

  return data;
}

// Search venues by sport
export async function searchVenuesBySport(sport: string): Promise<Venue[]> {
  const apiResponse = await apiRequest<Venue[]>(
    `/api/venues/search?sport=${encodeURIComponent(sport)}`,
    { method: "GET" }
  );
  if (apiResponse) {
    if (apiResponse.error) throw apiResponse.error;
    return apiResponse.data || [];
  }

  const { data, error } = await supabase
    .from('venues')
    .select('*')
    .contains('sports', [sport])
    .order('rating', { ascending: false });

  if (error) {
    console.error('Error searching venues by sport:', error);
    throw error;
  }

  return data || [];
}

// Search venues by city
export async function searchVenuesByCity(city: string): Promise<Venue[]> {
  const apiResponse = await apiRequest<Venue[]>(
    `/api/venues/search?city=${encodeURIComponent(city)}`,
    { method: "GET" }
  );
  if (apiResponse) {
    if (apiResponse.error) throw apiResponse.error;
    return apiResponse.data || [];
  }

  const { data, error } = await supabase
    .from('venues')
    .select('*')
    .eq('city', city)
    .order('rating', { ascending: false });

  if (error) {
    console.error('Error searching venues by city:', error);
    throw error;
  }

  return data || [];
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
    return apiResponse.data || [];
  }

  let query = supabase.from('venues').select('*');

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

  return data || [];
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
    return apiResponse.data || [];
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
    return apiResponse.data || [];
  }

  const { data, error } = await supabase
    .from('venues')
    .select('*')
    .order('rating', { ascending: false })
    .limit(limit);

  if (error) {
    console.error('Error fetching popular venues:', error);
    throw error;
  }

  return data || [];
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

  const { data: existing, error: checkError } = await supabase
    .from('venue_bookings')
    .select('id')
    .eq('venue_id', input.venueId)
    .eq('starts_at', input.startsAt)
    .in('status', ['pending', 'confirmed'])
    .maybeSingle();

  if (checkError) {
    return { data: null, error: checkError };
  }

  if (existing) {
    return { data: null, error: new Error('This venue is already booked at that time') };
  }

  return supabase
    .from('venue_bookings')
    .insert({
      venue_id: input.venueId,
      user_id: user.id,
      match_id: input.matchId ?? null,
      starts_at: input.startsAt,
      duration_minutes: input.durationMinutes,
      status: 'confirmed',
    })
    .select('id, status')
    .single();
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

  return (data || []) as unknown as VenueBooking[];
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

export async function bookSlot(slotId: string): Promise<{ success: boolean; total_price?: number; error?: string }> {
  const { data, error } = await supabase.rpc('book_venue_slot', {
    p_slot_id: slotId,
  });

  if (error) {
    console.error('bookSlot error:', error);
    return { success: false, error: error.message };
  }

  return data as any;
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

