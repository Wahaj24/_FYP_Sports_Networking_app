import { supabase } from '@/utils/supabase';
import { apiRequest } from '@/services/apiClient';
import { DEFAULT_VENUES } from '@/services/venuesData';

// NOTE: Supabase RLS policies should allow:
// - authenticated users to read venues and available slots
// - authenticated users to create bookings for their own user
// - users to read/cancel only their own bookings
// - vendors to manage slots for their own venues
// - vendors to read bookings for their own venues

export type SlotStatus = 'available' | 'booked' | 'blocked' | 'cancelled';
export type BookingStatus = 'pending' | 'confirmed' | 'cancelled' | 'completed';
export type PaymentStatus = 'unpaid' | 'paid';

export interface Venue {
  id: string;
  vendor_id?: string | null;
  name: string;
  location?: string | null;
  address?: string | null;
  city?: string | null;
  description?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  price_per_hour?: number | null;
  sports_supported?: string[] | null;
  sports?: string[] | null;
  facilities?: string[] | null;
  open_time?: string | null;
  close_time?: string | null;
  hours?: string | null;
  rating?: number | null;
  image_url?: string | null;
  phone?: string | null;
  google_maps_url?: string | null;
  reviews_count?: number | null;
  created_at?: string | null;
}

export interface VenueSlot {
  id: string;
  venue_id: string;
  date: string;
  start_time: string;
  end_time: string;
  status: SlotStatus;
  created_at: string;
  updated_at?: string | null;
}

export interface VenueBooking {
  id: string;
  venue_id: string;
  slot_id: string;
  user_id: string;
  booking_date?: string | null;
  start_time?: string | null;
  end_time?: string | null;
  total_price?: number | null;
  booking_status: BookingStatus;
  payment_status: PaymentStatus;
  created_at?: string | null;
  venue?: Venue;
  user?: { id: string; full_name: string | null };
  starts_at?: string | null;
  duration_minutes?: number | null;
}

export interface VenueSearchFilters {
  sport?: string;
  city?: string;
  indoor?: boolean;
  outdoor?: boolean;
  minRating?: number;
}

export interface VenueBookingInput {
  venueId: string;
  slotId: string;
  bookingDate: string;
  startTime: string;
  endTime: string;
  totalPrice: number;
  bookingStatus?: BookingStatus;
  paymentStatus?: PaymentStatus;
}

function normalizeText(value: unknown): string {
  if (value === null || value === undefined) return "";
  return String(value).trim().toLowerCase();
}

function normalizeArray(value: unknown): string[] {
  if (!value) return [];
  if (Array.isArray(value)) {
    return value.map((item) => String(item).trim().toLowerCase()).filter(Boolean);
  }
  return String(value)
    .split(/[,;/]/)
    .map((item) => item.trim().toLowerCase())
    .filter(Boolean);
}

function matchesVenueFilters(venue: Venue, filters?: VenueSearchFilters) {
  if (!filters) return true;

  const sportFilter = normalizeText(filters.sport);
  if (sportFilter) {
    const sports = [
      ...normalizeArray(venue.sports_supported),
      ...normalizeArray(venue.sports),
    ];
    if (!sports.includes(sportFilter)) return false;
  }

  const cityFilter = normalizeText(filters.city);
  if (cityFilter) {
    const location = normalizeText(venue.location || venue.address || venue.city || "");
    if (!location.includes(cityFilter)) return false;
  }

  if (filters.minRating !== undefined && filters.minRating !== null) {
    const rating = venue.rating ?? 0;
    if (rating < filters.minRating) return false;
  }

  if (filters.indoor) {
    const facilities = normalizeArray(venue.facilities);
    if (!facilities.includes('indoor')) return false;
  }

  if (filters.outdoor) {
    const facilities = normalizeArray(venue.facilities);
    if (!facilities.includes('outdoor')) return false;
  }

  return true;
}

function getFallbackVenues(filters?: VenueSearchFilters) {
  return DEFAULT_VENUES.filter((venue) => matchesVenueFilters(venue as Venue, filters));
}

function withTimeout<T>(promise: any, ms: number, fallback: T): Promise<T> {
  let timeoutId: ReturnType<typeof setTimeout>;
  return Promise.race([
    Promise.resolve(promise).finally(() => clearTimeout(timeoutId)),
    new Promise<T>((resolve) => {
      timeoutId = setTimeout(() => resolve(fallback), ms);
    }),
  ]) as Promise<T>;
}

export async function getAllAvailableSports(): Promise<string[]> {
  const apiResponse = await withTimeout(
    apiRequest<string[]>('/api/venues/sports', { method: 'GET' }),
    7000,
    null
  );
  if (apiResponse && !apiResponse.error && Array.isArray(apiResponse.data) && apiResponse.data.length > 0) {
    return apiResponse.data;
  }

  const queryResult = await withTimeout(
    supabase.from<Venue>('venues').select('sports'),
    7000,
    { data: [], error: new Error('Timeout fetching sports') } as any
  );
  const { data, error } = queryResult;
  if (!error && Array.isArray(data) && data.length > 0) {
    const sportsSet = new Set<string>();
    data.forEach((venue) => {
      if (Array.isArray(venue.sports)) {
        venue.sports.forEach((sport) => sportsSet.add(String(sport).trim()));
      }
    });

    if (sportsSet.size > 0) {
      return Array.from(sportsSet).sort();
    }
  }

  return Array.from(new Set(DEFAULT_VENUES.flatMap((venue) => (venue.sports || []) as string[]))).sort();
}

