import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from '@/utils/supabase';
import { isUserBlocked } from '@/services/safety';
import { createNotification } from '@/services/notifications';
import {
  Club,
  ClubEvent,
  ClubEventParticipant,
  ClubMembershipRecord,
  ClubMemberProfile,
  ClubMemberStatus,
} from '@/types/clubs';
import { formatYMD } from '@/utils/dates';

type VenueLite = {
  id: string;
  name: string;
  city?: string | null;
  location?: string | null;
};

const DEMO_CLUB_REQUESTS_KEY = 'PLAYPAL_DEMO_CLUB_REQUESTS';
const DEMO_CLUB_EVENTS_KEY = 'PLAYPAL_DEMO_CLUB_EVENTS';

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
  const code = String((error as any).code ?? '');
  return code === 'PGRST116';
}

function logDev(label: string, error: unknown) {
  if (__DEV__) {
    console.warn(label, error);
  }
}

function futureDate(offsetDays: number) {
  const date = new Date();
  date.setDate(date.getDate() + offsetDays);
  return formatYMD(date);
}

export const demoClubs: Club[] = [
  {
    id: 'demo-club-lahore-strikers',
    name: 'Lahore Strikers Football Club',
    sport: 'Football',
    city: 'Lahore',
    location: 'Bahria Sports Complex',
    venue_name: 'Bahria Sports Complex',
    description: 'Competitive football community for evening matches.',
    current_members: 48,
    max_members: 80,
    main_venue_id: 'demo-venue-bahria-sports-complex',
    created_by: 'demo-club-owner-1',
    status: 'active',
    logo_url:
      'https://images.unsplash.com/photo-1574629810360-7efbbe195018?auto=format&fit=crop&w=300&q=80',
    cover_image_url:
      'https://images.unsplash.com/photo-1517466787929-bc90951d0974?auto=format&fit=crop&w=1200&q=80',
    created_at: new Date().toISOString(),
    verified: true,
    is_demo: true,
    main_venue: {
      id: 'demo-venue-bahria-sports-complex',
      name: 'Bahria Sports Complex',
      city: 'Lahore',
      location: 'Bahria Town',
    },
    linked_venues: [
      {
        id: 'demo-venue-bahria-sports-complex',
        name: 'Bahria Sports Complex',
        city: 'Lahore',
        location: 'Bahria Town',
      },
    ],
  },
  {
    id: 'demo-club-green-wickets',
    name: 'Green Wickets Cricket Academy',
    sport: 'Cricket',
    city: 'Lahore',
    location: 'Model Town Cricket Ground',
    venue_name: 'Model Town Cricket Ground',
    description: 'Training, weekend matches, and academy-level sessions.',
    current_members: 72,
    max_members: 120,
    main_venue_id: 'demo-venue-model-town-cricket-ground',
    created_by: 'demo-club-owner-2',
    status: 'active',
    logo_url:
      'https://images.unsplash.com/photo-1531415074968-036ba1b575da?auto=format&fit=crop&w=300&q=80',
    cover_image_url:
      'https://images.unsplash.com/photo-1540747913346-19e32dc3e97e?auto=format&fit=crop&w=1200&q=80',
    created_at: new Date().toISOString(),
    verified: true,
    is_demo: true,
    main_venue: {
      id: 'demo-venue-model-town-cricket-ground',
      name: 'Model Town Cricket Ground',
      city: 'Lahore',
      location: 'Model Town',
    },
    linked_venues: [
      {
        id: 'demo-venue-model-town-cricket-ground',
        name: 'Model Town Cricket Ground',
        city: 'Lahore',
        location: 'Model Town',
      },
    ],
  },
  {
    id: 'demo-club-smashpoint',
    name: 'SmashPoint Badminton Club',
    sport: 'Badminton',
    city: 'Lahore',
    location: 'DHA Indoor Courts',
    venue_name: 'DHA Indoor Courts',
    description: 'Indoor badminton club for beginners and advanced players.',
    current_members: 35,
    max_members: 60,
    main_venue_id: 'demo-venue-dha-indoor-courts',
    created_by: 'demo-club-owner-3',
    status: 'active',
    logo_url:
      'https://images.unsplash.com/photo-1626224583764-f87db24ac4ea?auto=format&fit=crop&w=300&q=80',
    cover_image_url:
      'https://images.unsplash.com/photo-1612872087720-bb876e2e67d1?auto=format&fit=crop&w=1200&q=80',
    created_at: new Date().toISOString(),
    verified: true,
    is_demo: true,
    main_venue: {
      id: 'demo-venue-dha-indoor-courts',
      name: 'DHA Indoor Courts',
      city: 'Lahore',
      location: 'DHA Phase 5',
    },
    linked_venues: [
      {
        id: 'demo-venue-dha-indoor-courts',
        name: 'DHA Indoor Courts',
        city: 'Lahore',
        location: 'DHA Phase 5',
      },
    ],
  },
  {
    id: 'demo-club-court-kings',
    name: 'Court Kings Basketball Club',
    sport: 'Basketball',
    city: 'Lahore',
    location: 'Johar Town Sports Arena',
    venue_name: 'Johar Town Sports Arena',
    description: 'Social basketball runs and skill sessions.',
    current_members: 41,
    max_members: 70,
    main_venue_id: 'demo-venue-johar-town-sports-arena',
    created_by: 'demo-club-owner-4',
    status: 'active',
    logo_url:
      'https://images.unsplash.com/photo-1546519638-68e109498ffc?auto=format&fit=crop&w=300&q=80',
    cover_image_url:
      'https://images.unsplash.com/photo-1518063319789-7217e6706b04?auto=format&fit=crop&w=1200&q=80',
    created_at: new Date().toISOString(),
    verified: true,
    is_demo: true,
    main_venue: {
      id: 'demo-venue-johar-town-sports-arena',
      name: 'Johar Town Sports Arena',
      city: 'Lahore',
      location: 'Johar Town',
    },
    linked_venues: [
      {
        id: 'demo-venue-johar-town-sports-arena',
        name: 'Johar Town Sports Arena',
        city: 'Lahore',
        location: 'Johar Town',
      },
    ],
  },
];

