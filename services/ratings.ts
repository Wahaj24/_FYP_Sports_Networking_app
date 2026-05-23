/**
 * services/ratings.ts — Player Ratings & Feedback Service
 *
 * Handles submitting ratings, fetching reviews, and updating average ratings.
 * Uses the `player_ratings` table (not the older `reviews` table).
 *
 * SUPABASE SETUP REQUIRED:
 * ─────────────────────────
 * 1. Create table `player_ratings` with columns:
 *    id (uuid, PK, default gen_random_uuid()),
 *    match_id (uuid, FK → matches.id),
 *    rater_id (uuid, FK → profiles.id),
 *    rated_user_id (uuid, FK → profiles.id),
 *    skill_rating (int2, CHECK 1–5),
 *    sportsmanship_rating (int2, CHECK 1–5),
 *    teamwork_rating (int2, CHECK 1–5),
 *    overall_rating (numeric(2,1)),
 *    feedback (text, nullable),
 *    created_at (timestamptz, default now())
 *
 * 2. Add UNIQUE constraint:
 *    UNIQUE(match_id, rater_id, rated_user_id)
 *    — prevents duplicate ratings
 *
 * 3. RLS policies:
 *    - INSERT: user can insert only if rater_id = auth.uid()
 *              AND user participated in match
 *              AND rater_id != rated_user_id
 *              AND match status = 'completed'
 *    - SELECT: anyone can read ratings (public reviews)
 *    - UPDATE/DELETE: not allowed (ratings are immutable)
 *
 * 4. Ensure profiles table has columns:
 *    - rating (numeric, nullable)
 *    - rating_count (integer, default 0)
 */

import { supabase } from "@/utils/supabase";

// ─── Types ───────────────────────────────────────────────────────────────────

export interface PlayerRating {
  id: string;
  match_id: string;
  rater_id: string;
  rated_user_id: string;
  skill_rating: number;
  sportsmanship_rating: number;
  teamwork_rating: number;
  overall_rating: number;
  feedback: string | null;
  created_at: string;
}

export interface PlayerRatingWithDetails extends PlayerRating {
  profiles?: {
    full_name: string | null;
    avatar_url: string | null;
    username: string | null;
  } | null;
  matches?: {
    sport: string;
    location: string;
    scheduled_at: string;
  } | null;
}

export interface RatingPayload {
  matchId: string;
  ratedUserId: string;
  skillRating: number;
  sportsmanshipRating: number;
  teamworkRating: number;
  feedback?: string;
}

export interface RateablePlayer {
  user_id: string;
  full_name: string | null;
  avatar_url: string | null;
  skill_level: string | null;
  rating: number | null;
  alreadyRated: boolean;
}

// ─── Get Rateable Players ────────────────────────────────────────────────────

/**
 * Fetch other participants from a completed match, marking which ones
 * the current user has already rated.
 */
export async function getRateablePlayers(matchId: string): Promise<{
  players: RateablePlayer[];
  error: string | null;
}> {
  try {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return { players: [], error: "Not authenticated" };

    // Get all accepted participants except current user
    const { data: participants, error: partError } = await supabase
      .from("match_participants")
      .select("user_id, profiles(full_name, avatar_url, skill_level, rating)")
      .eq("match_id", matchId)
      .eq("status", "accepted")
      .neq("user_id", user.id);

    if (partError) {
      if (__DEV__) console.error("[ratings] getRateablePlayers participants error:", partError);
      return { players: [], error: "Could not load players to rate" };
    }
    if (!participants?.length) return { players: [], error: null };

    // Check which players the current user has already rated
    const { data: existingRatings } = await supabase
      .from("player_ratings")
      .select("rated_user_id")
      .eq("match_id", matchId)
      .eq("rater_id", user.id);

    const ratedIds = new Set(existingRatings?.map((r) => r.rated_user_id) ?? []);

    const players: RateablePlayer[] = participants.map((p) => {
      const profile = Array.isArray(p.profiles) ? p.profiles[0] : p.profiles;
      return {
        user_id: p.user_id,
        full_name: (profile as any)?.full_name ?? null,
        avatar_url: (profile as any)?.avatar_url ?? null,
        skill_level: (profile as any)?.skill_level ?? null,
        rating: (profile as any)?.rating ?? null,
        alreadyRated: ratedIds.has(p.user_id),
      };
    });

    return { players, error: null };
  } catch (err: any) {
    if (__DEV__) console.error("[ratings] getRateablePlayers error:", err);
    return { players: [], error: "Could not load players to rate" };
  }
}

