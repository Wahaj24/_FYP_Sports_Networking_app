import { supabase } from "@/utils/supabase";

export type MatchInput = {
  sport: string;
  level: string;
  location: string;
  scheduledAt: string;
  maxPlayers: number;
};

export async function createMatch(input: MatchInput) {
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { data: null, error: authError ?? new Error("You must be logged in") };
  }

  return supabase.from("matches").insert({
    host_user_id: user.id,
    sport: input.sport,
    level: input.level,
    location: input.location,
    scheduled_at: input.scheduledAt,
    max_players: input.maxPlayers,
    current_players: 1,
    status: "open",
  });
}

export async function getUpcomingMatches(limit = 8) {
  return supabase
    .from("matches")
    .select("id, sport, level, location, scheduled_at, max_players, current_players, status, host_user_id")
    .gte("scheduled_at", new Date().toISOString())
    .order("scheduled_at", { ascending: true })
    .limit(limit);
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
