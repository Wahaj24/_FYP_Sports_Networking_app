import { apiRequest } from "@/services/apiClient";
import type { User } from "@supabase/supabase-js";
import { supabase } from "@/utils/supabase";
import {
  buildAvailabilityPersistencePayload,
  isAvailabilityColumnMissingError,
} from "@/utils/availability";

export type ProfileUpdate = {
  full_name?: string;
  username?: string;
  phone?: string;
  city?: string;
  favorite_sport?: string;
  skill_level?: string;
  bio?: string;
  avatar_url?: string | null;
  cover_image_url?: string | null;
  gender?: string;
  availability?: { day: string; start: string; end: string }[];
};

const PROFILE_MINIMAL_SELECT =
  "id, full_name, username, phone, city, favorite_sport, skill_level, bio, avatar_url, role, gender";
const PROFILE_OPTIONAL_EXTENDED = ["email", "rating", "total_matches", "wins", "role"];
const PROFILE_OPTIONAL_COORDINATES = ["latitude", "longitude"];
const PROFILE_OPTIONAL_AVAILABILITY = ["availability", "preferred_times"];
const PROFILE_OPTIONAL_MEDIA = ["cover_image_url"];
const PROFILE_SETTINGS_SELECT =
  "user_settings(allow_matchmaking, allow_invites, allow_messages, profile_visibility, show_location, show_ratings)";

export function isProfileSchemaMismatchError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;

  const message =
    "message" in error && typeof error.message === "string"
      ? error.message.toLowerCase()
      : "";
  const details =
    "details" in error && typeof error.details === "string"
      ? error.details.toLowerCase()
      : "";

  return (
    message.includes("schema cache") ||
    message.includes("could not find the") ||
    message.includes("column") ||
    message.includes("relationship") ||
    details.includes("schema cache")
  );
}

async function getAuthenticatedUser(): Promise<User | null> {
  const {
    data: { session },
  } = await supabase.auth.getSession();

  if (session?.user) {
    return session.user;
  }

  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) {
    return null;
  }

  return user;
}

async function fetchProfileRow<T>(
  userId: string,
  options?: { includeSettings?: boolean }
): Promise<{ data: T | null; error: Error | null }> {
  const attempts = [
    [
      PROFILE_MINIMAL_SELECT,
      ...PROFILE_OPTIONAL_EXTENDED,
      ...PROFILE_OPTIONAL_MEDIA,
      ...PROFILE_OPTIONAL_COORDINATES,
      ...PROFILE_OPTIONAL_AVAILABILITY,
      ...(options?.includeSettings ? [PROFILE_SETTINGS_SELECT] : []),
    ].join(", "),
    [
      PROFILE_MINIMAL_SELECT,
      ...PROFILE_OPTIONAL_EXTENDED,
      ...PROFILE_OPTIONAL_MEDIA,
      ...PROFILE_OPTIONAL_COORDINATES,
      "preferred_times",
      ...(options?.includeSettings ? [PROFILE_SETTINGS_SELECT] : []),
    ].join(", "),
    [
      PROFILE_MINIMAL_SELECT,
      ...PROFILE_OPTIONAL_EXTENDED,
      ...PROFILE_OPTIONAL_MEDIA,
      "preferred_times",
      ...(options?.includeSettings ? [PROFILE_SETTINGS_SELECT] : []),
    ].join(", "),
    [
      PROFILE_MINIMAL_SELECT,
      ...PROFILE_OPTIONAL_EXTENDED,
      "preferred_times",
    ].join(", "),
    PROFILE_MINIMAL_SELECT,
  ];

  const uniqueAttempts = Array.from(new Set(attempts));

  for (const selectClause of uniqueAttempts) {
    const result = await supabase
      .from("profiles")
      .select(selectClause)
      .eq("id", userId)
      .maybeSingle();

    if (!result.error) {
      return {
        data: (result.data as T | null) ?? null,
        error: null,
      };
    }

    if (
      !isAvailabilityColumnMissingError(result.error) &&
      !isProfileSchemaMismatchError(result.error)
    ) {
      return {
        data: null,
        error: result.error,
      };
    }
  }

  return {
    data: null,
    error: new Error("Profile schema is missing required columns."),
  };
}