const demoClubMembers: Record<string, ClubMembershipRecord[]> = {
  'demo-club-lahore-strikers': [
    {
      id: 'demo-club-member-1',
      club_id: 'demo-club-lahore-strikers',
      user_id: 'demo-user-a',
      role: 'admin',
      status: 'approved',
      joined_at: new Date().toISOString(),
      created_at: new Date().toISOString(),
      profile: { id: 'demo-user-a', full_name: 'Adnan Tariq', avatar_url: null, city: 'Lahore', sport: 'Football' },
      is_demo: true,
    },
    {
      id: 'demo-club-member-2',
      club_id: 'demo-club-lahore-strikers',
      user_id: 'demo-user-b',
      role: 'coach',
      status: 'approved',
      joined_at: new Date().toISOString(),
      created_at: new Date().toISOString(),
      profile: { id: 'demo-user-b', full_name: 'Coach Ahmed Raza', avatar_url: null, city: 'Lahore', sport: 'Football' },
      is_demo: true,
    },
    {
      id: 'demo-club-member-3',
      club_id: 'demo-club-lahore-strikers',
      user_id: 'demo-user-c',
      role: 'member',
      status: 'approved',
      joined_at: new Date().toISOString(),
      created_at: new Date().toISOString(),
      profile: { id: 'demo-user-c', full_name: 'Bilal Hameed', avatar_url: null, city: 'Lahore', sport: 'Football' },
      is_demo: true,
    },
  ],
};

