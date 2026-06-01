import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from '@/utils/supabase';
import { isUserBlocked } from '@/services/safety';
import { createNotification } from '@/services/notifications';
import { Coach, CoachAvailabilitySlot, CoachBooking } from '@/types/coaches';
import { formatYMD } from '@/utils/dates';

type VenueLite = {
  id: string;
  name: string;
  city?: string | null;
  location?: string | null;
};

const DEMO_COACH_BOOKINGS_KEY = 'PLAYPAL_DEMO_COACH_BOOKINGS';

function isSchemaRelatedError(error: unknown) {
  if (!error || typeof error !== 'object') return false;
  const code = String((error as any).code ?? '');
  const message = String((error as any).message ?? '').toLowerCase();
  return (
    code === '42P01' ||
    code === 'PGRST205' ||
    code === 'PGRST204' ||
    code === '42703' ||
    message.includes('schema cache') ||
    message.includes('does not exist') ||
    message.includes('column') ||
    message.includes('relation')
  );
}

function isNotFoundError(error: unknown) {
  if (!error || typeof error !== 'object') return false;
  return String((error as any).code ?? '') === 'PGRST116';
}

function logDev(label: string, error: unknown) {
  if (__DEV__) {
    console.warn(label, error);
  }
}

export const demoCoaches: Coach[] = [
  {
    id: 'demo-coach-ahmed-raza',
    user_id: 'demo-coach-user-1',
    full_name: 'Coach Ahmed Raza',
    sport: 'Football',
    experience_years: 7,
    bio: 'UEFA-inspired training sessions focused on movement, first touch, and game intelligence.',
    rating: 4.8,
    price_per_session: 2500,
    avatar_url:
      'https://images.unsplash.com/photo-1566753323558-f4e0952af115?auto=format&fit=crop&w=400&q=80',
    club_id: 'demo-club-lahore-strikers',
    main_venue_id: 'demo-venue-bahria-sports-complex',
    city: 'Lahore',
    verified: true,
    status: 'active',
    created_at: new Date().toISOString(),
    club: { id: 'demo-club-lahore-strikers', name: 'Lahore Strikers Football Club' },
    main_venue: { id: 'demo-venue-bahria-sports-complex', name: 'Bahria Sports Complex', city: 'Lahore', location: 'Bahria Town' },
    venues: [{ id: 'demo-venue-bahria-sports-complex', name: 'Bahria Sports Complex', city: 'Lahore', location: 'Bahria Town' }],
    is_demo: true,
  },
  {
    id: 'demo-coach-hamza-malik',
    user_id: 'demo-coach-user-2',
    full_name: 'Coach Hamza Malik',
    sport: 'Cricket',
    experience_years: 10,
    bio: 'Specializes in batting mechanics, game awareness, and academy-level preparation.',
    rating: 4.9,
    price_per_session: 3000,
    avatar_url:
      'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&w=400&q=80',
    club_id: 'demo-club-green-wickets',
    main_venue_id: 'demo-venue-model-town-cricket-ground',
    city: 'Lahore',
    verified: true,
    status: 'active',
    created_at: new Date().toISOString(),
    club: { id: 'demo-club-green-wickets', name: 'Green Wickets Cricket Academy' },
    main_venue: { id: 'demo-venue-model-town-cricket-ground', name: 'Model Town Cricket Ground', city: 'Lahore', location: 'Model Town' },
    venues: [{ id: 'demo-venue-model-town-cricket-ground', name: 'Model Town Cricket Ground', city: 'Lahore', location: 'Model Town' }],
    is_demo: true,
  },
  {
    id: 'demo-coach-sara-khan',
    user_id: 'demo-coach-user-3',
    full_name: 'Coach Sara Khan',
    sport: 'Tennis',
    experience_years: 5,
    bio: 'One-on-one sessions for movement efficiency, stroke consistency, and match confidence.',
    rating: 4.7,
    price_per_session: 2200,
    avatar_url:
      'https://images.unsplash.com/photo-1544005313-94ddf0286df2?auto=format&fit=crop&w=400&q=80',
    club_id: null,
    main_venue_id: 'demo-venue-gulberg-tennis-club',
    city: 'Lahore',
    verified: true,
    status: 'active',
    created_at: new Date().toISOString(),
    club: null,
    main_venue: { id: 'demo-venue-gulberg-tennis-club', name: 'Gulberg Tennis Club', city: 'Lahore', location: 'Gulberg' },
    venues: [{ id: 'demo-venue-gulberg-tennis-club', name: 'Gulberg Tennis Club', city: 'Lahore', location: 'Gulberg' }],
    is_demo: true,
  },
  {
    id: 'demo-coach-usman-ali',
    user_id: 'demo-coach-user-4',
    full_name: 'Coach Usman Ali',
    sport: 'Basketball',
    experience_years: 6,
    bio: 'Skill-focused basketball coaching for social players and serious competitors.',
    rating: 4.6,
    price_per_session: 2000,
    avatar_url:
      'https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?auto=format&fit=crop&w=400&q=80',
    club_id: 'demo-club-court-kings',
    main_venue_id: 'demo-venue-johar-town-sports-arena',
    city: 'Lahore',
    verified: false,
    status: 'active',
    created_at: new Date().toISOString(),
    club: { id: 'demo-club-court-kings', name: 'Court Kings Basketball Club' },
    main_venue: { id: 'demo-venue-johar-town-sports-arena', name: 'Johar Town Sports Arena', city: 'Lahore', location: 'Johar Town' },
    venues: [{ id: 'demo-venue-johar-town-sports-arena', name: 'Johar Town Sports Arena', city: 'Lahore', location: 'Johar Town' }],
    is_demo: true,
  },
];

