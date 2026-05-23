import { supabase } from "@/utils/supabase";
import { ensureCurrentProfileRecord, isProfileSchemaMismatchError } from "@/services/profiles";
import { calculateDistanceResult } from "@/utils/distance";
import {
  resolveAvailabilitySlots,
  calculateAvailabilityOverlap,
  getAvailabilityScore,
  isAvailabilityColumnMissingError,
} from "@/utils/availability";
import type {
  MatchContext,
  MatchmakingFilters,
  MatchmakingUserSettings,
  RecommendedPlayer,
  ScoreBreakdown,
  UserProfile,
} from "@/types/matchmaking";

const MAX_CANDIDATES = 50;

const SKILL_MAP: Record<string, number> = {
  beginner: 1,
  intermediate: 2,
  advanced: 3,
  professional: 4,
  pro: 4,
};

const RELATED_SPORTS: Record<string, string[]> = {
  football: ["futsal", "soccer"],
  futsal: ["football", "soccer"],
  soccer: ["football", "futsal"],
  cricket: ["baseball"],
  baseball: ["cricket"],
  tennis: ["badminton", "table tennis", "squash"],
  badminton: ["tennis", "table tennis", "squash"],
  "table tennis": ["tennis", "badminton"],
  squash: ["tennis", "badminton"],
  basketball: ["volleyball", "handball"],
  volleyball: ["basketball", "handball"],
  handball: ["basketball", "volleyball"],
  running: ["gym/fitness", "athletics"],
  "gym/fitness": ["running", "athletics"],
  athletics: ["running", "gym/fitness"],
};

type ProfileRow = {
  id: string;
  full_name: string | null;
  username?: string | null;
  email?: string | null;
  phone?: string | null;
  city: string | null;
  favorite_sport: string | string[] | null;
  skill_level: string | null;
  bio?: string | null;
  avatar_url: string | null;
  rating: number | null;
  total_matches: number | null;
  wins?: number | null;
  role?: string | null;
  latitude?: number | string | null;
  longitude?: number | string | null;
  availability?: string | null | Array<{ day: string; start: string; end: string }>;
  preferred_times?: string[] | null;
  user_settings?: MatchmakingUserSettings | MatchmakingUserSettings[] | null;
};

type BlockRow = {
  blocker_id: string;
  blocked_id: string;
};

type InviteRow = {
  invited_user_id: string;
};

type ParticipantRow = {
  user_id: string;
};

type CandidateExclusions = {
  blockedIds: Set<string>;
  pendingInviteIds: Set<string>;
  joinedIds: Set<string>;
};

type MatchmakingDebugCounts = {
  rawCandidates: number;
  eligibleCandidates: number;
  afterBlockedExclusions: number;
  afterInviteExclusions: number;
  afterJoinedExclusions: number;
  scoredCandidates: number;
  afterRadiusFilter: number;
  exactFiltered: number;
  finalRecommendations: number;
};

function buildMatchmakingProfileSelect(options?: {
  includeAvailability?: boolean;
  includeCoordinates?: boolean;
  includeSettings?: boolean;
  includeLegacyPreferredTimes?: boolean;
}): string {
  const parts = [
    "id",
    "full_name",
    "username",
    "email",
    "phone",
    "city",
    "favorite_sport",
    "skill_level",
    "bio",
    "avatar_url",
    "rating",
    "total_matches",
    "wins",
    "role",
  ];

  if (options?.includeCoordinates !== false) {
    parts.push("latitude", "longitude");
  }

  if (options?.includeAvailability !== false) {
    parts.push("availability");
  }

  if (options?.includeLegacyPreferredTimes !== false) {
    parts.push("preferred_times");
  }

  if (options?.includeSettings !== false) {
    parts.push(
      "user_settings(allow_matchmaking, allow_invites, allow_messages, profile_visibility, show_location, show_ratings)"
    );
  }

  return parts.join(", ");
}

function normalizeText(value: string | null | undefined): string {
  return value?.trim().toLowerCase() ?? "";
}