function buildProfileSeed(user: User) {
  const metadata = user.user_metadata ?? {};

  return {
    id: user.id,
    full_name:
      typeof metadata.full_name === "string" && metadata.full_name.trim().length > 0
        ? metadata.full_name.trim()
        : null,
    username:
      typeof metadata.username === "string" && metadata.username.trim().length > 0
        ? metadata.username.trim()
        : null,
    phone:
      typeof metadata.phone === "string" && metadata.phone.trim().length > 0
        ? metadata.phone.trim()
        : null,
    city:
      typeof metadata.city === "string" && metadata.city.trim().length > 0
        ? metadata.city.trim()
        : null,
    favorite_sport:
      typeof metadata.favorite_sport === "string" && metadata.favorite_sport.trim().length > 0
        ? metadata.favorite_sport.trim()
        : null,
    skill_level:
      typeof metadata.skill_level === "string" && metadata.skill_level.trim().length > 0
        ? metadata.skill_level.trim()
        : null,
  };
}

function hydrateProfileData<T>(user: User, data: T | null): T | null {
  if (!data || typeof data !== "object") {
    return data;
  }

  const record = data as Record<string, unknown>;
  const metadata = user.user_metadata ?? {};

  return {
    ...record,
    email:
      typeof record.email === "string" && record.email.length > 0
        ? record.email
        : user.email ?? null,
    role:
      typeof record.role === "string" && record.role.length > 0
        ? record.role
        : typeof metadata.role === "string" && metadata.role.trim().length > 0
          ? metadata.role.trim()
          : "user",
  } as T;
}

async function bootstrapProfileRow(user: User): Promise<Error | null> {
  const baseSeed = buildProfileSeed(user);
  const attempts = [
    {
      ...baseSeed,
      email: user.email ?? null,
      role:
        typeof user.user_metadata?.role === "string" &&
          user.user_metadata.role.trim().length > 0
          ? user.user_metadata.role.trim()
          : "user",
    },
    {
      ...baseSeed,
      role:
        typeof user.user_metadata?.role === "string" &&
          user.user_metadata.role.trim().length > 0
          ? user.user_metadata.role.trim()
          : "user",
    },
    baseSeed,
    { id: user.id },
  ];

  let lastError: Error | null = null;

  for (const attempt of attempts) {
    const result = await supabase.from("profiles").upsert(attempt, {
      onConflict: "id",
    });

    if (!result.error) {
      return null;
    }

    lastError = result.error;
    if (!isProfileSchemaMismatchError(result.error)) {
      return result.error;
    }
  }

  return lastError;
}

export async function ensureCurrentProfileRecord<T = Record<string, unknown>>(options?: {
  includeSettings?: boolean;
}): Promise<{ data: T | null; error: Error | null; user: User | null }> {
  const user = await getAuthenticatedUser();
  if (!user) {
    return {
      data: null,
      error: new Error("No authenticated user"),
      user: null,
    };
  }

  const existing = await fetchProfileRow<T>(user.id, options);
  if (existing.error) {
    return { data: null, error: existing.error, user };
  }
  if (existing.data) {
    return { data: hydrateProfileData(user, existing.data), error: null, user };
  }

  const bootstrapError = await bootstrapProfileRow(user);
  if (bootstrapError) {
    return { data: null, error: bootstrapError, user };
  }

  const reloaded = await fetchProfileRow<T>(user.id, options);
  return {
    data: hydrateProfileData(user, reloaded.data),
    error: reloaded.error,
    user,
  };
}