function findDemoCoach(coachId: string) {
  return demoCoaches.find((coach) => coach.id === coachId) ?? null;
}

function buildDemoSlot(coachId: string, date: string, startTime: string, endTime: string): CoachAvailabilitySlot {
  return {
    id: `demo-slot-${coachId}-${date}-${startTime}`,
    coach_id: coachId,
    date,
    start_time: startTime,
    end_time: endTime,
    status: 'available',
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };
}

function getDemoSlots(coachId: string, date: string) {
  return [
    buildDemoSlot(coachId, date, '16:00:00', '17:00:00'),
    buildDemoSlot(coachId, date, '17:30:00', '18:30:00'),
    buildDemoSlot(coachId, date, '19:00:00', '20:00:00'),
  ];
}

function filterCoaches(
  coaches: Coach[],
  filters?: { sport?: string; city?: string; verifiedOnly?: boolean; search?: string; minRating?: number }
) {
  const sport = filters?.sport?.trim().toLowerCase();
  const city = filters?.city?.trim().toLowerCase();
  const search = filters?.search?.trim().toLowerCase();

  return coaches.filter((coach) => {
    if (filters?.verifiedOnly && !coach.verified) return false;
    if (filters?.minRating && coach.rating < filters.minRating) return false;
    if (sport && sport !== 'all' && coach.sport.toLowerCase() !== sport) return false;
    if (city && !coach.city?.toLowerCase().includes(city)) return false;
    if (!search) return true;
    return [
      coach.full_name,
      coach.profiles?.full_name,
      coach.city,
      coach.sport,
      coach.club?.name,
      coach.main_venue?.name,
    ]
      .filter(Boolean)
      .some((value) => String(value).toLowerCase().includes(search));
  });
}

async function loadDemoBookings(userId: string) {
  const raw = await AsyncStorage.getItem(`${DEMO_COACH_BOOKINGS_KEY}:${userId}`);
  if (!raw) return [] as CoachBooking[];
  try {
    return JSON.parse(raw) as CoachBooking[];
  } catch {
    return [] as CoachBooking[];
  }
}

async function saveDemoBookings(userId: string, bookings: CoachBooking[]) {
  await AsyncStorage.setItem(`${DEMO_COACH_BOOKINGS_KEY}:${userId}`, JSON.stringify(bookings));
}