function buildDemoEvents(): ClubEvent[] {
  return [
    {
      id: 'demo-event-football-training',
      club_id: 'demo-club-lahore-strikers',
      venue_id: 'demo-venue-bahria-sports-complex',
      title: 'Weekend Football Training',
      description: 'Structured drills, finishing practice, and a short tactical scrimmage.',
      sport: 'Football',
      event_date: futureDate(2),
      start_time: '18:00:00',
      end_time: '20:00:00',
      max_participants: 24,
      current_participants: 16,
      status: 'upcoming',
      chat_id: null,
      created_at: new Date().toISOString(),
      venue: demoClubs[0].main_venue ?? null,
      club: { id: 'demo-club-lahore-strikers', name: 'Lahore Strikers Football Club' },
      is_demo: true,
    },
    {
      id: 'demo-event-friendly-match-night',
      club_id: 'demo-club-lahore-strikers',
      venue_id: 'demo-venue-bahria-sports-complex',
      title: 'Friendly Match Night',
      description: 'Mixed squads, rotating players, and a fun evening under the lights.',
      sport: 'Football',
      event_date: futureDate(5),
      start_time: '19:30:00',
      end_time: '21:00:00',
      max_participants: 22,
      current_participants: 14,
      status: 'upcoming',
      chat_id: null,
      created_at: new Date().toISOString(),
      venue: demoClubs[0].main_venue ?? null,
      club: { id: 'demo-club-lahore-strikers', name: 'Lahore Strikers Football Club' },
      is_demo: true,
    },
    {
      id: 'demo-event-skill-improvement-session',
      club_id: 'demo-club-green-wickets',
      venue_id: 'demo-venue-model-town-cricket-ground',
      title: 'Skill Improvement Session',
      description: 'Batting technique, bowling control, and academy-style conditioning.',
      sport: 'Cricket',
      event_date: futureDate(3),
      start_time: '17:00:00',
      end_time: '19:00:00',
      max_participants: 28,
      current_participants: 19,
      status: 'upcoming',
      chat_id: null,
      created_at: new Date().toISOString(),
      venue: demoClubs[1].main_venue ?? null,
      club: { id: 'demo-club-green-wickets', name: 'Green Wickets Cricket Academy' },
      is_demo: true,
    },
  ];
}

const demoEvents = buildDemoEvents();

function getFallbackClubs() {
  return demoClubs.map((club) => ({ ...club }));
}

function findDemoClub(clubId: string) {
  return getFallbackClubs().find((club) => club.id === clubId) ?? null;
}

function findDemoEvent(eventId: string) {
  return demoEvents.find((event) => event.id === eventId) ?? null;
}

function filterClubs(clubs: Club[], filters?: { sport?: string; city?: string; activeOnly?: boolean; search?: string }) {
  const sport = filters?.sport?.trim().toLowerCase();
  const city = filters?.city?.trim().toLowerCase();
  const search = filters?.search?.trim().toLowerCase();

  return clubs.filter((club) => {
    if (filters?.activeOnly !== false && club.status !== 'active') {
      return false;
    }
    if (sport && sport !== 'all' && club.sport.toLowerCase() !== sport) {
      return false;
    }
    if (city && !club.city?.toLowerCase().includes(city)) {
      return false;
    }
    if (!search) {
      return true;
    }
    return [club.name, club.city, club.sport, club.description, club.venue_name, club.location]
      .filter(Boolean)
      .some((value) => String(value).toLowerCase().includes(search));
  });
}

async function enrichClubsWithVenues(clubs: Club[]) {
  const venueIds = Array.from(new Set(clubs.map((club) => club.main_venue_id).filter(Boolean))) as string[];
  if (!venueIds.length) {
    return clubs;
  }

  const { data, error } = await supabase
    .from('venues')
    .select('id, name, city, location')
    .in('id', venueIds);

  if (error) {
    logDev('[clubs] enrichClubsWithVenues failed', error);
    return clubs;
  }

  const venueById = new Map(((data as VenueLite[] | null) ?? []).map((venue) => [venue.id, venue]));
  return clubs.map((club) => {
    const venue = club.main_venue_id ? venueById.get(club.main_venue_id) ?? null : null;
    return {
      ...club,
      main_venue: venue,
      venue_name: venue?.name ?? club.venue_name ?? club.location ?? null,
    };
  });
}

