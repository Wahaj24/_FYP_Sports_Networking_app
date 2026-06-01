import { supabase } from '@/utils/supabase';
import { todayYMD } from '@/utils/dates';
import type { Venue, VenueBooking, VenueSlot } from './venues';
import { attachVenueImagesToVenueRows } from './venues';

// ================================================================
// VENDOR VENUE QUERIES
// ================================================================

/** Get all venues owned by the currently logged-in vendor (excludes soft-deleted) */
export async function getMyVenues(): Promise<Venue[]> {
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) return [];

  const { data, error } = await supabase
    .from('venues')
    .select('*')
    .eq('vendor_id', user.id)
    .is('deleted_at', null)
    .order('name', { ascending: true });

  if (error) {
    console.error('Error fetching vendor venues:', error);
    return [];
  }

  return attachVenueImagesToVenueRows(data || []);
}

export type VenueInput = {
  name: string;
  address: string;
  city: string;
  phone: string;
  sports: string[];
  price_per_hour: number;
  open_time: string;   // "HH:MM:00"
  close_time: string;  // "HH:MM:00"
  surface_type: string;
  capacity: number;
};

/** Create a new venue owned by the current vendor */
export async function createVenue(
  input: VenueInput
): Promise<{ data: Venue | null; error: string | null }> {
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) return { data: null, error: 'Not authenticated' };

  const { data, error } = await supabase
    .from('venues')
    .insert({ ...input, vendor_id: user.id })
    .select('*')
    .single();

  if (error) {
    console.error('[createVenue] error:', error);
    return { data: null, error: error.message };
  }
  return { data, error: null };
}

/** Update an existing venue owned by the current vendor */
export async function updateVenue(
  venueId: string,
  input: Partial<VenueInput>
): Promise<{ data: Venue | null; error: string | null }> {
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) return { data: null, error: 'Not authenticated' };

  const { data, error } = await supabase
    .from('venues')
    .update(input)
    .eq('id', venueId)
    .eq('vendor_id', user.id) // extra safety: can only edit own venues
    .select('*')
    .single();

  if (error) {
    console.error('[updateVenue] error:', error);
    return { data: null, error: error.message };
  }
  return { data, error: null };
}

/**
 * Soft-delete a venue by setting deleted_at = now().
 * Does NOT hard-delete — preserves existing bookings.
 */
export async function deleteVenue(
  venueId: string
): Promise<{ success: boolean; error: string | null }> {
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) return { success: false, error: 'Not authenticated' };

  const { error } = await supabase
    .from('venues')
    .update({ deleted_at: new Date().toISOString() })
    .eq('id', venueId)
    .eq('vendor_id', user.id); // safety: only own venues

  if (error) {
    console.error('[deleteVenue] error:', error);
    return { success: false, error: error.message };
  }
  return { success: true, error: null };
}

/** Get vendor dashboard stats */
export async function getVendorStats(vendorId: string): Promise<{
  totalVenues: number;
  todayBookings: number;
  totalBookings: number;
  totalRevenue: number;
}> {
  const today = todayYMD();

  const [venuesResult, todayResult, totalResult] = await Promise.all([
    supabase
      .from('venues')
      .select('id', { count: 'exact', head: true })
      .eq('vendor_id', vendorId)
      .is('deleted_at', null),

    supabase
      .from('venue_bookings')
      .select('id', { count: 'exact', head: true })
      .in(
        'venue_id',
        (
          await supabase
            .from('venues')
            .select('id')
            .eq('vendor_id', vendorId)
            .is('deleted_at', null)
        ).data?.map((v: { id: string }) => v.id) || []
      )
      .gte('starts_at', today)
      .lt('starts_at', `${today}T23:59:59`)
      .neq('status', 'cancelled'),

    supabase
      .from('venue_bookings')
      .select('id, total_price, status')
      .in(
        'venue_id',
        (
          await supabase
            .from('venues')
            .select('id')
            .eq('vendor_id', vendorId)
            .is('deleted_at', null)
        ).data?.map((v: { id: string }) => v.id) || []
      )
      .neq('status', 'cancelled'),
  ]);

  const totalRevenue = ((totalResult.data || []) as { total_price?: number; status: string }[])
    .reduce((sum, b) => sum + Number(b.total_price || 0), 0);

  return {
    totalVenues: venuesResult.count || 0,
    todayBookings: todayResult.count || 0,
    totalBookings: totalResult.data?.length || 0,
    totalRevenue,
  };
}

// ================================================================
// SLOT MANAGEMENT
// ================================================================

