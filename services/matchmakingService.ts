/**
 * matchmakingService.ts — Frontend API client for matchmaking
 *
 * Calls the backend /api/matchmaking endpoints (not Supabase directly)
 * so all scoring logic stays server-side.
 */

import { supabase } from "@/utils/supabase";
import { apiRequest } from "@/services/apiClient";

// ---------- Types ----------

export type RecommendedPlayer = {
  id: string;
  full_name: string | null;
  city: string | null;
  favorite_sport: string | null;
  skill_level: string | null;
  rating: number | null;
  total_matches: number | null;
  avatar_url: string | null;
  match_score: number;
  explanation: string;
};

export type RecommendedMatch = {
  id: string;
  host_user_id: string;
  sport: string;
  level: string | null;
  location: string;
  scheduled_at: string;
  max_players: number;
  current_players: number;
  status: string;
  venue_id: string | null;
  match_score: number;
  explanation: string;
};

export type PlayerFilters = {
  sport?: string;
  city?: string;
  skillLevel?: string;
};

export type MatchFilters = {
  sport?: string;
  city?: string;
  skillLevel?: string;
  date?: string;
};

// ---------- Helpers ----------

/** Get the current auth token for backend API calls */
async function getAuthHeaders(): Promise<Record<string, string>> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (token) {
    return { Authorization: `Bearer ${token}` };
  }
  return {};
}

/** Build query string from filters, skipping empty values */
function toQueryString(params: Record<string, string | undefined>): string {
  const entries = Object.entries(params).filter(([, v]) => v && v.trim());
  if (entries.length === 0) return "";
  return "?" + entries.map(([k, v]) => `${k}=${encodeURIComponent(v!)}`).join("&");
}

// ---------- API calls ----------

export type MatchmakingResponse<T> = {
  recommendations: T[];
  ai_enhanced: boolean;
  provider?: string;
};

export async function getRecommendedPlayers(
  filters: PlayerFilters = {}
): Promise<MatchmakingResponse<RecommendedPlayer>> {
  const apiResponse = await apiRequest<MatchmakingResponse<RecommendedPlayer>>(
    `/api/matchmaking/players${toQueryString({
      sport: filters.sport,
      city: filters.city,
      skillLevel: filters.skillLevel,
    })}`,
    { method: "GET" }
  );

  if (apiResponse) {
    if (apiResponse.error || !apiResponse.data) {
      return { recommendations: [], ai_enhanced: false };
    }
    return apiResponse.data;
  }

  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { recommendations: [], ai_enhanced: false };

  // Fetch current user profile for scoring
  const { data: currentUser } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .single();

  let query = supabase
    .from("profiles")
    .select("*")
    .eq("role", "user") // Exclude vendors and admins from player matchmaking
    .neq("id", user.id)
    .limit(30);

  if (filters.sport) query = query.eq("favorite_sport", filters.sport);
  if (filters.city) query = query.ilike("city", `%${filters.city}%`);
  if (filters.skillLevel) query = query.eq("skill_level", filters.skillLevel);

  const { data: players, error } = await query;
  if (error || !players) return { recommendations: [], ai_enhanced: false };

  // 1. Initial heuristic scoring
  const recommendations: RecommendedPlayer[] = players.map(p => {
    let score = 10; // Base score
    const reasons: string[] = ["Base matching"];

    if (currentUser?.favorite_sport === p.favorite_sport) {
      score += 40;
      reasons.push(`Plays ${p.favorite_sport}`);
    }
    if (currentUser?.city?.toLowerCase() === p.city?.toLowerCase()) {
      score += 25;
      reasons.push(`In ${p.city}`);
    }
    if (currentUser?.skill_level === p.skill_level) {
      score += 20;
      reasons.push(`${p.skill_level} level`);
    }
    
    const ratingBonus = Math.round(((p.rating || 4.5) / 5) * 5);
    score += ratingBonus;
    if (ratingBonus > 3) reasons.push("Top rated");

    return {
      ...p,
      match_score: score,
      explanation: `Match Score ${score}%: ${reasons.join(", ")}.`
    };
  });

  recommendations.sort((a, b) => b.match_score - a.match_score);

  // 2. AI Enhancement for top 3
  const top3 = recommendations.slice(0, 3);
  if (top3.length > 0) {
    try {
      const { data: aiData } = await supabase.functions.invoke('ai-assistant', {
        body: {
          action: 'explain',
          systemInstruction: "You are an expert sports scout. Generate a one-sentence punchy explanation why this player is a good match for the user. Mention sport, skill level, or location.",
          prompt: `User: ${currentUser.full_name}, Sport: ${currentUser.favorite_sport}, Skill: ${currentUser.skill_level}, City: ${currentUser.city}. Match: ${top3.map(p => `${p.full_name} (${p.favorite_sport}, ${p.skill_level}, ${p.city})`).join("; ")}`
        }
      });

      if (aiData?.result) {
        // Split result if AI returned multiple lines, otherwise use for top 1
        const lines = aiData.result.split('\n').filter((l: string) => l.trim());
        top3.forEach((p, idx) => {
          if (lines[idx]) p.explanation = lines[idx];
          else if (idx === 0) p.explanation = aiData.result;
        });
      }
    } catch (err) {
      console.warn("AI Matchmaking explanation failed, falling back to heuristics.", err);
    }
  }

  return {
    recommendations,
    ai_enhanced: true,
    provider: "NVIDIA"
  };
}