async function loadDemoClubRequests(userId: string) {
  const raw = await AsyncStorage.getItem(`${DEMO_CLUB_REQUESTS_KEY}:${userId}`);
  if (!raw) return {} as Record<string, ClubMemberStatus>;
  try {
    return JSON.parse(raw) as Record<string, ClubMemberStatus>;
  } catch {
    return {} as Record<string, ClubMemberStatus>;
  }
}

async function saveDemoClubRequest(userId: string, clubId: string, status: ClubMemberStatus) {
  const requests = await loadDemoClubRequests(userId);
  requests[clubId] = status;
  await AsyncStorage.setItem(`${DEMO_CLUB_REQUESTS_KEY}:${userId}`, JSON.stringify(requests));
}

async function removeDemoClubRequest(userId: string, clubId: string) {
  const requests = await loadDemoClubRequests(userId);
  delete requests[clubId];
  await AsyncStorage.setItem(`${DEMO_CLUB_REQUESTS_KEY}:${userId}`, JSON.stringify(requests));
}

async function loadDemoJoinedEvents(userId: string) {
  const raw = await AsyncStorage.getItem(`${DEMO_CLUB_EVENTS_KEY}:${userId}`);
  if (!raw) return [] as string[];
  try {
    return JSON.parse(raw) as string[];
  } catch {
    return [] as string[];
  }
}

async function saveDemoJoinedEvent(userId: string, eventId: string) {
  const existing = await loadDemoJoinedEvents(userId);
  if (!existing.includes(eventId)) {
    existing.push(eventId);
    await AsyncStorage.setItem(`${DEMO_CLUB_EVENTS_KEY}:${userId}`, JSON.stringify(existing));
  }
}

export async function getClubs(filters?: { sport?: string; city?: string; activeOnly?: boolean; search?: string }) {
  const { data, error } = await supabase
    .from('clubs')
    .select('*')
    .order('created_at', { ascending: false });

  if (error) {
    logDev('[clubs] getClubs failed', error);
    return { data: filterClubs(getFallbackClubs(), filters), error: isSchemaRelatedError(error) ? null : error };
  }

  const enriched = await enrichClubsWithVenues((data as Club[] | null) ?? []);
  const filtered = filterClubs(enriched, filters);
  return { data: filtered.length > 0 ? filtered : filterClubs(getFallbackClubs(), filters), error: null };
}

export async function getClubById(clubId: string) {
  const { data, error } = await supabase
    .from('clubs')
    .select('*')
    .eq('id', clubId)
    .maybeSingle();

  if (error && !isNotFoundError(error)) {
    logDev('[clubs] getClubById failed', error);
    const demoClub = findDemoClub(clubId);
    return { data: demoClub, error: demoClub ? null : error };
  }

  if (!data) {
    return { data: findDemoClub(clubId), error: null };
  }

  const [enriched] = await enrichClubsWithVenues([data as Club]);
  const linkedVenuesResult = await getClubVenues(clubId);
  return {
    data: {
      ...enriched,
      linked_venues: linkedVenuesResult.data
        .map((entry) => entry.venue)
        .filter((venue): venue is VenueLite => Boolean(venue)),
    },
    error: null,
  };
}

