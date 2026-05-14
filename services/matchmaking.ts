import { supabase } from "@/utils/supabase";
import { getDistanceKm } from "@/utils/distance";

export type UserProfile = {
  id: string;
  full_name: string | null;
  avatar_url: string | null;
  city: string | null;
  location: string | null;
  latitude: number | null;
  longitude: number | null;
  skill_level: string | null;
  favorite_sport: string | null;
  preferred_sports: string[] | null;
  availability: string[] | string | null;
  rating: number | null;
  matches_played: number | null;
  total_matches: number | null;
  is_online: boolean | null;
  last_active: string | null;
};

export type ScoreBreakdown = {
  sportScore: number;
  skillScore: number;
  distanceScore: number;
  availabilityScore: number;
  ratingScore: number;
  activityScore: number;
};

export type RecommendedPlayer = {
  player: UserProfile;
  compatibilityScore: number;
  scoreBreakdown: ScoreBreakdown;
  reasons: string[];
  distanceKm: number;
};

export type MatchmakingFilters = {
  sport?: string;
  city?: string;
  skillLevel?: string;
  radiusKm?: number;
  availability?: string;
};

function normalizeSkillLevel(value: string | null | undefined): number {
  if (!value) return 0;
  const normalized = value.trim().toLowerCase();
  if (normalized === "beginner") return 1;
  if (normalized === "intermediate") return 2;
  if (normalized === "advanced") return 3;
  if (normalized === "professional" || normalized === "pro") return 4;
  return 0;
}

function normalizeSportValues(value: unknown): string[] {
  if (!value) return [];
  if (Array.isArray(value)) {
    return value
      .flatMap((item) => String(item).split(/[,;/]/))
      .map((item) => item.trim().toLowerCase())
      .filter(Boolean);
  }
  if (typeof value === "string") {
    return value
      .split(/[,;/]/)
      .map((item) => item.trim().toLowerCase())
      .filter(Boolean);
  }
  return [];
}

function normalizeAvailability(value: unknown): string[] {
  if (!value) return [];
  if (Array.isArray(value)) {
    return value
      .flatMap((item) => String(item).split(/[,;/]/))
      .map((item) => item.trim().toLowerCase())
      .filter(Boolean);
  }
  if (typeof value === "string") {
    return value
      .split(/[,;/]/)
      .map((item) => item.trim().toLowerCase())
      .filter(Boolean);
  }
  return [];
}

function calculateAvailabilityOverlap(
  currentAvailability: unknown,
  candidateAvailability: unknown
): { score: number; overlapCount: number; matchedTokens: string[] } {
  const current = normalizeAvailability(currentAvailability);
  const candidate = normalizeAvailability(candidateAvailability);

  if (current.length === 0 || candidate.length === 0) {
    return { score: 0, overlapCount: 0, matchedTokens: [] };
  }

  const exactMatches = current.filter((token) => candidate.includes(token));
  if (exactMatches.length > 0) {
    return { score: 10, overlapCount: exactMatches.length, matchedTokens: exactMatches };
  }

  const partialMatches = current.filter((token) =>
    candidate.some((other) => other.includes(token) || token.includes(other))
  );

  if (partialMatches.length > 0) {
    return { score: 5, overlapCount: partialMatches.length, matchedTokens: partialMatches };
  }

  return { score: 0, overlapCount: 0, matchedTokens: [] };
}

function getActivityScore(lastActive: string | null | undefined, isOnline: boolean | null | undefined): number {
  if (isOnline) return 5;
  if (!lastActive) return 0;

  const timestamp = Date.parse(lastActive);
  if (Number.isNaN(timestamp)) return 0;

  const ageMs = Date.now() - timestamp;
  const hours = ageMs / (1000 * 60 * 60);

  if (hours <= 24) return 3;
  if (hours <= 24 * 7) return 1;
  return 0;
}