export async function getCurrentProfile() {
  const ensured = await ensureCurrentProfileRecord();
  if (ensured.data) {
    return { data: ensured.data, error: null };
  }

  return {
    data: null,
    error: ensured.error ?? new Error("No authenticated user or profile found"),
  };
}

export async function updateCurrentProfile(input: ProfileUpdate) {
  const user = await getAuthenticatedUser();
  if (!user) {
    return {
      data: null,
      error: new Error("No authenticated user"),
    };
  }

  // Build the availability payload (only 'availability' jsonb column — no preferred_times)
  const availabilityPayload = buildAvailabilityPersistencePayload(input.availability);

  // Strip undefined values so we don't accidentally overwrite with nulls
  const payload: Record<string, unknown> = {};
  const merged = { ...input, ...availabilityPayload };
  for (const [key, val] of Object.entries(merged)) {
    if (val !== undefined) payload[key] = val;
  }

  const { data, error } = await supabase
    .from("profiles")
    .update(payload)
    .eq("id", user.id)
    .select("id")
    .maybeSingle();

  if (error) {
    console.warn("[updateCurrentProfile] update error:", {
      code: (error as any).code,
      message: error.message,
      details: (error as any).details,
      hint: (error as any).hint,
    });
    // Return a friendly error — never expose raw DB messages to the user
    return {
      data: null,
      error: new Error("Profile could not be saved. Please try again."),
    };
  }

  if (!data) {
    console.warn("[updateCurrentProfile] update skipped: profile row was not found.", {
      userId: user.id,
    });
    return {
      data: null,
      error: new Error("Profile could not be saved. Please complete profile setup first."),
    };
  }

  return getCurrentProfile();
}

export async function getDiscoverProfiles(activeCategory: string) {
  const user = await getAuthenticatedUser();

  let query = supabase
    .from("profiles")
    .select(
      "id, full_name, city, favorite_sport, skill_level, rating, total_matches, avatar_url, user_settings(allow_matchmaking, profile_visibility, allow_invites)"
    )
    .eq("role", "user")
    .order("rating", { ascending: false })
    .limit(100);

  if (activeCategory !== "All") {
    query = query.eq("favorite_sport", activeCategory);
  }

  if (user) {
    query = query.neq("id", user.id);

    const { data: blockedData } = await supabase
      .from("blocked_users")
      .select("blocker_id, blocked_id")
      .or(`blocker_id.eq.${user.id},blocked_id.eq.${user.id}`);

    if (blockedData && blockedData.length > 0) {
      const blockedIds = blockedData.map((b) =>
        b.blocker_id === user.id ? b.blocked_id : b.blocker_id
      );
      query = query.not("id", "in", `(${blockedIds.join(",")})`);
    }
  }

  const { data, error } = await query;
  if (error) return { data: [], error };

  const validProfiles = data
    .filter((p: any) => {
      const s = Array.isArray(p.user_settings) ? p.user_settings[0] : p.user_settings;
      if (s) {
        if (s.allow_matchmaking === false || s.profile_visibility === false) {
          return false;
        }
      }
      return true;
    })
    .map((p: any) => {
      const s = Array.isArray(p.user_settings) ? p.user_settings[0] : p.user_settings;
      return { ...p, allow_invites: s?.allow_invites ?? true };
    })
    .slice(0, 50);

  return { data: validProfiles, error: null };
}