export async function getClubVenues(clubId: string) {
  const demoClub = findDemoClub(clubId);
  const { data, error } = await supabase
    .from('club_venues')
    .select('id, club_id, venue_id, created_at')
    .eq('club_id', clubId);

  if (error) {
    if (isSchemaRelatedError(error) && demoClub?.linked_venues) {
      return {
        data: demoClub.linked_venues.map((venue) => ({
          id: `demo-club-venue-${venue.id}`,
          club_id: clubId,
          venue_id: venue.id,
          created_at: new Date().toISOString(),
          venue,
        })),
        error: null,
      };
    }
    logDev('[clubs] getClubVenues failed', error);
    return { data: [], error };
  }

  const rows = (data as { id: string; club_id: string; venue_id: string; created_at: string }[] | null) ?? [];
  const venueIds = rows.map((row) => row.venue_id).filter(Boolean);
  let venueById = new Map<string, VenueLite>();

  if (venueIds.length > 0) {
    const venuesResult = await supabase
      .from('venues')
      .select('id, name, city, location')
      .in('id', venueIds);
    if (!venuesResult.error) {
      venueById = new Map(((venuesResult.data as VenueLite[] | null) ?? []).map((venue) => [venue.id, venue]));
    }
  }

  const mapped = rows.map((row) => ({
    ...row,
    venue: venueById.get(row.venue_id) ?? null,
  }));

  if (mapped.length > 0) {
    return { data: mapped, error: null };
  }

  if (demoClub?.linked_venues) {
    return {
      data: demoClub.linked_venues.map((venue) => ({
        id: `demo-club-venue-${venue.id}`,
        club_id: clubId,
        venue_id: venue.id,
        created_at: new Date().toISOString(),
        venue,
      })),
      error: null,
    };
  }

  return { data: [], error: null };
}

export async function getClubMembershipStatus(clubId: string) {
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { data: null as ClubMemberStatus | null, error: null };
  }

  const { data, error } = await supabase
    .from('club_members')
    .select('status')
    .eq('club_id', clubId)
    .eq('user_id', user.id)
    .maybeSingle();

  if (error) {
    if (isSchemaRelatedError(error) || isNotFoundError(error) || findDemoClub(clubId)) {
      const requests = await loadDemoClubRequests(user.id);
      return { data: requests[clubId] ?? null, error: null };
    }
    return { data: null, error };
  }

  if (data?.status) {
    return { data: data.status as ClubMemberStatus, error: null };
  }

  const requests = await loadDemoClubRequests(user.id);
  return { data: requests[clubId] ?? null, error: null };
}

export async function requestJoinClub(clubId: string) {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: new Error('Please sign in to request club access.') };

  const existingStatus = await getClubMembershipStatus(clubId);
  if (existingStatus.data === 'pending') {
    return { data: null, error: new Error('Your request is already pending.') };
  }
  if (existingStatus.data === 'approved') {
    return { data: null, error: new Error('You are already a member of this club.') };
  }

  const clubResult = await getClubById(clubId);
  const club = clubResult.data;
  if (!club) {
    return { data: null, error: new Error('Club unavailable') };
  }

  if (club.status !== 'active') {
    return { data: null, error: new Error('Club is unavailable') };
  }

  if (club.max_members && club.current_members >= club.max_members) {
    return { data: null, error: new Error('Club is full right now.') };
  }

  const { data: blocked } = await isUserBlocked(club.created_by);
  if (blocked) {
    return { data: null, error: new Error('Cannot join this club') };
  }

  if (club.is_demo) {
    await saveDemoClubRequest(user.id, clubId, 'pending');
    return {
      data: {
        id: `demo-club-request-${clubId}-${user.id}`,
        club_id: clubId,
        user_id: user.id,
        role: 'member',
        status: 'pending',
        joined_at: null,
        created_at: new Date().toISOString(),
      },
      error: null,
    };
  }

  const { data, error } = await supabase
    .from('club_members')
    .insert({
      club_id: clubId,
      user_id: user.id,
      status: 'pending',
      role: 'member',
    })
    .select('*')
    .single();

  if (error) {
    if (isSchemaRelatedError(error)) {
      await saveDemoClubRequest(user.id, clubId, 'pending');
      return {
        data: {
          id: `demo-club-request-${clubId}-${user.id}`,
          club_id: clubId,
          user_id: user.id,
          role: 'member',
          status: 'pending',
          joined_at: null,
          created_at: new Date().toISOString(),
        },
        error: null,
      };
    }
    return { data: null, error };
  }

  if (club.created_by) {
    await createNotification({
      userId: club.created_by,
      type: 'match_invite',
      title: 'New Club Join Request',
      message: 'Someone has requested to join your club.',
      relatedId: clubId,
    });
  }

  return { data, error: null };
}

