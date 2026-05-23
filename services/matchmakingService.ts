/**
 * matchmakingService.ts
 *
 * Compatibility wrapper for older screens that still expect the legacy
 * recommendation shapes. The real data fetching now lives in:
 * - services/matchmaking.ts for player recommendations
 * - services/matches.ts for discoverable matches
 */

import {
  getCurrentUserProfile,
  getRecommendedPlayers as getRuleBasedPlayers,
} from "@/services/matchmaking";
import {
  getDiscoverableMatches,
  type DiscoverMatchesFilters,
  type MatchRow,
} from "@/services/matches";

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

export type MatchmakingResponse<T> = {
  recommendations: T[];
  ai_enhanced: boolean;
  provider?: string;
  used_broad_fallback?: boolean;
  exact_recommendations_count?: number;
};

function normalizeText(value: string | null | undefined): string {
  return value?.trim().toLowerCase() ?? "";
}

function buildPlayerExplanation(
  reasons: string[],
  warnings: string[]
): string {
  if (reasons.length > 0) {
    return reasons.join(", ");
  }

  if (warnings.length > 0) {
    return warnings.join(", ");
  }

  return "Recommended based on overall compatibility.";
}

function calculateLegacyMatchScore(
  match: MatchRow,
  currentUserCity?: string | null,
  currentUserSport?: string | null,
  currentUserSkill?: string | null
): { score: number; explanation: string } {
  let score = 10;
  const reasons: string[] = [];

  if (
    currentUserSport &&
    normalizeText(currentUserSport) === normalizeText(match.sport)
  ) {
    score += 40;
    reasons.push(`Same sport (${match.sport})`);
  }

  if (
    currentUserSkill &&
    match.level &&
    normalizeText(currentUserSkill) === normalizeText(match.level)
  ) {
    score += 20;
    reasons.push(`${match.level} level`);
  }

  if (
    currentUserCity &&
    normalizeText(match.location).includes(normalizeText(currentUserCity))
  ) {
    score += 20;
    reasons.push("Nearby location");
  }

  if (
    typeof match.current_players === "number" &&
    typeof match.max_players === "number" &&
    match.max_players > match.current_players
  ) {
    score += 10;
    reasons.push("Open player slots");
  }

  if (normalizeText(match.status) === "live") {
    score += 5;
    reasons.push("Live now");
  }

  return {
    score: Math.min(score, 100),
    explanation:
      reasons.length > 0
        ? reasons.join(", ")
        : "Available match based on your preferences.",
  };
}

export async function getRecommendedPlayers(
  filters: PlayerFilters = {}
): Promise<MatchmakingResponse<RecommendedPlayer>> {
  const result = await getRuleBasedPlayers({
    sport: filters.sport,
    skillLevel: filters.skillLevel,
    searchQuery: filters.city?.trim() || undefined,
  });

  return {
    recommendations: result.players.map((recommendation) => ({
      id: recommendation.player.id,
      full_name: recommendation.player.full_name,
      city: recommendation.player.city,
      favorite_sport: recommendation.player.favorite_sport,
      skill_level: recommendation.player.skill_level,
      rating: recommendation.player.rating,
      total_matches: recommendation.player.total_matches,
      avatar_url: recommendation.player.avatar_url,
      match_score: recommendation.compatibilityScore,
      explanation: buildPlayerExplanation(
        recommendation.reasons,
        recommendation.warnings
      ),
    })),
    ai_enhanced: false,
    provider: "Rule-based",
    used_broad_fallback: result.usedBroadFallback,
    exact_recommendations_count: result.exactMatchesCount,
  };
}

export async function getRecommendedMatches(
  filters: MatchFilters = {}
): Promise<MatchmakingResponse<RecommendedMatch>> {
  const currentUser = await getCurrentUserProfile();
  const discoverFilters: DiscoverMatchesFilters = {
    sport: filters.sport,
    city: filters.city,
    skillLevel: filters.skillLevel,
    date: filters.date,
    includeOwnMatches: true,
    limit: 30,
  };

  const result = await getDiscoverableMatches(discoverFilters);

  const recommendations = result.matches
    .map((match) => {
      const { score, explanation } = calculateLegacyMatchScore(
        match,
        currentUser?.city,
        currentUser?.favorite_sport,
        currentUser?.skill_level
      );

      return {
        id: match.id,
        host_user_id: match.host_user_id,
        sport: match.sport,
        level: match.level ?? null,
        location: match.location,
        scheduled_at: match.scheduled_at,
        max_players: match.max_players,
        current_players: match.current_players,
        status: match.status ?? "upcoming",
        venue_id: match.venue_id ?? null,
        match_score: score,
        explanation,
      };
    })
    .sort((a, b) => b.match_score - a.match_score);

  return {
    recommendations,
    ai_enhanced: false,
    provider: "Rule-based",
    used_broad_fallback: result.usedBroadFallback,
    exact_recommendations_count: result.exactMatchesCount,
  };
}
