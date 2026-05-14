import { supabase } from '@/utils/supabase';

// ================================================================
// TYPES
// ================================================================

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
  price_per_hour?: number;
  open_time?: string;
  close_time?: string;
  vendor_id?: string;
  created_at: string;
}

export type SlotStatus = 'available' | 'booked' | 'blocked';
export type BookingStatus = 'pending' | 'confirmed' | 'cancelled' | 'completed';
export type PaymentStatus = 'unpaid' | 'paid' | 'refunded';

export interface VenueSlot {
  id: string;
  venue_id: string;
  date: string;
  start_time: string;
  end_time: string;
  status: SlotStatus;
  created_by?: string;
  created_at: string;
}

export interface VenueBooking {
  id: string;
  venue_id: string;
  slot_id?: string;
  user_id: string;
  match_id?: string;
  starts_at: string;
  duration_minutes: number;
  status: BookingStatus;
  total_price?: number;
  payment_status?: PaymentStatus;
  cancelled_at?: string;
  created_at: string;
  // joined fields
  venue?: { name: string; address: string; photos?: string[] };
  slot?: { date: string; start_time: string; end_time: string };
  user?: { full_name: string; avatar_url?: string };
}

export interface VenueSearchFilters {
  sport?: string;
  minRating?: number;
  city?: string;
}

// Legacy type kept for backwards compat
export interface VenueBookingInput {
  venueId: string;
  startsAt: string;
  durationMinutes: number;
  matchId?: string | null;
}

// ================================================================
// VENUE QUERIES (existing, preserved)
// ================================================================

export async function getVenues(): Promise<Venue[]> {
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

export async function getVenueById(id: string): Promise<Venue | null> {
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

export async function searchVenuesBySport(sport: string): Promise<Venue[]> {
  const { data, error } = await supabase
    .from('venues')
    .select('*')
    .contains('sports', [sport])
    .order('rating', { ascending: false });

  if (error) throw error;
  return data || [];
}

export async function searchVenuesByCity(city: string): Promise<Venue[]> {
  const { data, error } = await supabase
    .from('venues')
    .select('*')
    .eq('city', city)
    .order('rating', { ascending: false });

  if (error) throw error;
  return data || [];
}

export async function searchVenues(filters: VenueSearchFilters): Promise<Venue[]> {
  let query = supabase.from('venues').select('*');

  if (filters.sport) query = query.contains('sports', [filters.sport]);
  if (filters.city) query = query.eq('city', filters.city);
  if (filters.minRating) query = query.gte('rating', filters.minRating);

  const { data, error } = await query.order('rating', { ascending: false });
  if (error) throw error;
  return data || [];
}

export async function getPopularVenues(limit: number = 10): Promise<Venue[]> {
  const { data, error } = await supabase
    .from('venues')
    .select('*')
    .order('rating', { ascending: false })
    .limit(limit);

  if (error) throw error;
  return data || [];
}

export async function getAllAvailableSports(): Promise<string[]> {
  const { data, error } = await supabase.from('venues').select('sports');
  if (error) return [];

  const sportsSet = new Set<string>();
  (data || []).forEach((venue) => {
    if (venue.sports && Array.isArray(venue.sports)) {
      venue.sports.forEach((sport: string) => sportsSet.add(sport));
    }
  });
  return Array.from(sportsSet).sort();
}

export async function getAllVenueCities(): Promise<string[]> {
  const { data, error } = await supabase.from('venues').select('city');
  if (error) return [];

  const citySet = new Set<string>();
  (data || []).forEach((v) => { if (v.city) citySet.add(v.city); });
  return Array.from(citySet).sort();
}

// ================================================================
// SLOT QUERIES (new)
// ================================================================

/** Fetch all slots for a venue on a specific date (YYYY-MM-DD) */
export async function getSlotsByVenueAndDate(
  venueId: string,
  date: string
): Promise<VenueSlot[]> {
  if (!date || date.trim() === '') {
    console.warn('getSlotsByVenueAndDate called with empty date');
    return [];
  }

  const { data, error } = await supabase
    .from('venue_slots')
    .select('*')
    .eq('venue_id', venueId)
    .eq('date', date)
    .order('start_time', { ascending: true });

  if (error) {
    console.error('Error fetching slots:', error);
    return [];
  }
  return data || [];
}

// ================================================================
// BOOKING ACTIONS (new — via Supabase RPC)
// ================================================================

/** Book an available slot. Returns the booking result or an error. */
export async function bookSlot(slotId: string): Promise<{
  success: boolean;
  booking_id?: string;
  total_price?: number;
  venue_name?: string;
  date?: string;
  start_time?: string;
  end_time?: string;
  error?: string;
}> {
  const { data, error } = await supabase.rpc('book_venue_slot', {
    p_slot_id: slotId,
  });

  if (error) {
    console.error('bookSlot RPC error:', error);
    if (error.code === '23505') return { success: false, error: 'slot_not_available' };
    return { success: false, error: error.message };
  }

  return data as any;
}

/** Cancel a booking. Works for both the booking owner and the venue vendor. */
export async function cancelBooking(bookingId: string): Promise<{
  success: boolean;
  error?: string;
}> {
  const { data, error } = await supabase.rpc('cancel_venue_booking', {
    p_booking_id: bookingId,
  });

  if (error) {
    console.error('cancelBooking RPC error:', error);
    return { success: false, error: error.message };
  }

  return data as any;
}

// ================================================================
// USER BOOKING HISTORY (new)
// ================================================================

export async function getMyBookings(): Promise<VenueBooking[]> {
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) return [];

  const { data, error } = await supabase
    .from('venue_bookings')
    .select(`
      *,
      venue:venues(name, address, photos),
      slot:venue_slots(date, start_time, end_time)
    `)
    .eq('user_id', user.id)
    .order('starts_at', { ascending: false });

  if (error) {
    console.error('Error fetching my bookings:', error);
    return [];
  }

  return (data || []) as VenueBooking[];
}

// ================================================================
// REALTIME SUBSCRIPTIONS (new)
// ================================================================

/**
 * Subscribe to live venue_slots changes for a venue on a date.
 * Returns an unsubscribe function.
 */
export function subscribeToVenueSlots(
  venueId: string,
  date: string,
  onUpdate: (slots: VenueSlot[]) => void
): () => void {
  const channel = supabase
    .channel(`venue_slots:${venueId}:${date}-${Math.random().toString(36).substring(7)}`)
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'venue_slots',
        filter: `venue_id=eq.${venueId}`,
      },
      async () => {
        // Re-fetch all slots on any change
        const slots = await getSlotsByVenueAndDate(venueId, date);
        onUpdate(slots);
      }
    )
    .subscribe();

  return () => {
    supabase.removeChannel(channel);
  };
}