export async function cancelJoinRequest(clubId: string) {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: new Error('Not authenticated') };

  if (findDemoClub(clubId)) {
    await removeDemoClubRequest(user.id, clubId);
    return { error: null };
  }

  const { error } = await supabase
    .from('club_members')
    .delete()
    .eq('club_id', clubId)
    .eq('user_id', user.id)
    .eq('status', 'pending');

  if (error && isSchemaRelatedError(error)) {
    await removeDemoClubRequest(user.id, clubId);
    return { error: null };
  }

  return { error };
}

export async function getMyClubs(userId: string) {
  const { data, error } = await supabase
    .from('club_members')
    .select('*')
    .eq('user_id', userId)
    .neq('status', 'removed');

  let memberships = ((data as ClubMembershipRecord[] | null) ?? []).map((item) => ({ ...item }));
  if (error && !isSchemaRelatedError(error)) {
    return { data: memberships, error };
  }

  const clubIds = Array.from(new Set(memberships.map((item) => item.club_id)));
  if (clubIds.length > 0) {
    const clubsResult = await supabase.from('clubs').select('*').in('id', clubIds);
    if (!clubsResult.error) {
      const clubs = await enrichClubsWithVenues((clubsResult.data as Club[] | null) ?? []);
      const clubById = new Map(clubs.map((club) => [club.id, club]));
      memberships = memberships.map((item) => ({
        ...item,
        club: clubById.get(item.club_id) ?? null,
      }));
    }
  }

  const demoRequests = await loadDemoClubRequests(userId);
  const existingClubIds = new Set(memberships.map((item) => item.club_id));
  for (const [clubId, status] of Object.entries(demoRequests)) {
    if (existingClubIds.has(clubId)) continue;
    const club = findDemoClub(clubId);
    if (!club) continue;
    memberships.push({
      id: `demo-membership-${clubId}-${userId}`,
      club_id: clubId,
      user_id: userId,
      role: 'member',
      status,
      joined_at: status === 'approved' ? new Date().toISOString() : null,
      created_at: new Date().toISOString(),
      club,
      is_demo: true,
    });
  }

  memberships.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
  return { data: memberships, error: null };
}

export async function getClubMembers(clubId: string) {
  const { data, error } = await supabase
    .from('club_members')
    .select('*')
    .eq('club_id', clubId)
    .neq('status', 'removed');

  if (error) {
    if (isSchemaRelatedError(error) && demoClubMembers[clubId]) {
      return { data: demoClubMembers[clubId], error: null };
    }
    return { data: [], error };
  }

  const members = (data as ClubMembershipRecord[] | null) ?? [];
  const userIds = members.map((member) => member.user_id).filter(Boolean);

  let profilesById = new Map<string, ClubMemberProfile>();
  if (userIds.length > 0) {
    const profilesResult = await supabase
      .from('profiles')
      .select('id, full_name, avatar_url, city, favorite_sport')
      .in('id', userIds);

    if (!profilesResult.error) {
      profilesById = new Map(
        ((profilesResult.data as any[] | null) ?? []).map((profile) => [
          profile.id,
          {
            id: profile.id,
            full_name: profile.full_name,
            avatar_url: profile.avatar_url,
            city: profile.city,
            sport: profile.favorite_sport,
          },
        ])
      );
    }
  }

  const mapped = members.map((member) => ({
    ...member,
    profile: profilesById.get(member.user_id) ?? null,
  }));

  return {
    data: mapped.length > 0 ? mapped : demoClubMembers[clubId] ?? [],
    error: null,
  };
}