// ─── Check If User Can Rate ─────────────────────────────────────────────────

/**
 * Verify that the current user participated in the match
 * and the match is completed.
 */
export async function checkUserCanRate(matchId: string): Promise<{
  canRate: boolean;
  reason: string | null;
}> {
  try {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return { canRate: false, reason: "Not authenticated" };

    // Check match status
    const { data: match } = await supabase
      .from("matches")
      .select("status")
      .eq("id", matchId)
      .single();

    if (!match) return { canRate: false, reason: "Match not found" };
    if (match.status !== "completed") {
      return { canRate: false, reason: "Match is not completed yet" };
    }

    // Check participation
    const { data: participation } = await supabase
      .from("match_participants")
      .select("id")
      .eq("match_id", matchId)
      .eq("user_id", user.id)
      .eq("status", "accepted")
      .maybeSingle();

    if (!participation) {
      return { canRate: false, reason: "You did not participate in this match" };
    }

    return { canRate: true, reason: null };
  } catch {
    return { canRate: false, reason: "Verification failed" };
  }
}

// ─── Check If Already Rated ─────────────────────────────────────────────────

/**
 * Check if the current user has already rated a specific player
 * for a specific match.
 */
export async function hasUserRated(
  matchId: string,
  ratedUserId: string
): Promise<boolean> {
  try {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return false;

    const { data } = await supabase
      .from("player_ratings")
      .select("id")
      .eq("match_id", matchId)
      .eq("rater_id", user.id)
      .eq("rated_user_id", ratedUserId)
      .maybeSingle();

    return !!data;
  } catch {
    return false;
  }
}

// ─── Submit Rating ───────────────────────────────────────────────────────────

/**
 * Submit a player rating. Validates inputs, inserts into player_ratings,
 * and updates the rated player's average rating in profiles.
 */
export async function submitPlayerRating(payload: RatingPayload): Promise<{
  success: boolean;
  error: string | null;
}> {
  try {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return { success: false, error: "Not authenticated" };

    // Rule: Cannot rate yourself
    if (user.id === payload.ratedUserId) {
      return { success: false, error: "You cannot rate yourself" };
    }

    // Validate rating values (1–5)
    const { skillRating, sportsmanshipRating, teamworkRating } = payload;
    if (
      [skillRating, sportsmanshipRating, teamworkRating].some(
        (v) => v < 1 || v > 5 || !Number.isInteger(v)
      )
    ) {
      return { success: false, error: "Ratings must be integers between 1 and 5" };
    }

    // Calculate overall rating
    const overall_rating =
      Math.round(((skillRating + sportsmanshipRating + teamworkRating) / 3) * 10) / 10;

    // Insert rating
    const { error: insertError } = await supabase.from("player_ratings").insert({
      match_id: payload.matchId,
      rater_id: user.id,
      rated_user_id: payload.ratedUserId,
      skill_rating: skillRating,
      sportsmanship_rating: sportsmanshipRating,
      teamwork_rating: teamworkRating,
      overall_rating,
      feedback: payload.feedback?.trim() || null,
    });

    if (insertError) {
      // Handle unique constraint violation
      if (insertError.code === "23505") {
        return { success: false, error: "You have already rated this player for this match" };
      }
      if (__DEV__) console.error("[ratings] submitPlayerRating insert error:", insertError);
      return { success: false, error: "Could not submit rating. Please try again." };
    }

    // Update the rated player's average rating
    await updatePlayerAverageRating(payload.ratedUserId);

    return { success: true, error: null };
  } catch (err: any) {
    if (__DEV__) console.error("[ratings] submitPlayerRating error:", err);
    return { success: false, error: "Could not submit rating. Please try again." };
  }
}

// ─── Get Player Ratings ──────────────────────────────────────────────────────

/**
 * Fetch all ratings/reviews received by a player, with rater info and match info.
 */
export async function getPlayerRatings(userId: string): Promise<{
  ratings: PlayerRatingWithDetails[];
  error: string | null;
}> {
  try {
    const { data, error } = await supabase
      .from("player_ratings")
      .select(
        `id, match_id, rater_id, rated_user_id, skill_rating, sportsmanship_rating,
         teamwork_rating, overall_rating, feedback, created_at,
         profiles!player_ratings_rater_id_fkey(full_name, avatar_url, username),
         matches(sport, location, scheduled_at)`
      )
      .eq("rated_user_id", userId)
      .order("created_at", { ascending: false });

    if (error) {
      // Fallback: try without FK alias if foreign key name differs
      const { data: fallbackData, error: fallbackError } = await supabase
        .from("player_ratings")
        .select(
          `id, match_id, rater_id, rated_user_id, skill_rating, sportsmanship_rating,
           teamwork_rating, overall_rating, feedback, created_at`
        )
        .eq("rated_user_id", userId)
        .order("created_at", { ascending: false });

      if (fallbackError) return { ratings: [], error: fallbackError.message };
      return { ratings: (fallbackData ?? []) as PlayerRatingWithDetails[], error: null };
    }

    return { ratings: (data ?? []) as unknown as PlayerRatingWithDetails[], error: null };
  } catch (err: any) {
    return { ratings: [], error: err?.message || "Failed to load ratings" };
  }
}