async function enrichCoaches(coaches: Coach[]) {
  const profileIds = Array.from(new Set(coaches.map((coach) => coach.user_id).filter(Boolean))) as string[];
  const clubIds = Array.from(new Set(coaches.map((coach) => coach.club_id).filter(Boolean))) as string[];
  const venueIds = Array.from(new Set(coaches.map((coach) => coach.main_venue_id).filter(Boolean))) as string[];

  const [profilesResult, clubsResult, venuesResult] = await Promise.all([
    profileIds.length
      ? supabase.from('profiles').select('id, full_name, avatar_url').in('id', profileIds)
      : Promise.resolve({ data: [], error: null }),
    clubIds.length
      ? supabase.from('clubs').select('id, name').in('id', clubIds)
      : Promise.resolve({ data: [], error: null }),
    venueIds.length
      ? supabase.from('venues').select('id, name, city, location').in('id', venueIds)
      : Promise.resolve({ data: [], error: null }),
  ]);

  const profileById = new Map(
    (((profilesResult.data as any[] | null) ?? [])).map((profile) => [
      profile.id,
      { full_name: profile.full_name, avatar_url: profile.avatar_url },
    ])
  );
  const clubById = new Map(
    (((clubsResult.data as any[] | null) ?? [])).map((club) => [club.id, { id: club.id, name: club.name }])
  );
  const venueById = new Map(
    (((venuesResult.data as VenueLite[] | null) ?? [])).map((venue) => [venue.id, venue])
  );

  return coaches.map((coach) => ({
    ...coach,
    profiles: coach.user_id ? profileById.get(coach.user_id) ?? coach.profiles ?? null : coach.profiles ?? null,
    club: coach.club_id ? clubById.get(coach.club_id) ?? coach.club ?? null : coach.club ?? null,
    main_venue: coach.main_venue_id ? venueById.get(coach.main_venue_id) ?? coach.main_venue ?? null : coach.main_venue ?? null,
  }));
}

export async function getCoaches(filters?: { sport?: string; city?: string; verifiedOnly?: boolean; search?: string; minRating?: number }) {
  const { data, error } = await supabase
    .from('coaches')
    .select('*')
    .eq('status', 'active')
    .order('verified', { ascending: false })
    .order('rating', { ascending: false });

  if (error) {
    logDev('[coaches] getCoaches failed', error);
    return { data: filterCoaches(demoCoaches, filters), error: isSchemaRelatedError(error) ? null : error };
  }

  const enriched = await enrichCoaches((data as Coach[] | null) ?? []);
  const filtered = filterCoaches(enriched, filters);
  return { data: filtered.length > 0 ? filtered : filterCoaches(demoCoaches, filters), error: null };
}

export async function getCoachById(coachId: string) {
  const { data, error } = await supabase
    .from('coaches')
    .select('*')
    .eq('id', coachId)
    .maybeSingle();

  if (error && !isNotFoundError(error)) {
    const demoCoach = findDemoCoach(coachId);
    return { data: demoCoach, error: demoCoach ? null : error };
  }

  if (!data) {
    return { data: findDemoCoach(coachId), error: null };
  }

  const [enriched] = await enrichCoaches([data as Coach]);
  const venuesResult = await getCoachVenues(coachId);

  return {
    data: {
      ...enriched,
      venues: venuesResult.data.map((entry) => entry.venue).filter(Boolean),
    },
    error: null,
  };
}

export async function getCoachVenues(coachId: string) {
  const demoCoach = findDemoCoach(coachId);
  const { data, error } = await supabase
    .from('coach_venues')
    .select('id, coach_id, venue_id, created_at')
    .eq('coach_id', coachId);

  if (error) {
    if (isSchemaRelatedError(error) && demoCoach?.venues) {
      return {
        data: demoCoach.venues.map((venue) => ({
          id: `demo-coach-venue-${venue.id}`,
          coach_id: coachId,
          venue_id: venue.id,
          created_at: new Date().toISOString(),
          venue,
        })),
        error: null,
      };
    }
    return { data: [], error };
  }

  const rows = (data as { id: string; coach_id: string; venue_id: string; created_at: string }[] | null) ?? [];
  const venueIds = rows.map((row) => row.venue_id);
  const venuesResult = venueIds.length
    ? await supabase.from('venues').select('id, name, city, location').in('id', venueIds)
    : { data: [], error: null };

  const venueById = new Map(((venuesResult.data as VenueLite[] | null) ?? []).map((venue) => [venue.id, venue]));
  const mapped = rows.map((row) => ({ ...row, venue: venueById.get(row.venue_id) ?? null }));

  if (mapped.length > 0) {
    return { data: mapped, error: null };
  }

  if (demoCoach?.venues) {
    return {
      data: demoCoach.venues.map((venue) => ({
        id: `demo-coach-venue-${venue.id}`,
        coach_id: coachId,
        venue_id: venue.id,
        created_at: new Date().toISOString(),
        venue,
      })),
      error: null,
    };
  }

  return { data: [], error: null };
}

