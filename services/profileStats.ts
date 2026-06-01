import { supabase } from "@/utils/supabase";
import { getPlayerAverageRating } from "@/services/ratings";

export type ProfileStats = {
  hosted: number;
  joined: number;
  completed: number;
  cancelled: number;
  completedChallenges: number;
  reviewCount: number;
  averageRating: number;
  winRate: number | null;
  sportsmanship: number | null;
  matchesPlayed: number;
  venueBookings: number;
  coachBookings: number;
  clubsJoined: number;
};

async function getCurrentUserId(userId?: string): Promise<string | null> {
  if (userId) return userId;

  const {
    data: { session },
    error: sessionError,
  } = await supabase.auth.getSession();

  if (session?.user?.id) return session.user.id;
  if (sessionError) return null;

  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) return null;
  return user.id;
}

export async function calculateHostedMatches(userId?: string) {
  const id = await getCurrentUserId(userId);
  if (!id) return 0;

  const { count, error } = await supabase
    .from("matches")
    .select("id", { count: "exact", head: true })
    .eq("host_user_id", id);

  if (error) {
    console.error("[profileStats] calculateHostedMatches error:", error);
    return 0;
  }

  return count ?? 0;
}

export async function calculateJoinedMatches(userId?: string) {
  const id = await getCurrentUserId(userId);
  if (!id) return 0;

  const { count, error } = await supabase
    .from("match_participants")
    .select("id", { count: "exact", head: true })
    .eq("user_id", id)
    .eq("status", "accepted");

  if (error) {
    console.error("[profileStats] calculateJoinedMatches error:", error);
    return 0;
  }

  return count ?? 0;
}

export async function calculateCompletedMatches(userId?: string) {
  const id = await getCurrentUserId(userId);
  if (!id) return 0;

  const { count, error } = await supabase
    .from("match_participants")
    .select("matches!inner(id,status)", { count: "exact", head: true })
    .eq("user_id", id)
    .eq("status", "accepted")
    .eq("matches.status", "completed");

  if (error) {
    console.error("[profileStats] calculateCompletedMatches error:", error);
    return 0;
  }

  return count ?? 0;
}

export async function calculateCancelledMatches(userId?: string) {
  const id = await getCurrentUserId(userId);
  if (!id) return 0;

  try {
    const { data: participantRows, error: participantError } = await supabase
      .from("match_participants")
      .select("match_id, matches!inner(id,status)")
      .eq("user_id", id)
      .eq("status", "accepted")
      .eq("matches.status", "cancelled");

    if (participantError) {
      console.error("[profileStats] calculateCancelledMatches participant query error:", participantError);
    }

    const { data: hostRows, error: hostError } = await supabase
      .from("matches")
      .select("id")
      .eq("host_user_id", id)
      .eq("status", "cancelled");

    if (hostError) {
      console.error("[profileStats] calculateCancelledMatches host query error:", hostError);
    }

    const cancelledIds = new Set<string>();
    if (participantRows && Array.isArray(participantRows)) {
      participantRows.forEach((row) => {
        if (row?.match_id) cancelledIds.add(row.match_id);
      });
    }
    if (hostRows && Array.isArray(hostRows)) {
      hostRows.forEach((row) => {
        if (row?.id) cancelledIds.add(row.id);
      });
    }

    return cancelledIds.size;
  } catch (err) {
    console.error("[profileStats] calculateCancelledMatches error:", err);
    return 0;
  }
}

export async function calculateMatchesPlayed(userId?: string) {
  const id = await getCurrentUserId(userId);
  if (!id) return 0;

  try {
    const { data: participantRows, error: participantError } = await supabase
      .from("match_participants")
      .select("match_id")
      .eq("user_id", id)
      .eq("status", "accepted");

    if (participantError) {
      console.error("[profileStats] calculateMatchesPlayed participant query error:", participantError);
      return 0;
    }

    const { data: hostRows, error: hostError } = await supabase
      .from("matches")
      .select("id")
      .eq("host_user_id", id);

    if (hostError) {
      console.error("[profileStats] calculateMatchesPlayed host query error:", hostError);
      return 0;
    }

    const uniqueMatches = new Set<string>();
    if (participantRows && Array.isArray(participantRows)) {
      participantRows.forEach((row) => {
        if (row?.match_id) uniqueMatches.add(row.match_id);
      });
    }
    if (hostRows && Array.isArray(hostRows)) {
      hostRows.forEach((row) => {
        if (row?.id) uniqueMatches.add(row.id);
      });
    }

    return uniqueMatches.size;
  } catch (err) {
    console.error("[profileStats] calculateMatchesPlayed error:", err);
    return 0;
  }
}

function calculateWinRateFromRows(rows: any[], userId: string) {
  const completedRows = Array.isArray(rows) ? rows : [];
  const totalCompleted = completedRows.length;
  if (totalCompleted === 0) return null;

  let wins = 0;
  completedRows.forEach((row) => {
    const match = Array.isArray(row.matches) ? row.matches[0] : row.matches;
    if (!match) return;

    if (match.winner_user_id && match.winner_user_id === userId) {
      wins += 1;
      return;
    }

    if (match.winner_team && match.winner_team !== "draw") {
      if (match.host_user_id === userId && match.winner_team === "home") {
        wins += 1;
      }

      const participantTeam = row.team ?? row.role ?? null;
      if (participantTeam && participantTeam === match.winner_team) {
        wins += 1;
      }
    }
  });

  return Math.round((wins / totalCompleted) * 100);
}