function getRatingScore(rating: number | null | undefined): number {
  if (rating === null || rating === undefined) return 0;
  if (rating >= 4.5) return 5;
  if (rating >= 4.0) return 3;
  if (rating >= 3.5) return 1;
  return 0;
}

function getDistanceScore(distanceKm: number): number {
  if (distanceKm <= 5 && distanceKm > 0) return 15;
  if (distanceKm <= 10) return 10;
  if (distanceKm <= 20) return 5;
  return 0;
}

function getSkillScore(currentSkill: string | null | undefined, candidateSkill: string | null | undefined): number {
  const diff = Math.abs(normalizeSkillLevel(currentSkill) - normalizeSkillLevel(candidateSkill));
  if (diff === 0) return 25;
  if (diff === 1) return 15;
  if (diff === 2) return 5;
  return 0;
}

function getSportScore(
  currentUser: UserProfile,
  candidate: UserProfile,
  selectedSport?: string
): number {
  const userSports = [
    ...normalizeSportValues(currentUser.favorite_sport),
    ...normalizeSportValues(currentUser.preferred_sports),
  ];
  const candidateSports = [
    ...normalizeSportValues(candidate.favorite_sport),
    ...normalizeSportValues(candidate.preferred_sports),
  ];
  const normalizedSelected = selectedSport?.trim().toLowerCase();

  const overlap = candidateSports.filter((sport) =>
    normalizedSelected ? sport === normalizedSelected : userSports.includes(sport)
  );

  if (overlap.length > 0) {
    return 40;
  }

  return 0;
}

export function createMatchReasons(scoreBreakdown: ScoreBreakdown): string[] {
  const reasons: string[] = [];
  if (scoreBreakdown.sportScore > 0) {
    reasons.push("Same sport");
  }
  if (scoreBreakdown.skillScore >= 25) {
    reasons.push("Similar skill level");
  } else if (scoreBreakdown.skillScore >= 15) {
    reasons.push("Compatible skill level");
  }
  if (scoreBreakdown.distanceScore >= 15) {
    reasons.push("Nearby player");
  } else if (scoreBreakdown.distanceScore >= 10) {
    reasons.push("Close by");
  }
  if (scoreBreakdown.availabilityScore >= 10) {
    reasons.push("Available at same time");
  } else if (scoreBreakdown.availabilityScore >= 5) {
    reasons.push("Partial availability");
  }
  if (scoreBreakdown.ratingScore >= 5) {
    reasons.push("Highly rated");
  }
  if (scoreBreakdown.activityScore >= 5) {
    reasons.push("Online now");
  } else if (scoreBreakdown.activityScore >= 3) {
    reasons.push("Recently active");
  }
  return reasons;
}

export function calculateCompatibility(
  currentUser: UserProfile,
  candidate: UserProfile,
  selectedSport?: string
): {
  compatibilityScore: number;
  scoreBreakdown: ScoreBreakdown;
  reasons: string[];
  distanceKm: number;
} {
  const distanceKm = getDistanceKm(
    currentUser.latitude ?? 0,
    currentUser.longitude ?? 0,
    candidate.latitude ?? 0,
    candidate.longitude ?? 0
  );

  const sportScore = getSportScore(currentUser, candidate, selectedSport);
  const skillScore = getSkillScore(currentUser.skill_level, candidate.skill_level);
  const distanceScore = getDistanceScore(distanceKm);
  const availability = calculateAvailabilityOverlap(currentUser.availability, candidate.availability);
  const availabilityScore = availability.score;
  const ratingScore = getRatingScore(candidate.rating);
  const activityScore = getActivityScore(candidate.last_active, candidate.is_online);

  const scoreBreakdown: ScoreBreakdown = {
    sportScore,
    skillScore,
    distanceScore,
    availabilityScore,
    ratingScore,
    activityScore,
  };

  const compatibilityScore = Math.min(
    100,
    sportScore + skillScore + distanceScore + availabilityScore + ratingScore + activityScore
  );

  const reasons = createMatchReasons(scoreBreakdown);

  return {
    compatibilityScore,
    scoreBreakdown,
    reasons,
    distanceKm,
  };
}