export async function getCoachAvailability(coachId: string, date: string) {
  const { data, error } = await supabase
    .from('coach_availability_slots')
    .select('*')
    .eq('coach_id', coachId)
    .eq('date', date)
    .eq('status', 'available')
    .order('start_time', { ascending: true });

  if (error) {
    if (isSchemaRelatedError(error) || findDemoCoach(coachId)) {
      return { data: getDemoSlots(coachId, date), error: null };
    }
    return { data: [], error };
  }

  const slots = (data as CoachAvailabilitySlot[] | null) ?? [];
  return { data: slots.length > 0 ? slots : getDemoSlots(coachId, date), error: null };
}

export async function bookCoachSession(payload: { coachId: string; slotId: string; venueId?: string }) {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: new Error('Please sign in to book a session.') };

  const coachResult = await getCoachById(payload.coachId);
  const coach = coachResult.data;
  if (!coach || coach.status !== 'active') {
    return { error: new Error('Coach is unavailable') };
  }

  if (coach.user_id) {
    const { data: blocked } = await isUserBlocked(coach.user_id);
    if (blocked) return { error: new Error('Cannot book session with this coach') };
  }

  const selectedDate = payload.slotId.startsWith('demo-slot-')
    ? payload.slotId.split('-').slice(-2, -1)[0]
    : null;
  const availabilityResult = await getCoachAvailability(payload.coachId, selectedDate ?? formatYMD(new Date()));
  const slot = availabilityResult.data.find((item) => item.id === payload.slotId);
  if (!slot) {
    return { error: new Error('Slot is no longer available') };
  }

  if (payload.slotId.startsWith('demo-slot-') || coach.is_demo) {
    const demoBookings = await loadDemoBookings(user.id);
    const booking: CoachBooking = {
      id: `demo-coach-booking-${Date.now()}`,
      coach_id: coach.id,
      user_id: user.id,
      slot_id: slot.id,
      venue_id: payload.venueId || coach.main_venue_id,
      booking_date: slot.date,
      start_time: slot.start_time,
      end_time: slot.end_time,
      booking_status: 'pending',
      payment_status: 'unpaid',
      created_at: new Date().toISOString(),
      coach: {
        id: coach.id,
        full_name: coach.profiles?.full_name || coach.full_name,
        sport: coach.sport,
        avatar_url: coach.profiles?.avatar_url || coach.avatar_url,
        city: coach.city,
      },
      venue: coach.main_venue ?? null,
      is_demo: true,
    };
    await saveDemoBookings(user.id, [booking, ...demoBookings]);
    return { data: booking, error: null };
  }

  const { data: slotRow, error: slotError } = await supabase
    .from('coach_availability_slots')
    .select('*')
    .eq('id', payload.slotId)
    .single();

  if (slotError || !slotRow || slotRow.status !== 'available' || slotRow.coach_id !== payload.coachId) {
    return { error: new Error('Slot is no longer available') };
  }

  const { data: existingBooking } = await supabase
    .from('coach_bookings')
    .select('id')
    .eq('slot_id', payload.slotId)
    .neq('booking_status', 'cancelled')
    .maybeSingle();

  if (existingBooking) {
    return { error: new Error('Slot is already booked') };
  }

  const { data: booking, error: bookingError } = await supabase
    .from('coach_bookings')
    .insert({
      coach_id: payload.coachId,
      user_id: user.id,
      slot_id: payload.slotId,
      venue_id: payload.venueId || null,
      booking_date: slotRow.date,
      start_time: slotRow.start_time,
      end_time: slotRow.end_time,
      booking_status: 'confirmed',
      payment_status: 'unpaid',
    })
    .select('*')
    .single();

  if (bookingError) {
    if (isSchemaRelatedError(bookingError)) {
      const demoBookings = await loadDemoBookings(user.id);
      const fallbackBooking: CoachBooking = {
        id: `demo-coach-booking-${Date.now()}`,
        coach_id: coach.id,
        user_id: user.id,
        slot_id: slot.id,
        venue_id: payload.venueId || coach.main_venue_id,
        booking_date: slot.date,
        start_time: slot.start_time,
        end_time: slot.end_time,
        booking_status: 'pending',
        payment_status: 'unpaid',
        created_at: new Date().toISOString(),
        coach: {
          id: coach.id,
          full_name: coach.profiles?.full_name || coach.full_name,
          sport: coach.sport,
          avatar_url: coach.profiles?.avatar_url || coach.avatar_url,
          city: coach.city,
        },
        venue: coach.main_venue ?? null,
        is_demo: true,
      };
      await saveDemoBookings(user.id, [fallbackBooking, ...demoBookings]);
      return { data: fallbackBooking, error: null };
    }
    return { error: bookingError };
  }

  await supabase
    .from('coach_availability_slots')
    .update({ status: 'booked' })
    .eq('id', payload.slotId);

  if (coach.user_id) {
    await createNotification({
      userId: coach.user_id,
      type: 'match_joined',
      title: 'New Session Booked',
      message: `A new session has been booked for ${slotRow.date} at ${slotRow.start_time}.`,
      relatedId: payload.coachId,
    });
  }

  return { data: booking, error: null };
}