function logMatchmakingDebug(
  label: string,
  payload: Record<string, unknown>
): void {
  if (__DEV__) {
    console.info(`[matchmaking] ${label}`, payload);
  }
}

function normalizeNumber(value: number | string | null | undefined): number | null {
  if (value == null) return null;
  const parsed = typeof value === "number" ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function normalizeSettings(
  settings: MatchmakingUserSettings | MatchmakingUserSettings[] | null | undefined
): MatchmakingUserSettings {
  if (Array.isArray(settings)) {
    return settings[0] ?? {};
  }
  return settings ?? {};
}

function normalizeProfile(row: ProfileRow): UserProfile {
  const settings = normalizeSettings(row.user_settings);
  const sports = normalizeSports(row.favorite_sport);

  return {
    id: row.id,
    full_name: row.full_name ?? null,
    username: row.username ?? null,
    email: row.email ?? null,
    phone: row.phone ?? null,
    city: row.city ?? null,
    favorite_sport: sports[0] ?? null,
    skill_level: row.skill_level ?? null,
    bio: row.bio ?? null,
    avatar_url: row.avatar_url ?? null,
    rating: normalizeNumber(row.rating),
    total_matches: normalizeNumber(row.total_matches),
    wins: normalizeNumber(row.wins),
    role: row.role ?? null,
    latitude: normalizeNumber(row.latitude),
    longitude: normalizeNumber(row.longitude),
    availability: resolveAvailabilitySlots(row),
    allow_matchmaking: settings.allow_matchmaking ?? true,
    allow_invites: settings.allow_invites ?? true,
    allow_messages: settings.allow_messages ?? true,
    profile_visibility: settings.profile_visibility ?? true,
    show_location: settings.show_location ?? true,
    show_ratings: settings.show_ratings ?? true,
  };
}

function isProfileEligibleForMatchmaking(profile: UserProfile): boolean {
  if (profile.role && profile.role !== "user" && profile.role !== "player") return false;
  if (profile.allow_matchmaking === false) return false;
  if (profile.profile_visibility === false) return false;
  return isCandidateUsableForMatchmaking(profile);
}

export async function getCurrentUserProfile(): Promise<UserProfile | null> {
  try {
    const { data, error } = await ensureCurrentProfileRecord<ProfileRow>({
      includeSettings: true,
    });
    if (error || !data) return null;
    return normalizeProfile(data);
  } catch {
    return null;
  }
}

export function validateProfileForMatchmaking(
  profile: UserProfile | null
): string[] {
  if (!profile) return ["profile"];

  const missing: string[] = [];
  if (normalizeSports(profile.favorite_sport).length === 0) {
    missing.push("favorite_sport");
  }
  if (!normalizeText(profile.skill_level)) {
    missing.push("skill_level");
  }
  if (!profile.city && (profile.latitude == null || profile.longitude == null)) {
    missing.push("location");
  }

  return missing;
}

function getCandidateProfileSignals(profile: UserProfile): {
  hasSport: boolean;
  hasSkill: boolean;
  hasLocation: boolean;
  hasAvailability: boolean;
} {
  const availabilitySlots = resolveAvailabilitySlots({
    availability: profile.availability,
  });

  return {
    hasSport: normalizeSports(profile.favorite_sport).length > 0,
    hasSkill: normalizeSkillLevel(profile.skill_level) != null,
    hasLocation: Boolean(
      profile.city || (profile.latitude != null && profile.longitude != null)
    ),
    hasAvailability: availabilitySlots.length > 0,
  };
}

function isCandidateUsableForMatchmaking(profile: UserProfile): boolean {
  const signals = getCandidateProfileSignals(profile);
  return signals.hasSport || signals.hasSkill || signals.hasLocation;
}

function calculateCandidateCompletenessBonus(profile: UserProfile): number {
  const signals = getCandidateProfileSignals(profile);
  const filledCount = [
    signals.hasSport,
    signals.hasSkill,
    signals.hasLocation,
    signals.hasAvailability,
  ].filter(Boolean).length;

  if (filledCount >= 4) return 4;
  if (filledCount === 3) return 2;
  if (filledCount === 2) return 1;
  return 0;
}

function appendCandidateProfileWarnings(
  profile: UserProfile,
  warnings: string[]
): void {
  const signals = getCandidateProfileSignals(profile);

  if (!signals.hasSport) {
    warnings.push("Sport preference missing");
  }
  if (!signals.hasSkill) {
    warnings.push("Skill level missing");
  }
  if (!signals.hasLocation) {
    warnings.push("Location unavailable");
  }
}

export async function getCandidatePlayers(
  currentUserId: string,
  filters?: MatchmakingFilters
): Promise<UserProfile[]> {
  try {
    const buildQuery = (selectClause: string) =>
      supabase
        .from("profiles")
        .select(selectClause)
        .neq("id", currentUserId)
        .limit(MAX_CANDIDATES);

    const attempts = Array.from(
      new Set([
        buildMatchmakingProfileSelect({
          includeAvailability: true,
          includeCoordinates: true,
          includeSettings: true,
          includeLegacyPreferredTimes: true,
        }),
        buildMatchmakingProfileSelect({
          includeAvailability: false,
          includeCoordinates: true,
          includeSettings: true,
          includeLegacyPreferredTimes: true,
        }),
        buildMatchmakingProfileSelect({
          includeAvailability: false,
          includeCoordinates: false,
          includeSettings: true,
          includeLegacyPreferredTimes: true,
        }),
        buildMatchmakingProfileSelect({
          includeAvailability: false,
          includeCoordinates: false,
          includeSettings: false,
          includeLegacyPreferredTimes: true,
        }),
        buildMatchmakingProfileSelect({
          includeAvailability: true,
          includeCoordinates: true,
          includeSettings: true,
          includeLegacyPreferredTimes: false,
        }),
        buildMatchmakingProfileSelect({
          includeAvailability: false,
          includeCoordinates: true,
          includeSettings: true,
          includeLegacyPreferredTimes: false,
        }),
        buildMatchmakingProfileSelect({
          includeAvailability: false,
          includeCoordinates: false,
          includeSettings: true,
          includeLegacyPreferredTimes: false,
        }),
        buildMatchmakingProfileSelect({
          includeAvailability: false,
          includeCoordinates: false,
          includeSettings: false,
          includeLegacyPreferredTimes: false,
        }),
      ])
    );

    let data: ProfileRow[] | null = null;
    let lastError: { message?: string } | null = null;

    for (const selectClause of attempts) {
      let query = buildQuery(selectClause);
      if (filters?.minRating != null) {
        query = query.gte("rating", filters.minRating);
      }
      if (filters?.searchQuery) {
        const escaped = filters.searchQuery.replace(/,/g, " ");
        query = query.or(
          `full_name.ilike.%${escaped}%,username.ilike.%${escaped}%,city.ilike.%${escaped}%`
        );
      }

      const result = await query;
      if (!result.error) {
        data = result.data as unknown as ProfileRow[] | null;
        lastError = null;
        break;
      }

      lastError = result.error;
      if (
        !isAvailabilityColumnMissingError(result.error) &&
        !isProfileSchemaMismatchError(result.error)
      ) {
        break;
      }
    }

    if (lastError) {
      throw new Error(lastError.message || "Failed to fetch player candidates");
    }

    if (!data) {
      return [];
    }

    return data
      .map(normalizeProfile)
      .filter(isProfileEligibleForMatchmaking);
  } catch (error) {
    if (error instanceof Error) {
      throw error;
    }
    throw new Error("Failed to fetch player candidates");
  }
}

function matchesExactSportFilter(
  player: RecommendedPlayer,
  sport?: string
): boolean {
  if (!sport || sport === "All") return true;
  return normalizeSports(player.player.favorite_sport).includes(normalizeText(sport));
}

function matchesExactSkillFilter(
  player: RecommendedPlayer,
  skillLevel?: string
): boolean {
  if (!skillLevel || skillLevel === "All") return true;
  return normalizeText(player.player.skill_level) === normalizeText(skillLevel);
}

export function calculateCompatibility(
  currentUser: UserProfile,
  candidate: UserProfile,
  filters?: MatchmakingFilters
): RecommendedPlayer {
  const reasons: string[] = [];
  const warnings: string[] = [];

  const sportScore = calculateSportScore(
    currentUser.favorite_sport,
    candidate.favorite_sport,
    filters?.sport
  );
  if (sportScore === 40) reasons.push("Same sport");
  else if (sportScore === 10) reasons.push("Related sport");

  const skillScore = calculateSkillScore(
    currentUser.skill_level,
    candidate.skill_level
  );
  if (skillScore === 25) reasons.push("Same skill level");
  else if (skillScore > 0) reasons.push("Similar skill level");

  const { distanceKm, distanceScore } = calculateDistanceResult(
    currentUser.latitude,
    currentUser.longitude,
    candidate.latitude,
    candidate.longitude
  );
  if (distanceKm != null) {
    if (distanceScore >= 10) reasons.push("Nearby player");
    else if (distanceScore > 0) reasons.push("Within range");
  }

  const availabilityOverlap = calculateAvailabilityOverlap(
    currentUser.availability,
    candidate.availability
  );
  const availabilityScore = getAvailabilityScore(availabilityOverlap);
  if (availabilityScore >= 5) reasons.push("Available at same time");

  const ratingScore = calculateRatingScore(candidate.rating);
  if (ratingScore >= 3) reasons.push("Highly rated");

  const activityScore = 0;
  const completenessBonus = calculateCandidateCompletenessBonus(candidate);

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
    sportScore +
      skillScore +
      distanceScore +
      availabilityScore +
      ratingScore +
      activityScore +
      completenessBonus
  );

  appendCandidateProfileWarnings(candidate, warnings);

  return {
    player: candidate,
    compatibilityScore,
    scoreBreakdown,
    reasons,
    warnings,
    distanceKm,
  };
}