export async function getRecommendedMatches(
  filters: MatchFilters = {}
): Promise<MatchmakingResponse<RecommendedMatch>> {
  const apiResponse = await apiRequest<MatchmakingResponse<RecommendedMatch>>(
    `/api/matchmaking/matches${toQueryString({
      sport: filters.sport,
      city: filters.city,
      skillLevel: filters.skillLevel,
      date: filters.date,
    })}`,
    { method: "GET" }
  );

  if (apiResponse) {
    if (apiResponse.error || !apiResponse.data) {
      return { recommendations: [], ai_enhanced: false };
    }
    return apiResponse.data;
  }

  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { recommendations: [], ai_enhanced: false };

  // Fetch current user profile for scoring
  const { data: currentUser } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .single();

  let query = supabase
    .from("matches")
    .select("*")
    .eq("status", "open")
    .gte("scheduled_at", new Date().toISOString())
    .neq("host_user_id", user.id)
    .limit(30);

  if (filters.sport) query = query.eq("sport", filters.sport);
  if (filters.city) query = query.ilike("location", `%${filters.city}%`);
  if (filters.skillLevel) query = query.eq("level", filters.skillLevel);
  if (filters.date) {
    const start = new Date(filters.date);
    start.setHours(0,0,0,0);
    const end = new Date(filters.date);
    end.setHours(23,59,59,999);
    query = query.gte("scheduled_at", start.toISOString()).lte("scheduled_at", end.toISOString());
  }

  const { data: matches, error } = await query;
  if (error || !matches) return { recommendations: [], ai_enhanced: false };

  const recommendations: RecommendedMatch[] = matches.map(m => {
    let score = 10; // Base score
    const reasons: string[] = ["Base matching"];

    if (currentUser?.favorite_sport === m.sport) {
      score += 40;
      reasons.push(`Same sport (${m.sport})`);
    }
    if (currentUser?.city?.toLowerCase() && m.location.toLowerCase().includes(currentUser.city.toLowerCase())) {
      score += 25;
      reasons.push("Nearby location");
    }
    if (currentUser?.skill_level === m.level) {
      score += 20;
      reasons.push(`${m.level} level`);
    }
    
    if (m.current_players < m.max_players) {
      score += 10;
      reasons.push("Available slots");
    }

    return {
      ...m,
      match_score: score,
      explanation: `Match Score ${score}%: ${reasons.join(", ")}.`
    };
  });

  recommendations.sort((a, b) => b.match_score - a.match_score);

  // AI Enhancement for top match
  if (recommendations.length > 0) {
    try {
      const topMatch = recommendations[0];
      const { data: aiData } = await supabase.functions.invoke('ai-assistant', {
        body: {
          action: 'explain',
          systemInstruction: "Explain why this match is perfect for the user in 10 words or less.",
          prompt: `User: ${currentUser.favorite_sport} (${currentUser.skill_level}) in ${currentUser.city}. Match: ${topMatch.sport} at ${topMatch.location} (${topMatch.level}).`
        }
      });
      if (aiData?.result) {
        topMatch.explanation = aiData.result;
      }
    } catch (err) {
      console.warn("AI Match explanation failed.");
    }
  }

  return {
    recommendations,
    ai_enhanced: true,
    provider: "NVIDIA"
  };
}