export async function cancelCoachBooking(bookingId: string) {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: new Error('Not authenticated') };

  const demoBookings = await loadDemoBookings(user.id);
  const demoBooking = demoBookings.find((booking) => booking.id === bookingId);
  if (demoBooking) {
    await saveDemoBookings(
      user.id,
      demoBookings.map((booking) =>
        booking.id === bookingId ? { ...booking, booking_status: 'cancelled' } : booking
      )
    );
    return { error: null };
  }

  const { data: booking } = await supabase.from('coach_bookings').select('*').eq('id', bookingId).single();
  if (!booking) return { error: new Error('Booking not found') };

  let authorized = false;
  if (booking.user_id === user.id) authorized = true;
  else {
    const { data: coach } = await supabase.from('coaches').select('user_id').eq('id', booking.coach_id).single();
    if (coach && coach.user_id === user.id) authorized = true;
  }

  if (!authorized) return { error: new Error('Unauthorized to cancel this booking') };

  const { error } = await supabase
    .from('coach_bookings')
    .update({ booking_status: 'cancelled' })
    .eq('id', bookingId);

  if (error) return { error };

  await supabase.from('coach_availability_slots').update({ status: 'available' }).eq('id', booking.slot_id);

  const { data: coach } = await supabase.from('coaches').select('user_id').eq('id', booking.coach_id).single();
  const notifyUserId = user.id === booking.user_id ? coach?.user_id : booking.user_id;

  if (notifyUserId) {
    await createNotification({
      userId: notifyUserId,
      type: 'booking_cancelled',
      title: 'Session Cancelled',
      message: `The coaching session on ${booking.booking_date} at ${booking.start_time} was cancelled.`,
      relatedId: booking.coach_id,
    });
  }

  return { error: null };
}

export async function getMyCoachBookings(userId: string) {
  const { data, error } = await supabase
    .from('coach_bookings')
    .select('*')
    .eq('user_id', userId)
    .order('booking_date', { ascending: false })
    .order('start_time', { ascending: false });

  let bookings: CoachBooking[] = (data as CoachBooking[] | null) ?? [];
  if (!error && bookings.length > 0) {
    const coachIds = Array.from(new Set(bookings.map((booking) => booking.coach_id)));
    const venueIds = Array.from(new Set(bookings.map((booking) => booking.venue_id).filter(Boolean))) as string[];
    const [coachesResult, venuesResult] = await Promise.all([
      coachIds.length ? supabase.from('coaches').select('*').in('id', coachIds) : Promise.resolve({ data: [], error: null }),
      venueIds.length ? supabase.from('venues').select('id, name, city, location').in('id', venueIds) : Promise.resolve({ data: [], error: null }),
    ]);

    const coaches = await enrichCoaches((coachesResult.data as Coach[] | null) ?? []);
    const coachById = new Map(coaches.map((coach) => [coach.id, coach]));
    const venueById = new Map(((venuesResult.data as VenueLite[] | null) ?? []).map((venue) => [venue.id, venue]));

    bookings = bookings.map((booking) => {
      const coach = coachById.get(booking.coach_id);
      return {
        ...booking,
        coach: coach
          ? {
              id: coach.id,
              full_name: coach.profiles?.full_name || coach.full_name,
              sport: coach.sport,
              avatar_url: coach.profiles?.avatar_url || coach.avatar_url,
              city: coach.city,
            }
          : null,
        venue: booking.venue_id ? venueById.get(booking.venue_id) ?? null : null,
      };
    });
  }

  const demoBookings = await loadDemoBookings(userId);
  const combined = [...demoBookings, ...bookings].sort((a, b) => {
    const left = `${b.booking_date}T${b.start_time}`;
    const right = `${a.booking_date}T${a.start_time}`;
    return new Date(left).getTime() - new Date(right).getTime();
  });

  return { data: combined, error: error && !isSchemaRelatedError(error) ? error : null };
}