export async function getRecommendedPlayers(
  filters?: MatchmakingFilters
): Promise<{
  players: RecommendedPlayer[];
  profileComplete: boolean;
  missingFields: string[];
  matchContext: MatchContext | null;
  usedBroadFallback: boolean;
  exactMatchesCount: number;
  debugCounts: MatchmakingDebugCounts;
}> {
  const safeFilters = { ...(filters ?? {}) };
  const debugCounts: MatchmakingDebugCounts = {
    rawCandidates: 0,
    eligibleCandidates: 0,
    afterBlockedExclusions: 0,
    afterInviteExclusions: 0,
    afterJoinedExclusions: 0,
    scoredCandidates: 0,
    afterRadiusFilter: 0,
    exactFiltered: 0,
    finalRecommendations: 0,
  };

  const currentUser = await getCurrentUserProfile();
  if (!currentUser) {
    return {
      players: [],
      profileComplete: false,
      missingFields: ["profile"],
      matchContext: null,
      usedBroadFallback: false,
      exactMatchesCount: 0,
      debugCounts,
    };
  }

  const missingFields = validateProfileForMatchmaking(currentUser);
  if (missingFields.length > 0) {
    return {
      players: [],
      profileComplete: false,
      missingFields,
      matchContext: null,
      usedBroadFallback: false,
      exactMatchesCount: 0,
      debugCounts,
    };
  }

  let matchContext: MatchContext | null = null;
  if (safeFilters.matchId) {
    matchContext = await getMatchContext(safeFilters.matchId);
    if (matchContext) {
      safeFilters.sport ??= matchContext.sport;
      safeFilters.skillLevel ??= matchContext.level ?? undefined;
    }
  }

  const [candidates, exclusions] = await Promise.all([
    getCandidatePlayers(currentUser.id, safeFilters),
    loadCandidateExclusions(currentUser.id, safeFilters.matchId),
  ]);

  debugCounts.rawCandidates = candidates.length;
  debugCounts.eligibleCandidates = candidates.length;

  const unblockedCandidates = candidates.filter(
    (candidate) => !exclusions.blockedIds.has(candidate.id)
  );
  debugCounts.afterBlockedExclusions = unblockedCandidates.length;

  const withoutPendingInvites = unblockedCandidates.filter(
    (candidate) => !exclusions.pendingInviteIds.has(candidate.id)
  );
  debugCounts.afterInviteExclusions = withoutPendingInvites.length;

  const availableCandidates = withoutPendingInvites.filter(
    (candidate) => !exclusions.joinedIds.has(candidate.id)
  );
  debugCounts.afterJoinedExclusions = availableCandidates.length;

  let players = availableCandidates.map((candidate) =>
    calculateCompatibility(currentUser, candidate, safeFilters)
  );
  debugCounts.scoredCandidates = players.length;

  if (safeFilters.radius) {
    players = players.filter(
      (player) => player.distanceKm == null || player.distanceKm <= safeFilters.radius!
    );
  }
  debugCounts.afterRadiusFilter = players.length;

  const exactFilteredPlayers = players.filter(
    (player) =>
      matchesExactSportFilter(player, safeFilters.sport) &&
      matchesExactSkillFilter(player, safeFilters.skillLevel)
  );
  debugCounts.exactFiltered = exactFilteredPlayers.length;

  const hasStrictPreferenceFilters = Boolean(
    (safeFilters.sport && safeFilters.sport !== "All") ||
      (safeFilters.skillLevel && safeFilters.skillLevel !== "All")
  );
  const usedBroadFallback =
    hasStrictPreferenceFilters &&
    exactFilteredPlayers.length === 0 &&
    players.length > 0;
  const finalPlayers = usedBroadFallback ? players : exactFilteredPlayers;
  debugCounts.finalRecommendations = finalPlayers.length;

  logMatchmakingDebug("recommendation-counts", {
    filters: safeFilters,
    usedBroadFallback,
    debugCounts,
  });

  return {
    players: sortPlayersByCompatibility(finalPlayers),
    profileComplete: true,
    missingFields: [],
    matchContext,
    usedBroadFallback,
    exactMatchesCount: exactFilteredPlayers.length,
    debugCounts,
  };
}

