import type { User } from "@supabase/supabase-js";
import { supabase } from "@/utils/supabase";
import { getUserProfileStats } from "@/services/profileStats";
import {
  buildAvailabilityPersistencePayload,
  isAvailabilityColumnMissingError,
} from "@/utils/availability";

export type ProfileUpdate = {
  full_name?: string;
  username?: string;
  email?: string;
  phone?: string;
  city?: string;
  favorite_sport?: string;
  skill_level?: string;
  bio?: string;
  avatar_url?: string | null;
  cover_image_url?: string | null;
  gender?: string;
  profile_completed?: boolean;
  availability?: { day: string; start: string; end: string }[];
};

const PROFILE_MINIMAL_SELECT =
  "id, full_name, username, phone, city, favorite_sport, skill_level, bio, avatar_url, role, gender";
const PROFILE_OPTIONAL_EXTENDED = [
  "email",
  "rating",
  "total_matches",
  "wins",
  "role",
  "profile_completed",
  "created_at",
];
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

  // Do not treat data constraint violations as schema mismatches
  if (message.includes("23502") || message.includes("violates not-null constraint")) {
    return false;
  }

  return (
    message.includes("schema cache") ||
    message.includes("could not find the") ||
    message.includes("column") ||
    message.includes("relationship") ||
    details.includes("schema cache")
  );
}

function normalizeText(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

export type AuthProfileRecord = {
  id: string;
  role?: string | null;
  full_name?: string | null;
  email?: string | null;
  city?: string | null;
  favorite_sport?: string | null;
  skill_level?: string | null;
  profile_completed?: boolean | null;
  username?: string | null;
};

export function isProfileComplete(profile: AuthProfileRecord | null | undefined): boolean {
  if (!profile) {
    return false;
  }

  if (profile.profile_completed === true) {
    return true;
  }

  const role = normalizeText(profile.role).toLowerCase();

  const hasName = Boolean(normalizeText(profile.full_name) || normalizeText(profile.username));
  const hasCity = Boolean(normalizeText(profile.city));

  if (role === "vendor") {
    return hasName && hasCity;
  }

  const hasSport = Boolean(normalizeText(profile.favorite_sport));
  const hasSkill = Boolean(normalizeText(profile.skill_level));

  return hasName && hasCity && hasSport && hasSkill;
}

export function getPostAuthRoute(
  profile: AuthProfileRecord | null | undefined
): "/profile-setup" | "/(tabs)/home" {
  return isProfileComplete(profile) ? "/(tabs)/home" : "/profile-setup";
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
  let resolvedFullName = "New Player";
  if (typeof metadata.full_name === "string" && metadata.full_name.trim().length > 0) {
    resolvedFullName = metadata.full_name.trim();
  } else if (typeof metadata.name === "string" && metadata.name.trim().length > 0) {
    resolvedFullName = metadata.name.trim();
  } else if (typeof metadata.given_name === "string" && metadata.given_name.trim().length > 0) {
    resolvedFullName = metadata.given_name.trim();
  } else if (typeof user.email === "string" && user.email.trim().length > 0) {
    resolvedFullName = user.email.split("@")[0].trim();
  }
  const resolvedAvatarUrl =
    typeof metadata.avatar_url === "string" && metadata.avatar_url.trim().length > 0
      ? metadata.avatar_url.trim()
      : typeof metadata.picture === "string" && metadata.picture.trim().length > 0
        ? metadata.picture.trim()
        : null;

  return {
    id: user.id,
    email: user.email ?? null,
    profile_completed: false,
    full_name: resolvedFullName,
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
    avatar_url: resolvedAvatarUrl,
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
    profile_completed:
      typeof record.profile_completed === "boolean"
        ? record.profile_completed
        : isProfileComplete({
          id: user.id,
          role:
            typeof record.role === "string" && record.role.length > 0
              ? record.role
              : typeof metadata.role === "string" && metadata.role.trim().length > 0
                ? metadata.role.trim()
                : "user",
          full_name:
            typeof record.full_name === "string"
              ? record.full_name
              : typeof metadata.full_name === "string"
                ? metadata.full_name
                : null,
          email:
            typeof record.email === "string" && record.email.length > 0
              ? record.email
              : user.email ?? null,
          city: typeof record.city === "string" ? record.city : null,
          favorite_sport:
            typeof record.favorite_sport === "string" ? record.favorite_sport : null,
          skill_level:
            typeof record.skill_level === "string" ? record.skill_level : null,
        }),
  } as T;
}

async function bootstrapProfileRow(user: User): Promise<Error | null> {
  const baseSeed = buildProfileSeed(user);
  const attempts = [
    {
      ...baseSeed,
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
  const stats = await getUserProfileStats();
  return { data: stats, error: null };
}

/**
 * TODO: Standardize profiles schema
 * - Add profile_completed (boolean) column officially in database schema.
 * - Add preferred_times (text[]) column officially in database schema.
 * - Remove saveProfileRobustly workaround once schema is standardized.
 */
export async function saveProfileRobustly(
  action: "insert" | "update",
  userId: string,
  initialPayload: Record<string, unknown> | null | undefined
): Promise<{ success: boolean; error: Error | null }> {
  if (!initialPayload) {
    return { success: false, error: new Error("Payload cannot be empty") };
  }

  const payload = { ...initialPayload };
  const maxRetries = 5;

  for (let attempt = 0; attempt < maxRetries; attempt++) {
    try {
      let result;
      if (action === "insert") {
        result = await supabase.from("profiles").insert(payload);
      } else {
        result = await supabase.from("profiles").update(payload).eq("id", userId);
      }

      if (!result.error) {
        return { success: true, error: null };
      }

      const error = result.error;
      const errorCode = String(error.code || "");
      const errorMessage = String(error.message || "").toLowerCase();

      // Check if this error is specifically a missing column error.
      // - PGRST204 is the PostgREST undefined column / schema cache error.
      // - 42703 is the PostgreSQL undefined_column code.
      // - "column does not exist" is PostgreSQL's default message.
      const isMissingColumn =
        errorCode === "PGRST204" ||
        errorCode === "42703" ||
        errorMessage.includes("could not find the") ||
        errorMessage.includes("column does not exist");

      if (isMissingColumn) {
        // Extract column name from error message using regexes
        // Format 1: "Could not find the 'column_name' column of 'profiles' in the schema cache"
        // Format 2: "column \"column_name\" of relation \"profiles\" does not exist"
        const match =
          error.message.match(/could not find the ['"](.+?)['"] column/i) ||
          error.message.match(/column ['"](.+?)['"] of relation/i) ||
          error.message.match(/column ['"](.+?)['"] does not exist/i);

        if (match && match[1]) {
          const missingColumn = match[1];
          if (typeof __DEV__ !== "undefined" && __DEV__) {
            console.log(
              `[saveProfileRobustly] Column '${missingColumn}' is missing in database. Stripping and retrying.`
            );
          }
          if (missingColumn in payload) {
            delete payload[missingColumn];
            continue; // Retry with stripped payload
          }
        }
      }

      // If it's some other database error or we couldn't match the column, stop and return the error
      return { success: false, error: new Error(error.message) };
    } catch (e: any) {
      return { success: false, error: e instanceof Error ? e : new Error(String(e)) };
    }
  }

  return {
    success: false,
    error: new Error("Too many retries attempting to resolve schema mismatch"),
  };
}
