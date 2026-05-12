import { supabase } from "@/utils/supabase";

export type MatchInput = {
  sport: string;
  level: string;
  location: string;
  scheduledAt: string;
  maxPlayers: number;
  venueId?: string | null;
};

export type MatchRow = {
  id: string;
  host_user_id: string;
  venue_id: string | null;
  sport: string;
  level: string | null;
  location: string;
  scheduled_at: string;
  max_players: number;
  current_players: number;
  status: "open" | "full" | "cancelled" | "completed";
};

export async function createMatch(input: MatchInput) {
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { data: null, error: authError ?? new Error("You must be logged in") };
  }

  const { data: match, error } = await supabase
    .from("matches")
    .insert({
    host_user_id: user.id,
    venue_id: input.venueId ?? null,
    sport: input.sport,
    level: input.level,
    location: input.location,
    scheduled_at: input.scheduledAt,
    max_players: input.maxPlayers,
    current_players: 1,
    status: "open",
    })
    .select("id, sport")
    .single();

  if (error || !match) {
    return { data: match, error };
  }

  const { error: participantError } = await supabase.from("match_participants").insert({
    match_id: match.id,
    user_id: user.id,
    role: "host",
    status: "accepted",
  });

  if (participantError) {
    return { data: match, error: participantError };
  }

  const { data: room, error: roomError } = await supabase
    .from("chat_rooms")
    .insert({
      type: "group",
      name: `${input.sport} Match`,
      match_id: match.id,
      created_by: user.id,
    })
    .select("id")
    .single();

  if (!roomError && room) {
    await supabase.from("chat_room_members").insert({
      room_id: room.id,
      user_id: user.id,
    });
  }

  return { data: match, error: null };
}

export async function getUpcomingMatches(limit = 8) {
  return supabase
    .from("matches")
    .select("id, sport, level, location, scheduled_at, max_players, current_players, status, host_user_id, venue_id")
    .gte("scheduled_at", new Date().toISOString())
    .order("scheduled_at", { ascending: true })
    .limit(limit);
}

export async function getMatchById(matchId: string) {
  return supabase
    .from("matches")
    .select("id, sport, level, location, scheduled_at, max_players, current_players, status, host_user_id, venue_id")
    .eq("id", matchId)
    .single();
}

export async function getMatchParticipants(matchId: string) {
  return supabase
    .from("match_participants")
    .select("id, match_id, user_id, role, status, profiles(id, full_name, avatar_url, rating, skill_level)")
    .eq("match_id", matchId)
    .eq("status", "accepted")
    .order("created_at", { ascending: true });
}

export async function joinMatch(matchId: string) {
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { data: null, error: authError ?? new Error("You must be logged in") };
  }

  const { data: match, error: matchError } = await getMatchById(matchId);
  if (matchError || !match) {
    return { data: null, error: matchError ?? new Error("Match not found") };
  }

  if (match.status !== "open") {
    return { data: null, error: new Error("This match is not open for joining") };
  }

  if ((match.current_players ?? 0) >= match.max_players) {
    return { data: null, error: new Error("This match is full") };
  }

  const { error: participantError } = await supabase.from("match_participants").upsert({
    match_id: matchId,
    user_id: user.id,
    role: "player",
    status: "accepted",
  });

  if (participantError) {
    return { data: null, error: participantError };
  }

  const nextCount = Math.min(match.max_players, (match.current_players ?? 0) + 1);
  const nextStatus = nextCount >= match.max_players ? "full" : "open";
  await supabase.from("matches").update({ current_players: nextCount, status: nextStatus }).eq("id", matchId);

  const { data: rooms } = await supabase.from("chat_rooms").select("id").eq("match_id", matchId).eq("type", "group");
  const room = rooms?.[0];
  if (room) {
    await supabase.from("chat_room_members").insert({ room_id: room.id, user_id: user.id });
  }

  return { data: { joined: true }, error: null };
}

export async function leaveMatch(matchId: string) {
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { data: null, error: authError ?? new Error("You must be logged in") };
  }

  const { data: match } = await getMatchById(matchId);
  if (match?.host_user_id === user.id) {
    return { data: null, error: new Error("Hosts should cancel the match instead of leaving") };
  }

  const { error } = await supabase
    .from("match_participants")
    .update({ status: "left" })
    .eq("match_id", matchId)
    .eq("user_id", user.id);

  if (!error && match) {
    const nextCount = Math.max(1, (match.current_players ?? 1) - 1);
    await supabase.from("matches").update({ current_players: nextCount, status: "open" }).eq("id", matchId);
  }

  return { data: { left: !error }, error };
}

export async function updateMatchStatus(matchId: string, status: "cancelled" | "completed") {
  return supabase.from("matches").update({ status }).eq("id", matchId);
}

export async function createInvitation(matchId: string, receiverId: string) {
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { data: null, error: authError ?? new Error("You must be logged in") };
  }

  return supabase.from("match_invitations").insert({
    match_id: matchId,
    sender_id: user.id,
    receiver_id: receiverId,
    status: "pending",
  });
}

export async function getMyHostedMatchesCount() {
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { count: 0, error: null };
  }

  return supabase
    .from("matches")
    .select("id", { count: "exact", head: true })
    .eq("host_user_id", user.id);
}

export async function getMyDashboardStats() {
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { data: { hosted: 0, joined: 0, upcoming: 0 }, error: null };
  }

  const [hosted, joined, upcoming] = await Promise.all([
    supabase.from("matches").select("id", { count: "exact", head: true }).eq("host_user_id", user.id),
    supabase.from("match_participants").select("id", { count: "exact", head: true }).eq("user_id", user.id).eq("status", "accepted"),
    supabase
      .from("match_participants")
      .select("matches!inner(id,scheduled_at)", { count: "exact", head: true })
      .eq("user_id", user.id)
      .eq("status", "accepted")
      .gte("matches.scheduled_at", new Date().toISOString()),
  ]);

  return {
    data: {
      hosted: hosted.count ?? 0,
      joined: joined.count ?? 0,
      upcoming: upcoming.count ?? 0,
    },
    error: hosted.error || joined.error || upcoming.error,
  };
}