export function sortPlayersByCompatibility(
  players: RecommendedPlayer[]
): RecommendedPlayer[] {
  return [...players].sort((a, b) => {
    if (b.compatibilityScore !== a.compatibilityScore) {
      return b.compatibilityScore - a.compatibilityScore;
    }

    const aCompleteness = calculateCandidateCompletenessBonus(a.player);
    const bCompleteness = calculateCandidateCompletenessBonus(b.player);
    if (bCompleteness !== aCompleteness) {
      return bCompleteness - aCompleteness;
    }

    const aRating = a.player.rating ?? 0;
    const bRating = b.player.rating ?? 0;
    if (bRating !== aRating) {
      return bRating - aRating;
    }

    return (a.distanceKm ?? Number.POSITIVE_INFINITY) -
      (b.distanceKm ?? Number.POSITIVE_INFINITY);
  });
}

export function createMatchReasons(breakdown: ScoreBreakdown): string[] {
  const reasons: string[] = [];
  if (breakdown.sportScore >= 40) reasons.push("Same sport");
  else if (breakdown.sportScore > 0) reasons.push("Related sport");
  if (breakdown.skillScore >= 25) reasons.push("Same skill level");
  else if (breakdown.skillScore > 0) reasons.push("Similar skill level");
  if (breakdown.distanceScore >= 10) reasons.push("Nearby player");
  else if (breakdown.distanceScore > 0) reasons.push("Within range");
  if (breakdown.availabilityScore >= 5) reasons.push("Available at same time");
  if (breakdown.ratingScore >= 3) reasons.push("Highly rated");
  return reasons;
}