/** Get all slots for a venue on a date, for the vendor view */
export async function getVendorSlots(
  venueId: string,
  date: string
): Promise<(VenueSlot & { booking?: VenueBooking & { user?: { full_name: string; avatar_url?: string } } })[]> {
  const { data, error } = await supabase
    .from('venue_slots')
    .select(`
      *,
      booking:venue_bookings(
        id, status, total_price, user_id,
        user:profiles(full_name, avatar_url)
      )
    `)
    .eq('venue_id', venueId)
    .eq('date', date)
    .order('start_time', { ascending: true });

  if (error) {
    console.error('Error fetching vendor slots:', error);
    return [];
  }

  // Supabase may return booking as an array (1-to-many) or a single object (1-to-1 via FK).
  // Handle both shapes safely.
  return (data || []).map((slot: any) => {
    const raw = slot.booking;
    let activeBooking: any;

    if (Array.isArray(raw)) {
      // 1-to-many: pick the first non-cancelled booking
      activeBooking = raw.find((b: any) => b.status !== 'cancelled') || undefined;
    } else if (raw && typeof raw === 'object') {
      // 1-to-1 object: use directly if not cancelled
      activeBooking = raw.status !== 'cancelled' ? raw : undefined;
    } else {
      activeBooking = undefined;
    }

    return { ...slot, booking: activeBooking };
  });
}

/** Block or unblock a slot (vendor only) */
export async function toggleSlot(
  slotId: string,
  action: 'block' | 'unblock'
): Promise<{ success: boolean; new_status?: string; error?: string }> {
  const { data, error } = await supabase.rpc('vendor_toggle_slot', {
    p_slot_id: slotId,
    p_action: action,
  });

  if (error) {
    console.error('toggleSlot RPC error:', error);
    return { success: false, error: error.message };
  }

  return data as any;
}

/**
 * Generate 1-hour slots between a venue's open_time and close_time for a given date.
 * Skips slots that already exist (idempotent).
 */
export async function generateDailySlots(
  venue: Venue,
  date: string
): Promise<{ created: number; skipped: number; error?: string }> {
  const { data, error } = await supabase.rpc('ensure_venue_slots_for_date', {
    p_venue_id: venue.id,
    p_date: date,
  });

  if (error) {
    const code = 'code' in error ? String(error.code ?? '') : '';
    const message = 'message' in error ? String(error.message ?? '') : '';

    if (code === 'PGRST202' || message.includes('ensure_venue_slots_for_date')) {
      return {
        created: 0,
        skipped: 0,
        error: 'slot_generation_rpc_missing',
      };
    }

    console.error('generateDailySlots error:', error);
    return { created: 0, skipped: 0, error: error.message };
  }

  const result = (data ?? {}) as {
    success?: boolean;
    created?: number;
    skipped?: number;
    error?: string;
  };

  if (result.success === false) {
    return {
      created: 0,
      skipped: result.skipped ?? 0,
      error: result.error ?? 'unknown_error',
    };
  }

  return {
    created: result.created ?? 0,
    skipped: result.skipped ?? 0,
    error: result.error,
  };
}

// ================================================================
// VENDOR BOOKINGS
// ================================================================

/** Get all bookings for the vendor's venues */
export async function getVendorBookings(vendorId: string): Promise<VenueBooking[]> {
  // First get vendor venue IDs
  const { data: venueData } = await supabase
    .from('venues')
    .select('id')
    .eq('vendor_id', vendorId);

  if (!venueData || venueData.length === 0) return [];

  const venueIds = venueData.map((v: { id: string }) => v.id);

  const { data, error } = await supabase
    .from('venue_bookings')
    .select(`
      id, venue_id, user_id, match_id, slot_id, starts_at, duration_minutes,
      status, total_price, payment_status, created_at,
      cancelled_at, cancel_reason, cancelled_by,
      venue:venues(name, address, photos),
      slot:venue_slots(date, start_time, end_time),
      user:profiles(full_name, avatar_url)
    `)
    .in('venue_id', venueIds)
    .order('starts_at', { ascending: false });

  if (error) {
    console.error('Error fetching vendor bookings:', error);
    return [];
  }

  return (data || []) as unknown as VenueBooking[];
}

// ================================================================
// REALTIME — VENDOR SUBSCRIPTIONS
// ================================================================

/** Subscribe to all booking/slot changes for a vendor's venues */
export function subscribeToVendorSlots(
  venueId: string,
  date: string,
  onUpdate: () => void
): () => void {
  const channel = supabase
    .channel(`vendor_slots:${venueId}:${date}-${Math.random().toString(36).substring(7)}`)
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'venue_slots',
        filter: `venue_id=eq.${venueId}`,
      },
      onUpdate
    )
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'venue_bookings',
      },
      onUpdate
    )
    .subscribe();

  return () => {
    supabase.removeChannel(channel);
  };
}