export async function getClubEvents(clubId: string) {
  const { data, error } = await supabase
    .from('club_events')
    .select('*')
    .eq('club_id', clubId)
    .neq('status', 'cancelled')
    .order('event_date', { ascending: true })
    .order('start_time', { ascending: true });

  if (error) {
    if (isSchemaRelatedError(error)) {
      return {
        data: demoEvents.filter((event) => event.club_id === clubId),
        error: null,
      };
    }
    return { data: [], error };
  }

  const events = (data as ClubEvent[] | null) ?? [];
  const venueIds = Array.from(new Set(events.map((event) => event.venue_id).filter(Boolean))) as string[];
  let venueById = new Map<string, VenueLite>();
  if (venueIds.length > 0) {
    const venuesResult = await supabase.from('venues').select('id, name, city, location').in('id', venueIds);
    if (!venuesResult.error) {
      venueById = new Map(((venuesResult.data as VenueLite[] | null) ?? []).map((venue) => [venue.id, venue]));
    }
  }

  const club = findDemoClub(clubId) ?? (await getClubById(clubId)).data;
  const mapped = events.map((event) => ({
    ...event,
    venue: event.venue_id ? venueById.get(event.venue_id) ?? null : null,
    club: club ? { id: club.id, name: club.name } : null,
  }));

  return {
    data: mapped.length > 0 ? mapped : demoEvents.filter((event) => event.club_id === clubId),
    error: null,
  };
}

export async function getClubEventById(eventId: string) {
  const { data, error } = await supabase
    .from('club_events')
    .select('*')
    .eq('id', eventId)
    .maybeSingle();

  if (error && !isNotFoundError(error)) {
    if (isSchemaRelatedError(error)) {
      return { data: findDemoEvent(eventId), error: null };
    }
    return { data: null, error };
  }

  if (!data) {
    return { data: findDemoEvent(eventId), error: null };
  }

  const clubResult = await getClubById((data as ClubEvent).club_id);
  let venue: VenueLite | null = null;
  if ((data as ClubEvent).venue_id) {
    const venueResult = await supabase
      .from('venues')
      .select('id, name, city, location')
      .eq('id', (data as ClubEvent).venue_id)
      .maybeSingle();
    if (!venueResult.error) {
      venue = (venueResult.data as VenueLite | null) ?? null;
    }
  }

  return {
    data: {
      ...(data as ClubEvent),
      venue,
      club: clubResult.data ? { id: clubResult.data.id, name: clubResult.data.name } : null,
    },
    error: null,
  };
}

export async function getClubEventParticipationStatus(eventId: string) {
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return { data: false, error: null };

  const { data, error } = await supabase
    .from('club_event_participants')
    .select('id')
    .eq('event_id', eventId)
    .eq('user_id', user.id)
    .maybeSingle();

  if (error) {
    if (isSchemaRelatedError(error) || findDemoEvent(eventId)) {
      const joined = await loadDemoJoinedEvents(user.id);
      return { data: joined.includes(eventId), error: null };
    }
    return { data: false, error };
  }

  if (data) {
    return { data: true, error: null };
  }

  const joined = await loadDemoJoinedEvents(user.id);
  return { data: joined.includes(eventId), error: null };
}

export async function joinClubEvent(eventId: string) {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: new Error('Please sign in to join this event.') };

  const eventResult = await getClubEventById(eventId);
  const event = eventResult.data;
  if (!event || event.status !== 'upcoming') {
    return { error: new Error('Event is unavailable') };
  }

  const alreadyJoined = await getClubEventParticipationStatus(eventId);
  if (alreadyJoined.data) {
    return { error: new Error('You have already joined this event.') };
  }

  if (event.is_demo) {
    await saveDemoJoinedEvent(user.id, eventId);
    return {
      data: {
        id: `demo-event-participant-${eventId}-${user.id}`,
        event_id: eventId,
        user_id: user.id,
        status: 'joined',
        joined_at: new Date().toISOString(),
        is_demo: true,
      } satisfies ClubEventParticipant,
      error: null,
    };
  }

  const membershipStatus = await getClubMembershipStatus(event.club_id);
  if (membershipStatus.data !== 'approved') {
    return { error: new Error('You must be an approved club member to join events.') };
  }

  const { data, error } = await supabase
    .from('club_event_participants')
    .insert({
      event_id: eventId,
      user_id: user.id,
      status: 'joined',
    })
    .select('*')
    .single();

  if (error) {
    if (isSchemaRelatedError(error)) {
      await saveDemoJoinedEvent(user.id, eventId);
      return {
        data: {
          id: `demo-event-participant-${eventId}-${user.id}`,
          event_id: eventId,
          user_id: user.id,
          status: 'joined',
          joined_at: new Date().toISOString(),
          is_demo: true,
        } satisfies ClubEventParticipant,
        error: null,
      };
    }
    return { data: null, error };
  }

  await createNotification({
    userId: user.id,
    type: 'match_joined',
    title: 'Event Joined',
    message: 'You have successfully joined the club event.',
    relatedId: event.club_id,
  });

  return { data, error: null };
}