export function normalizeSkillLevel(skill: string | null | undefined): number | null {
  const normalized = normalizeText(skill);
  return normalized ? (SKILL_MAP[normalized] ?? null) : null;
}

export function normalizeSports(
  sports: string | string[] | null | undefined
): string[] {
  if (!sports) return [];

  const values = Array.isArray(sports)
    ? sports
    : sports
        .split(",")
        .map((value) => value.trim())
        .filter(Boolean);

  return Array.from(
    new Set(values.map((sport) => normalizeText(sport)).filter(Boolean))
  );
}

function calculateSportScore(
  userSport: string | null,
  candidateSport: string | null,
  filterSport?: string
): number {
  const userSports = normalizeSports(userSport);
  const candidateSports = normalizeSports(candidateSport);

  if (candidateSports.length === 0) return 0;

  if (filterSport && filterSport !== "All") {
    const filterValue = normalizeText(filterSport);
    if (candidateSports.includes(filterValue)) return 40;
  }

  if (userSports.length === 0) return 0;

  const exactMatch = userSports.some((sport) => candidateSports.includes(sport));
  if (exactMatch) return 40;

  const relatedMatch = userSports.some((sport) => {
    const relatedSports = RELATED_SPORTS[sport] ?? [];
    return candidateSports.some((candidateValue) =>
      relatedSports.includes(candidateValue)
    );
  });

  return relatedMatch ? 10 : 0;
}