export function sortPlayersByCompatibility(players: RecommendedPlayer[]): RecommendedPlayer[] {
  return [...players].sort((a, b) => b.compatibilityScore - a.compatibilityScore);
}

export async function getCurrentUserProfile(): Promise<UserProfile> {
  const { data: authData, error: authError } = await supabase.auth.getUser();
  if (authError || !authData.user) {
    throw new Error("Authentication required");
  }

  const { data, error } = await supabase
    .from<UserProfile>("profiles")
    .select(
      "id, full_name, avatar_url, city, location, latitude, longitude, skill_level, favorite_sport, preferred_sports, availability, rating, matches_played, total_matches, is_online, last_active"
    )
    .eq("id", authData.user.id)
    .single();

  if (error || !data) {
    throw new Error("Failed to load current profile");
  }

  return data;
}

export async function getPlayerById(playerId: string): Promise<UserProfile | null> {
  const { data, error } = await supabase
    .from<UserProfile>("profiles")
    .select(
      "id, full_name, avatar_url, city, location, latitude, longitude, skill_level, favorite_sport, preferred_sports, availability, rating, matches_played, total_matches, is_online, last_active"
    )
    .eq("id", playerId)
    .single();

  if (error) {
    console.warn("Failed to fetch player", error);
    return null;
  }

  return data;
}

export async function getCandidatePlayers(filters: MatchmakingFilters = {}): Promise<UserProfile[]> {
  const { data: authData, error: authError } = await supabase.auth.getUser();
  if (authError || !authData.user) {
    throw new Error("Authentication required");
  }

  let query = supabase
    .from<UserProfile>("profiles")
    .select(
      "id, full_name, avatar_url, city, location, latitude, longitude, skill_level, favorite_sport, preferred_sports, availability, rating, matches_played, total_matches, is_online, last_active"
    )
    .neq("id", authData.user.id)
    .not("full_name", "is", null)
    .limit(80);

  if (filters.city) {
    query = query.ilike("city", '%' + filters.city.trim() + '%');
  }

  if (filters.skillLevel && filters.skillLevel.trim()) {
    query = query.eq("skill_level", filters.skillLevel.trim());
  }

  const { data, error } = await query;
  if (error || !data) {
    throw new Error("Failed to load candidate players");
  }

  const candidates = data.filter((candidate) => {
    if (!candidate.full_name) return false;
    if (filters.sport && filters.sport.trim()) {
      const candidateSports = normalizeSportValues(candidate.favorite_sport).concat(
        normalizeSportValues(candidate.preferred_sports)
      );
      const sport = filters.sport.trim().toLowerCase();
      if (!candidateSports.includes(sport)) {
        return false;
      }
    }

    if (filters.availability && filters.availability !== "Any") {
      const tokens = normalizeAvailability(candidate.availability);
      if (!tokens.some((token) => token.includes(filters.availability!.toLowerCase()))) {
        return false;
      }
    }

    return true;
  });

  return candidates;
}

export async function getRecommendedPlayers(
  filters: MatchmakingFilters = {}
): Promise<RecommendedPlayer[]> {
  const currentUser = await getCurrentUserProfile();
  const players = await getCandidatePlayers(filters);

  const recommendations = players
    .map((player) => {
      const result = calculateCompatibility(currentUser, player, filters.sport);
      return {
        player,
        compatibilityScore: result.compatibilityScore,
        scoreBreakdown: result.scoreBreakdown,
        reasons: result.reasons,
        distanceKm: result.distanceKm,
      };
    })
    .filter((item) => {
      if (filters.radiusKm && filters.radiusKm > 0) {
        return item.distanceKm > 0 && item.distanceKm <= filters.radiusKm;
      }
      return true;
    });

  return sortPlayersByCompatibility(recommendations);
}

// NOTE: RLS policies should allow authenticated users to read profiles safely.
// Profiles should expose only non-sensitive fields for matchmaking.