export async function leaveClubEvent(eventId: string) {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: new Error('Not authenticated') };

  if (findDemoEvent(eventId)) {
    const existing = await loadDemoJoinedEvents(user.id);
    await AsyncStorage.setItem(
      `${DEMO_CLUB_EVENTS_KEY}:${user.id}`,
      JSON.stringify(existing.filter((id) => id !== eventId))
    );
    return { error: null };
  }

  const { error } = await supabase
    .from('club_event_participants')
    .delete()
    .eq('event_id', eventId)
    .eq('user_id', user.id);

  return { error };
}

export async function getMyClubEvents(userId: string) {
  const { data, error } = await supabase
    .from('club_event_participants')
    .select('*')
    .eq('user_id', userId);

  let entries: ClubEventParticipant[] = (data as ClubEventParticipant[] | null) ?? [];
  if (!error && entries.length > 0) {
    const events = await Promise.all(entries.map((entry) => getClubEventById(entry.event_id)));
    entries = entries.map((entry, index) => ({
      ...entry,
      event: events[index].data ?? null,
    }));
  }

  const demoJoinedEventIds = await loadDemoJoinedEvents(userId);
  for (const eventId of demoJoinedEventIds) {
    if (entries.some((entry) => entry.event_id === eventId)) continue;
    const event = findDemoEvent(eventId);
    if (!event) continue;
    entries.push({
      id: `demo-event-participant-${eventId}-${userId}`,
      event_id: eventId,
      user_id: userId,
      status: 'joined',
      joined_at: new Date().toISOString(),
      event,
      is_demo: true,
    });
  }

  return { data: entries, error: error && !isSchemaRelatedError(error) ? error : null };
}

export async function approveClubMember(clubId: string, userId: string) {
  const {
    data: { user: currentUser },
  } = await supabase.auth.getUser();
  if (!currentUser) return { error: new Error('Not authenticated') };

  const { data: adminCheck } = await supabase
    .from('club_members')
    .select('role')
    .eq('club_id', clubId)
    .eq('user_id', currentUser.id)
    .single();
  if (!adminCheck || adminCheck.role !== 'admin') return { error: new Error('Unauthorized') };

  const { data, error } = await supabase
    .from('club_members')
    .update({ status: 'approved', joined_at: new Date().toISOString() })
    .eq('club_id', clubId)
    .eq('user_id', userId)
    .select('*')
    .single();

  if (!error) {
    await createNotification({
      userId,
      type: 'invite_accepted',
      title: 'Club Application Approved',
      message: 'You are now a member of the club!',
      relatedId: clubId,
    });
  }

  return { data, error };
}

export async function rejectClubMember(clubId: string, userId: string) {
  const {
    data: { user: currentUser },
  } = await supabase.auth.getUser();
  if (!currentUser) return { error: new Error('Not authenticated') };

  const { data: adminCheck } = await supabase
    .from('club_members')
    .select('role')
    .eq('club_id', clubId)
    .eq('user_id', currentUser.id)
    .single();
  if (!adminCheck || adminCheck.role !== 'admin') return { error: new Error('Unauthorized') };

  const { data, error } = await supabase
    .from('club_members')
    .update({ status: 'rejected' })
    .eq('club_id', clubId)
    .eq('user_id', userId)
    .select('*')
    .single();

  if (!error) {
    await createNotification({
      userId,
      type: 'invite_rejected',
      title: 'Club Application Rejected',
      message: 'Your request to join the club was declined.',
      relatedId: clubId,
    });
  }

  return { data, error };
}