export async function calculateWinRate(userId?: string) {
  const id = await getCurrentUserId(userId);
  if (!id) return null;

  try {
    const { data, error } = await supabase
      .from("match_participants")
      .select("match_id, team, role, matches!inner(winner_team, winner_user_id, host_user_id, status)")
      .eq("user_id", id)
      .eq("status", "accepted")
      .eq("matches.status", "completed");

    if (!error && data) {
      return calculateWinRateFromRows(data, id);
    }

    // Fallback: try a simpler query when some columns are missing.
    const { data: fallbackData, error: fallbackError } = await supabase
      .from("match_participants")
      .select("match_id, matches!inner(winner_team, host_user_id, status)")
      .eq("user_id", id)
      .eq("status", "accepted")
      .eq("matches.status", "completed");

    if (fallbackError) {
      console.error("[profileStats] calculateWinRate fallback query error:", fallbackError);
      return null;
    }

    return calculateWinRateFromRows(fallbackData ?? [], id);
  } catch (err) {
    console.error("[profileStats] calculateWinRate error:", err);
    return null;
  }
}

export async function calculateAverageRating(userId?: string) {
  const id = await getCurrentUserId(userId);
  if (!id) return { averageRating: 0, ratingCount: 0 };
  return getPlayerAverageRating(id);
}

export async function calculateSportsmanship(userId?: string) {
  const id = await getCurrentUserId(userId);
  if (!id) return null;

  const { data, error } = await supabase
    .from("player_ratings")
    .select("sportsmanship_rating")
    .eq("rated_user_id", id);

  if (error || !data) {
    if (error) {
      console.error("[profileStats] calculateSportsmanship error:", error);
    }
    return null;
  }

  const ratings = (data as { sportsmanship_rating?: number }[]).map((row) => row.sportsmanship_rating ?? 0);
  if (ratings.length === 0) return null;
  const avg = ratings.reduce((sum, value) => sum + value, 0) / ratings.length;
  return Math.round(avg * 10) / 10;
}

export async function calculateChallengesCompleted(userId?: string) {
  const id = await getCurrentUserId(userId);
  if (!id) return 0;

  const { count, error } = await supabase
    .from("challenge_participants")
    .select("id", { count: "exact", head: true })
    .eq("user_id", id)
    .eq("status", "completed");

  if (error) {
    console.error("[profileStats] calculateChallengesCompleted error:", error);
    return 0;
  }

  return count ?? 0;
}

export async function calculateVenueBookings(userId?: string) {
  const id = await getCurrentUserId(userId);
  if (!id) return 0;

  const { count, error } = await supabase
    .from("venue_bookings")
    .select("id", { count: "exact", head: true })
    .eq("user_id", id)
    .neq("status", "cancelled");

  if (error) {
    console.error("[profileStats] calculateVenueBookings error:", error);
    return 0;
  }

  return count ?? 0;
}

export async function calculateCoachBookings(userId?: string) {
  const id = await getCurrentUserId(userId);
  if (!id) return 0;

  const { count, error } = await supabase
    .from("coach_bookings")
    .select("id", { count: "exact", head: true })
    .eq("user_id", id)
    .neq("booking_status", "cancelled");

  if (error) {
    console.error("[profileStats] calculateCoachBookings error:", error);
    return 0;
  }

  return count ?? 0;
}

export async function calculateClubsJoined(userId?: string) {
  const id = await getCurrentUserId(userId);
  if (!id) return 0;

  const { count, error } = await supabase
    .from("club_members")
    .select("id", { count: "exact", head: true })
    .eq("user_id", id)
    .eq("status", "approved");

  if (error) {
    console.error("[profileStats] calculateClubsJoined error:", error);
    return 0;
  }

  return count ?? 0;
}

export async function getUserProfileStats(userId?: string): Promise<ProfileStats> {
  const id = await getCurrentUserId(userId);
  if (!id) {
    return {
      hosted: 0,
      joined: 0,
      completed: 0,
      cancelled: 0,
      completedChallenges: 0,
      reviewCount: 0,
      averageRating: 0,
      winRate: null,
      sportsmanship: null,
      matchesPlayed: 0,
      venueBookings: 0,
      coachBookings: 0,
      clubsJoined: 0,
    };
  }

  const [hosted, joined, completed, cancelled, completedChallenges, ratingSummary, winRate, sportsmanship, venueBookings, coachBookings, clubsJoined, matchesPlayed] =
    await Promise.all([
      calculateHostedMatches(id),
      calculateJoinedMatches(id),
      calculateCompletedMatches(id),
      calculateCancelledMatches(id),
      calculateChallengesCompleted(id),
      getPlayerAverageRating(id),
      calculateWinRate(id),
      calculateSportsmanship(id),
      calculateVenueBookings(id),
      calculateCoachBookings(id),
      calculateClubsJoined(id),
      calculateMatchesPlayed(id),
    ]);

  return {
    hosted,
    joined,
    completed,
    cancelled,
    completedChallenges,
    reviewCount: ratingSummary.ratingCount,
    averageRating: ratingSummary.averageRating,
    winRate,
    sportsmanship,
    matchesPlayed,
    venueBookings,
    coachBookings,
    clubsJoined,
  };
}