export async function getVenues(filters?: VenueSearchFilters): Promise<Venue[]> {
  const apiResponse = await withTimeout(
    apiRequest<Venue[]>('/api/venues', { method: 'GET' }),
    7000,
    null
  );

  if (apiResponse && !apiResponse.error) {
    const venues = (apiResponse.data || []).filter((venue) => matchesVenueFilters(venue, filters));
    if (venues.length > 0) return venues;
  }

  const queryResult = await withTimeout(
    supabase.from<Venue>('venues').select('*').order('rating', { ascending: false }),
    7000,
    { data: [], error: new Error('Timeout fetching venues') } as any
  );
  const { data, error } = queryResult;
  if (error) {
    console.error('Error fetching venues from Supabase:', error);
    return getFallbackVenues(filters);
  }

  const venues = (data || []).filter((venue) => matchesVenueFilters(venue, filters));
  if (venues.length > 0) return venues;

  return getFallbackVenues(filters);
}

export async function getVenueById(id: string): Promise<Venue | null> {
  if (!id) {
    return null;
  }

  const localVenue = DEFAULT_VENUES.find((venue) => venue.id === id);
  if (localVenue) {
    return localVenue;
  }

  const apiResponse = await withTimeout(
    apiRequest<Venue>(`/api/venues/${encodeURIComponent(id)}`, { method: 'GET' }),
    7000,
    null
  );
  if (apiResponse && !apiResponse.error && apiResponse.data) {
    return apiResponse.data;
  }

  const queryResult = await withTimeout(
    supabase.from<Venue>('venues').select('*').eq('id', id).single(),
    7000,
    { data: null, error: new Error('Timeout fetching venue') } as any
  );
  const { data, error } = queryResult;
  if (!error && data) {
    return data;
  }

  return DEFAULT_VENUES.find((venue) => venue.id === id) || null;
}

export async function getVenueSlots(venueId: string, date: string): Promise<VenueSlot[]> {
  const { data, error } = await supabase
    .from<VenueSlot>('venue_slots')
    .select('*')
    .eq('venue_id', venueId)
    .eq('date', date)
    .order('start_time', { ascending: true });

  if (error) {
    console.error('Error fetching venue slots:', error);
    throw error;
  }

  return data || [];
}

export async function createVenueBooking(input: VenueBookingInput) {
  const userSession = await supabase.auth.getUser();
  const userId = userSession.data.user?.id;
  if (!userId) {
    return { data: null, error: new Error('Authentication required') };
  }

  try {
    const { error: rpcError, data: rpcData } = await supabase.rpc('book_venue_slot', {
      slot_id: input.slotId,
      venue_id: input.venueId,
      user_id: userId,
      booking_date: input.bookingDate,
      start_time: input.startTime,
      end_time: input.endTime,
      total_price: input.totalPrice,
    });

    if (!rpcError) {
      return { data: rpcData, error: null };
    }
  } catch (err) {
    // ignore if RPC function is not available and fallback to direct booking.
  }

  const { data: slot, error: slotError } = await supabase
    .from<VenueSlot>('venue_slots')
    .select('*')
    .eq('id', input.slotId)
    .single();

  if (slotError || !slot) {
    return { data: null, error: slotError ?? new Error('Slot not found') };
  }

  if (slot.status !== 'available') {
    return { data: null, error: new Error('Slot no longer available') };
  }

  const { data: booking, error: bookingError } = await supabase
    .from<VenueBooking>('venue_bookings')
    .insert({
      venue_id: input.venueId,
      slot_id: input.slotId,
      user_id: userId,
      booking_date: input.bookingDate,
      start_time: input.startTime,
      end_time: input.endTime,
      total_price: input.totalPrice,
      booking_status: input.bookingStatus ?? 'confirmed',
      payment_status: input.paymentStatus ?? 'unpaid',
    })
    .select('*')
    .single();

  if (bookingError || !booking) {
    return { data: null, error: bookingError ?? new Error('Failed to create booking') };
  }

  const { error: slotUpdateError } = await supabase
    .from('venue_slots')
    .update({ status: 'booked' })
    .eq('id', input.slotId)
    .eq('status', 'available');

  if (slotUpdateError) {
    await supabase.from('venue_bookings').delete().eq('id', booking.id);
    return { data: null, error: new Error('Booking could not be completed. Please try again.') };
  }

  return { data: booking, error: null };
}