/**
 * Subscribe to live venue_bookings changes for a user.
 * Returns an unsubscribe function.
 */
export function subscribeToMyBookings(
  userId: string,
  onUpdate: () => void
): () => void {
  const channel = supabase
    .channel(`venue_bookings:user:${userId}-${Math.random().toString(36).substring(7)}`)
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'venue_bookings',
        filter: `user_id=eq.${userId}`,
      },
      onUpdate
    )
    .subscribe();

  return () => {
    supabase.removeChannel(channel);
  };
}

// ================================================================
// LEGACY FUNCTION (kept for backwards compat with old screens)
// ================================================================

/** @deprecated Use bookSlot(slotId) instead */
export async function createVenueBooking(input: VenueBookingInput) {
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { data: null, error: authError ?? new Error('You must be logged in') };
  }

  const { data: existing } = await supabase
    .from('venue_bookings')
    .select('id')
    .eq('venue_id', input.venueId)
    .eq('starts_at', input.startsAt)
    .in('status', ['pending', 'confirmed'])
    .maybeSingle();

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

/** @deprecated Use getMyBookings() instead */
export async function getMyVenueBookings() {
  return supabase
    .from('venue_bookings')
    .select('id, venue_id, match_id, starts_at, duration_minutes, status, created_at')
    .order('starts_at', { ascending: true });
}

// Haversine helper (kept for getVenuesNearLocation)
function toRad(degrees: number): number {
  return degrees * (Math.PI / 180);
}

export async function getVenuesNearLocation(
  latitude: number,
  longitude: number,
  radiusKm: number = 10
): Promise<Venue[]> {
  const { data, error } = await supabase
    .from('venues')
    .select('*')
    .not('latitude', 'is', null)
    .not('longitude', 'is', null);

  if (error) throw error;

  return ((data || []) as Venue[])
    .filter((venue) => {
      if (!venue.latitude || !venue.longitude) return false;
      const R = 6371;
      const dLat = toRad(Number(venue.latitude) - latitude);
      const dLon = toRad(Number(venue.longitude) - longitude);
      const a =
        Math.sin(dLat / 2) ** 2 +
        Math.cos(toRad(latitude)) *
          Math.cos(toRad(Number(venue.latitude))) *
          Math.sin(dLon / 2) ** 2;
      return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)) <= radiusKm;
    })
    .sort((a, b) => (b.rating || 0) - (a.rating || 0));
}
