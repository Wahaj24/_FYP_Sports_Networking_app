/**
 * types/matchmaking.ts — Shared TypeScript interfaces for AI Matchmaking
 *
 * All types used across services/matchmaking.ts, services/invites.ts,
 * and the Find Players / Player Profile screens.
 */

// ─── User Profile ────────────────────────────────────────────────────────────
// Maps to the Supabase `profiles` table columns used for matchmaking.

export interface UserProfile {
  id: string;
  full_name: string | null;
  username?: string | null;
  email?: string | null;
  phone?: string | null;
  city: string | null;
  favorite_sport: string | null;
  skill_level: string | null;
  bio?: string | null;
  avatar_url: string | null;
  cover_image_url?: string | null;
  rating: number | null;
  total_matches: number | null;
  wins?: number | null;
  role?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  availability?: AvailabilitySlot[] | string | null;
  allow_invites?: boolean;
  allow_matchmaking?: boolean;
  allow_messages?: boolean;
  profile_visibility?: boolean;
  show_location?: boolean;
  show_ratings?: boolean;
  gender?: string | null;

  // TODO: Add `is_online` and `last_active` fields when presence tracking is added
  // is_online?: boolean | null;
  // last_active?: string | null;
}

export interface MatchmakingUserSettings {
  allow_matchmaking?: boolean | null;
  allow_invites?: boolean | null;
  allow_messages?: boolean | null;
  profile_visibility?: boolean | null;
  show_location?: boolean | null;
  show_ratings?: boolean | null;
}

// ─── Compatibility Scoring ───────────────────────────────────────────────────

export interface ScoreBreakdown {
  /** 0–40 points: sport overlap */
  sportScore: number;
  /** 0–25 points: skill level similarity */
  skillScore: number;
  /** 0–15 points: geographic distance */
  distanceScore: number;
  /** 0–10 points: schedule availability overlap */
  availabilityScore: number;
  /** 0–5 points: player rating */
  ratingScore: number;
  /** 0–5 points: online / recent activity */
  activityScore: number;
}

export interface RecommendedPlayer {
  player: UserProfile;
  /** Total compatibility score (0–100) */
  compatibilityScore: number;
  /** Per-category score breakdown */
  scoreBreakdown: ScoreBreakdown;
  /** Human-readable reasons, e.g. ["Same sport", "Nearby player"] */
  reasons: string[];
  /** Warnings, e.g. ["Location unavailable"] */
  warnings: string[];
  /** Distance in km, null if coordinates missing */
  distanceKm: number | null;
}

// ─── Filters ─────────────────────────────────────────────────────────────────

export interface MatchmakingFilters {
  sport?: string;
  skillLevel?: string;
  /** Max radius in km (used for distance filtering) */
  radius?: number;
  /** Minimum player rating (e.g. 3.5) */
  minRating?: number;
  /** Text search on name / city */
  searchQuery?: string;
  /** If provided, matchmaking is scoped to this match */
  matchId?: string;
}

// ─── Invites ─────────────────────────────────────────────────────────────────
// Maps to Supabase `match_invites` table

export interface Invite {
  id: string;
  match_id: string | null;
  invited_by: string;
  invited_user_id: string;
  status: "pending" | "accepted" | "rejected" | "declined";
  created_at: string;
  attempt_count?: number;
}

// ─── Availability (Future) ───────────────────────────────────────────────────
export interface AvailabilitySlot {
  /** Day of week: 'Monday' | ... | 'Sunday' */
  day: string;
  /** Start time in HH:mm format */
  start: string;
  /** End time in HH:mm format */
  end: string;
}

// ─── Warnings ────────────────────────────────────────────────────────────────

export interface MatchmakingWarning {
  field: string;
  message: string;
}

// ─── Match Context (when inviting to a specific match) ───────────────────────

export interface MatchContext {
  id: string;
  sport: string;
  level: string | null;
  location: string;
  scheduled_at: string;
  max_players: number;
  current_players: number;
  status: string;
  host_user_id: string;
}