function calculateSkillScore(
  userSkill: string | null,
  candidateSkill: string | null
): number {
  const userLevel = normalizeSkillLevel(userSkill);
  const candidateLevel = normalizeSkillLevel(candidateSkill);
  if (userLevel == null || candidateLevel == null) return 0;

  const difference = Math.abs(userLevel - candidateLevel);
  if (difference === 0) return 25;
  if (difference === 1) return 15;
  if (difference === 2) return 5;
  return 0;
}

function calculateRatingScore(rating: number | null | undefined): number {
  if (rating == null) return 0;
  if (rating >= 4.5) return 5;
  if (rating >= 4.0) return 3;
  if (rating >= 3.5) return 1;
  return 0;
}

async function loadCandidateExclusions(
  currentUserId: string,
  matchId?: string
): Promise<CandidateExclusions> {
  try {
    const blockedQuery = supabase
      .from("blocked_users")
      .select("blocker_id, blocked_id")
      .or(`blocker_id.eq.${currentUserId},blocked_id.eq.${currentUserId}`);

    const inviteQuery = matchId
      ? supabase
          .from("match_invites")
          .select("invited_user_id")
          .eq("match_id", matchId)
          .eq("status", "pending")
      : Promise.resolve({ data: null, error: null });

    const participantQuery = matchId
      ? supabase
          .from("match_participants")
          .select("user_id")
          .eq("match_id", matchId)
          .in("status", ["accepted", "left"])
      : Promise.resolve({ data: null, error: null });

    const [blockedResult, inviteResult, participantResult] = await Promise.all([
      blockedQuery,
      inviteQuery,
      participantQuery,
    ]);

    const blockedIds = new Set<string>();
    (blockedResult.data as BlockRow[] | null)?.forEach((row) => {
      blockedIds.add(
        row.blocker_id === currentUserId ? row.blocked_id : row.blocker_id
      );
    });

    const pendingInviteIds = new Set(
      ((inviteResult.data as InviteRow[] | null) ?? []).map(
        (invite) => invite.invited_user_id
      )
    );

    const joinedIds = new Set(
      ((participantResult.data as ParticipantRow[] | null) ?? []).map(
        (participant) => participant.user_id
      )
    );

    return { blockedIds, pendingInviteIds, joinedIds };
  } catch {
    return {
      blockedIds: new Set<string>(),
      pendingInviteIds: new Set<string>(),
      joinedIds: new Set<string>(),
    };
  }
}

async function getMatchContext(matchId: string): Promise<MatchContext | null> {
  try {
    const { data, error } = await supabase
      .from("matches")
      .select(
        "id, sport, level, location, scheduled_at, max_players, current_players, status, host_user_id"
      )
      .eq("id", matchId)
      .single();

    if (error || !data) return null;
    return data as MatchContext;
  } catch {
    return null;
  }
}