// ─── Get Average Rating ──────────────────────────────────────────────────────

/**
 * Get a player's current average rating and total rating count.
 */
export async function getPlayerAverageRating(userId: string): Promise<{
  averageRating: number;
  ratingCount: number;
}> {
  try {
    const { data } = await supabase
      .from("player_ratings")
      .select("overall_rating")
      .eq("rated_user_id", userId);

    if (!data || data.length === 0) return { averageRating: 0, ratingCount: 0 };

    const sum = data.reduce((acc, r) => acc + (r.overall_rating ?? 0), 0);
    return {
      averageRating: Math.round((sum / data.length) * 10) / 10,
      ratingCount: data.length,
    };
  } catch {
    return { averageRating: 0, ratingCount: 0 };
  }
}

// ─── Update Player Average Rating ────────────────────────────────────────────

/**
 * Recalculate and update a player's average rating and rating_count
 * in the profiles table after a new rating is submitted.
 */
export async function updatePlayerAverageRating(userId: string): Promise<void> {
  try {
    const { averageRating, ratingCount } = await getPlayerAverageRating(userId);

    await supabase
      .from("profiles")
      .update({
        rating: averageRating,
        rating_count: ratingCount,
      })
      .eq("id", userId);
  } catch (err) {
    console.error("[ratings] Failed to update average rating:", err);
  }
}

// ─── Get Pending Ratings ─────────────────────────────────────────────────────

/**
 * Get completed matches where the current user participated but
 * has not yet rated all other participants.
 * Returns match IDs with pending rating counts.
 */
export async function getPendingRatingsForUser(): Promise<{
  pendingMatches: { matchId: string; pendingCount: number; sport: string }[];
  error: string | null;
}> {
  try {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return { pendingMatches: [], error: "Not authenticated" };

    // Get all completed matches the user participated in
    const { data: myParticipations } = await supabase
      .from("match_participants")
      .select("match_id, matches!inner(id, status, sport)")
      .eq("user_id", user.id)
      .eq("status", "accepted")
      .eq("matches.status", "completed");

    if (!myParticipations?.length) return { pendingMatches: [], error: null };

    const matchIds = myParticipations.map((p) => p.match_id);

    // Get all participants in those matches (excluding current user)
    const { data: allParticipants } = await supabase
      .from("match_participants")
      .select("match_id, user_id")
      .in("match_id", matchIds)
      .eq("status", "accepted")
      .neq("user_id", user.id);

    if (!allParticipants?.length) return { pendingMatches: [], error: null };

    // Get ratings already submitted by current user
    const { data: myRatings } = await supabase
      .from("player_ratings")
      .select("match_id, rated_user_id")
      .eq("rater_id", user.id)
      .in("match_id", matchIds);

    const ratedSet = new Set(
      (myRatings ?? []).map((r) => `${r.match_id}:${r.rated_user_id}`)
    );

    // Calculate pending per match
    const pendingMap = new Map<string, { count: number; sport: string }>();
    for (const p of allParticipants) {
      const key = `${p.match_id}:${p.user_id}`;
      if (!ratedSet.has(key)) {
        const existing = pendingMap.get(p.match_id);
        if (existing) {
          existing.count++;
        } else {
          const matchData = myParticipations.find((m) => m.match_id === p.match_id);
          const match = Array.isArray(matchData?.matches)
            ? matchData.matches[0]
            : matchData?.matches;
          pendingMap.set(p.match_id, {
            count: 1,
            sport: (match as any)?.sport ?? "Match",
          });
        }
      }
    }

    const pendingMatches = Array.from(pendingMap.entries()).map(
      ([matchId, { count, sport }]) => ({
        matchId,
        pendingCount: count,
        sport,
      })
    );

    return { pendingMatches, error: null };
  } catch (err: any) {
    return { pendingMatches: [], error: err?.message || "Failed to check pending" };
  }
}