export async function getDiscoverProfilesWithScores(activeCategory: string) {
  const user = await getAuthenticatedUser();

  let discoverQuery = supabase
    .from("profiles")
    .select(
      "id, full_name, city, favorite_sport, skill_level, rating, total_matches, avatar_url, user_settings(allow_matchmaking, profile_visibility)"
    )
    .eq("role", "user")
    .order("rating", { ascending: false })
    .limit(50);

  if (activeCategory !== "All") {
    discoverQuery = discoverQuery.eq("favorite_sport", activeCategory);
  }
  if (user) {
    discoverQuery = discoverQuery.neq("id", user.id);

    const { data: blockedData } = await supabase
      .from("blocked_users")
      .select("blocker_id, blocked_id")
      .or(`blocker_id.eq.${user.id},blocked_id.eq.${user.id}`);

    if (blockedData && blockedData.length > 0) {
      const blockedIds = blockedData.map((b) =>
        b.blocker_id === user.id ? b.blocked_id : b.blocker_id
      );
      discoverQuery = discoverQuery.not("id", "in", `(${blockedIds.join(",")})`);
    }
  }

  const [currentProfileResult, discoverResult] = await Promise.all([
    user
      ? supabase
        .from("profiles")
        .select("favorite_sport, city, skill_level")
        .eq("id", user.id)
        .single()
      : Promise.resolve({ data: null }),
    discoverQuery,
  ]);

  const { data, error } = discoverResult as any;
  if (error) return { data: null, error };

  const current = (currentProfileResult as any).data;

  const validData = ((data as any[]) ?? []).filter((p: any) => {
    const s = Array.isArray(p.user_settings) ? p.user_settings[0] : p.user_settings;
    if (s) {
      if (s.allow_matchmaking === false || s.profile_visibility === false) return false;
    }
    return true;
  });

  const scored = validData.map((profile) => {
    let score = 35;
    if (current?.favorite_sport && current.favorite_sport === profile.favorite_sport) score += 25;
    if (current?.city && current.city?.toLowerCase() === profile.city?.toLowerCase()) score += 15;
    if (current?.skill_level && current.skill_level === profile.skill_level) score += 15;
    score += Math.min(10, Math.round(((profile.rating ?? 4.5) / 5) * 10));

    const s = Array.isArray(profile.user_settings) ? profile.user_settings[0] : profile.user_settings;
    const allow_invites = s?.allow_invites ?? true;

    return {
      ...profile,
      compatibility: Math.min(98, Math.max(45, score)),
      explanation: null as string | null,
      allow_invites,
    };
  });
  scored.sort((a, b) => b.compatibility - a.compatibility);

  return { data: scored.slice(0, 20), error: null };
}

export async function getProfileStats() {
  const user = await getAuthenticatedUser();

  if (user) {
    const [hosted, joined, completed, reviews, completedChallenges] = await Promise.all([
      supabase.from("matches").select("id", { count: "exact", head: true }).eq("host_user_id", user.id),
      supabase.from("match_participants").select("id", { count: "exact", head: true }).eq("user_id", user.id).eq("status", "accepted"),
      supabase
        .from("match_participants")
        .select("matches!inner(id,status)", { count: "exact", head: true })
        .eq("user_id", user.id)
        .eq("status", "accepted")
        .eq("matches.status", "completed"),
      supabase.from("player_ratings").select("overall_rating").eq("rated_user_id", user.id),
      supabase.from("challenge_participants").select("id", { count: "exact", head: true }).eq("user_id", user.id).eq("status", "completed"),
    ]);

    const ratings = ((reviews.data as { overall_rating: number }[]) ?? []).map((review) => review.overall_rating);
    const averageRating =
      ratings.length > 0
        ? ratings.reduce((total, rating) => total + rating, 0) / ratings.length
        : 0;

    if (!hosted.error && !joined.error && !completed.error) {
      return {
        data: {
          hosted: hosted.count ?? 0,
          joined: joined.count ?? 0,
          completed: completed.count ?? 0,
          completedChallenges: completedChallenges.count ?? 0,
          reviewCount: ratings.length,
          averageRating,
        },
        error: null,
      };
    }
  }

  const apiResponse = await apiRequest<any>("/api/profile/stats", {
    method: "GET",
  });
  if (apiResponse) {
    return { data: apiResponse.data, error: apiResponse.error };
  }

  return { data: null, error: new Error("No authenticated user or stats found") };
}