export async function cancelVenueBooking(bookingId: string, slotId: string) {
  const { data: booking, error: fetchError } = await supabase
    .from<VenueBooking>('venue_bookings')
    .select('*')
    .eq('id', bookingId)
    .single();

  if (fetchError || !booking) {
    return { data: null, error: fetchError ?? new Error('Booking not found') };
  }

  const { data, error } = await supabase
    .from<VenueBooking>('venue_bookings')
    .update({ booking_status: 'cancelled' })
    .eq('id', bookingId)
    .single();

  if (error) {
    return { data: null, error };
  }

  const { error: slotError } = await supabase
    .from('venue_slots')
    .update({ status: 'available' })
    .eq('id', slotId)
    .eq('status', 'booked');

  if (slotError) {
    console.warn('Unable to restore slot status after cancellation', slotError);
  }

  return { data, error: null };
}

export async function getUserBookings(userId?: string) {
  const auth = await supabase.auth.getUser();
  const currentUserId = userId ?? auth.data.user?.id;
  if (!currentUserId) {
    return { data: [], error: new Error('Authentication required') };
  }

  const { data, error } = await supabase
    .from<VenueBooking>('venue_bookings')
    .select('*, venue:venues(id,name,location,price_per_hour,image_url), user:profiles(id,full_name)')
    .eq('user_id', currentUserId)
    .order('booking_date', { ascending: false });

  if (error) {
    console.error('Error fetching user bookings:', error);
    return { data: [], error };
  }

  return { data: data || [], error: null };
}

export async function getVendorVenues(userId?: string): Promise<Venue[]> {
  const auth = await supabase.auth.getUser();
  const vendorId = userId ?? auth.data.user?.id;
  if (!vendorId) return [];

  const { data, error } = await supabase
    .from<Venue>('venues')
    .select('*')
    .eq('vendor_id', vendorId)
    .order('name', { ascending: true });

  if (error) {
    console.error('Error fetching vendor venues:', error);
    throw error;
  }

  return data || [];
}

export async function getVendorBookings(userId?: string) {
  const auth = await supabase.auth.getUser();
  const vendorId = userId ?? auth.data.user?.id;
  if (!vendorId) {
    return [];
  }

  const { data: vendorVenues, error: venueError } = await supabase
    .from<Venue>('venues')
    .select('id')
    .eq('vendor_id', vendorId);

  if (venueError) {
    console.error('Error fetching vendor venues:', venueError);
    return [];
  }

  const venueIds = (vendorVenues || []).map((venue) => venue.id);
  if (venueIds.length === 0) {
    return [];
  }

  const { data, error } = await supabase
    .from<VenueBooking>('venue_bookings')
    .select('*, venue:venues(id,name,location,image_url,price_per_hour), user:profiles(id,full_name)')
    .in('venue_id', venueIds)
    .order('booking_date', { ascending: true });

  if (error) {
    console.error('Error fetching vendor bookings:', error);
    return [];
  }

  return data || [];
}

export async function blockVenueSlot(slotId: string) {
  const { data, error } = await supabase
    .from<VenueSlot>('venue_slots')
    .update({ status: 'blocked' })
    .eq('id', slotId)
    .eq('status', 'available');

  if (error) {
    console.error('Error blocking slot:', error);
    throw error;
  }

  return data || null;
}

export async function unblockVenueSlot(slotId: string) {
  const { data, error } = await supabase
    .from<VenueSlot>('venue_slots')
    .update({ status: 'available' })
    .eq('id', slotId)
    .eq('status', 'blocked');

  if (error) {
    console.error('Error unblocking slot:', error);
    throw error;
  }

  return data || null;
}

export function subscribeToVenueSlots(
  venueId: string,
  date: string,
  callback: (slot: VenueSlot) => void
) {
  const channel = supabase
    .channel(`venue_slots_${venueId}_${date}`)
    .on(
      'postgres_changes',
      { event: 'INSERT', schema: 'public', table: 'venue_slots', filter: `venue_id=eq.${venueId},date=eq.${date}` },
      (payload) => callback(payload.new as VenueSlot)
    )
    .on(
      'postgres_changes',
      { event: 'UPDATE', schema: 'public', table: 'venue_slots', filter: `venue_id=eq.${venueId},date=eq.${date}` },
      (payload) => callback(payload.new as VenueSlot)
    )
    .on(
      'postgres_changes',
      { event: 'DELETE', schema: 'public', table: 'venue_slots', filter: `venue_id=eq.${venueId},date=eq.${date}` },
      (payload) => callback(payload.old as VenueSlot)
    )
    .subscribe();

  return channel;
}

export function subscribeToVenueBookings(
  venueId: string,
  callback: (booking: VenueBooking) => void
) {
  const channel = supabase
    .channel(`venue_bookings_${venueId}`)
    .on(
      'postgres_changes',
      { event: 'INSERT', schema: 'public', table: 'venue_bookings', filter: `venue_id=eq.${venueId}` },
      (payload) => callback(payload.new as VenueBooking)
    )
    .on(
      'postgres_changes',
      { event: 'UPDATE', schema: 'public', table: 'venue_bookings', filter: `venue_id=eq.${venueId}` },
      (payload) => callback(payload.new as VenueBooking)
    )
    .on(
      'postgres_changes',
      { event: 'DELETE', schema: 'public', table: 'venue_bookings', filter: `venue_id=eq.${venueId}` },
      (payload) => callback(payload.old as VenueBooking)
    )
    .subscribe();

  return channel;
}
