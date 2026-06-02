import { supabase } from "@/utils/supabase";
import { apiRequest } from "@/services/apiClient";
import { createNotification } from "@/services/notifications";
import { isUserBlocked } from "@/services/safety";

export type MatchInput = {
  sport: string;
  level: string;
  location: string;
  scheduledAt: string;
  maxPlayers: number;
  venueId?: string | null;
};

export type MatchRow = {
  id: string;
  host_user_id: string;
  venue_id: string | null;
  venue_slot_id: string | null;
  venue_booking_id: string | null;
  sport: string;
  level: string | null;
  location: string;
  scheduled_at: string;
  max_players: number;
  current_players: number;
  status: "open" | "full" | "upcoming" | "live" | "cancelled" | "completed";
  title?: string | null;
  description?: string | null;
  home_score?: number;
  away_score?: number;
  winner_team?: string | null;
  started_at?: string | null;
  ended_at?: string | null;
  cancel_reason?: string | null;
  cancelled_by?: string | null;
};

export type DiscoverMatchesFilters = {
  sport?: string;
  city?: string;
  skillLevel?: string;
  date?: string;
  includeOwnMatches?: boolean;
  limit?: number;
};

export type DiscoverMatchesDebugCounts = {
  rawMatches: number;
  afterStatusFilter: number;
  afterHostFilter: number;
  afterCapacityFilter: number;
  exactFiltered: number;
  finalMatches: number;
};

export type DiscoverMatchesResult = {
  matches: MatchRow[];
  usedBroadFallback: boolean;
  exactMatchesCount: number;
  debugCounts: DiscoverMatchesDebugCounts;
};

export type JoinMatchAtomicResult = {
  success: boolean;
  message: string;
  match_id?: string;
  current_players?: number;
  max_players?: number;
  status?: string;
};

export type MatchRequestStatus = "pending" | "accepted" | "rejected" | "cancelled";

type MatchRequestRow = {
  id: string;
  match_id: string;
  requester_id: string;
  status: MatchRequestStatus;
  created_at: string;
  updated_at?: string | null;
  cancel_count?: number | null;
  cancelled_at?: string | null;
};

const DISCOVER_FETCH_LIMIT = 100;
const UPCOMING_STATUS_VALUES = new Set(["open", "upcoming", "live", "full"]);
const PAST_MATCH_GRACE_WINDOW_MS = 6 * 60 * 60 * 1000;
export const MAX_MATCH_REQUEST_CANCELLATIONS = 2;
let matchRequestsSupportsUpdatedAt = false;

type MatchRequestState = {
  all: MatchRequestRow[];
  latest: MatchRequestRow | null;
  activePending: MatchRequestRow | null;
  cancelCount: number;
};

type CancelMatchRequestRpcResult = {
  success?: boolean;
  error?: string;
  message?: string;
  cancel_count?: number;
  updated_count?: number;
};

function logInviteAcceptDebug(label: string, value: unknown) {
  if (__DEV__) {
    console.log(`[InviteAcceptDebug] ${label}=`, value);
  }
}

function logInviteAcceptPath(label: string, value: unknown) {
  if (__DEV__) {
    console.log(`[InviteAcceptPath] ${label}=`, value);
  }
}

function isMissingMatchRequestUpdatedAt(error: any): boolean {
  const message = String(error?.message ?? "").toLowerCase();
  const details = String(error?.details ?? "").toLowerCase();
  const hint = String(error?.hint ?? "").toLowerCase();

  return (
    message.includes("match_requests.updated_at") ||
    message.includes("column updated_at does not exist") ||
    details.includes("updated_at") ||
    hint.includes("updated_at")
  );
}

function getMatchRequestTimestamp(request: Pick<MatchRequestRow, "created_at" | "updated_at">): string {
  return request.updated_at || request.created_at;
}

async function getUserMatchRequestState(
  matchId: string,
  requesterId: string
): Promise<{ data: MatchRequestState | null; error: Error | null }> {
  const { data, error } = await supabase
    .from("match_requests")
    .select("*")
    .eq("match_id", matchId)
    .eq("requester_id", requesterId)
    .order("created_at", { ascending: false })
    .limit(25);

  if (error) {
    return { data: null, error: new Error(error.message || "Failed to load join request") };
  }

  const rows = ((data as MatchRequestRow[] | null) ?? []).filter(Boolean);
  const activePending = rows.find((row) => row.status === "pending") ?? null;
  const latest = activePending ?? rows[0] ?? null;
  const explicitCancelCount = rows.reduce((maxCount, row) => {
    const value = Number(row.cancel_count ?? 0);
    return Number.isFinite(value) ? Math.max(maxCount, value) : maxCount;
  }, 0);
  const fallbackCancelledCount = rows.filter((row) => row.status === "cancelled").length;

  return {
    data: {
      all: rows,
      latest,
      activePending,
      cancelCount: explicitCancelCount > 0 ? explicitCancelCount : fallbackCancelledCount,
    },
    error: null,
  };
}

function normalizeMatchText(value: string | null | undefined): string {
  return value?.trim().toLowerCase() ?? "";
}

function normalizeMatchStatus(status: string | null | undefined): string {
  return normalizeMatchText(status) || "upcoming";
}

function parseScheduledAt(value: string | null | undefined): Date | null {
  if (!value) return null;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function isMatchFull(match: MatchRow): boolean {
  if (match.status === "full") return true;
  if (
    typeof match.current_players === "number" &&
    typeof match.max_players === "number" &&
    match.max_players > 0
  ) {
    return match.current_players >= match.max_players;
  }
  return false;
}

export async function syncMatchPlayerCount(matchId: string) {
  const { count, error: countError } = await supabase
    .from("match_participants")
    .select("id", { count: "exact", head: true })
    .eq("match_id", matchId)
    .eq("status", "accepted");

  if (countError) {
    console.error("[syncMatchPlayerCount] Error counting accepted participants:", countError);
    return null;
  }

  const { data: match, error: matchError } = await supabase
    .from("matches")
    .select("max_players, status")
    .eq("id", matchId)
    .single();

  if (matchError || !match) {
    console.error("[syncMatchPlayerCount] Error fetching match details:", matchError);
    return null;
  }

  const acceptedCount = count ?? 0;
  let nextStatus = match.status;
  if (match.status === "open" || match.status === "full" || match.status === "upcoming") {
    nextStatus = acceptedCount >= match.max_players ? "full" : "open";
  }

  const { error: updateError } = await supabase
    .from("matches")
    .update({
      current_players: acceptedCount,
      status: nextStatus
    })
    .eq("id", matchId);

  if (updateError) {
    console.error("[syncMatchPlayerCount] Error updating match stats:", updateError);
  }

  return { current_players: acceptedCount, status: nextStatus, max_players: match.max_players };
}

export async function joinMatchAtomic(
  matchId: string,
  userId: string
): Promise<{ data: JoinMatchAtomicResult | null; error: Error | null }> {
  try {
    if (__DEV__) {
      const caller =
        new Error().stack
          ?.split("\n")
          .map((line) => line.trim())
          .find((line) => line.includes("respondTo") || line.includes("updateInviteStatus")) ?? "unknown";
      console.log("[JoinMatchAtomicCalled] matchId=", matchId, "userId=", userId, "caller=", caller);
    }

    if (!matchId || !userId) {
      throw new Error("Match and user are required to join.");
    }

    const { data: match, error: matchError } = await supabase
      .from("matches")
      .select("id, host_user_id, scheduled_at, status, current_players, max_players")
      .eq("id", matchId)
      .single();

    if (matchError || !match) {
      throw matchError ?? new Error("Match not found");
    }

    if (match.host_user_id === userId) {
      throw new Error("Host is already part of the match.");
    }

    const isExpired =
      new Date(match.scheduled_at).getTime() < Date.now() &&
      match.status !== "live" &&
      match.status !== "completed" &&
      match.status !== "cancelled";

    if (isExpired) {
      throw new Error("This match is no longer open for joining.");
    }

    if (!["open", "upcoming", "full", "live"].includes(match.status)) {
      throw new Error("This match is no longer open for joining.");
    }

    const { data, error } = await supabase
      .rpc("join_match_atomic", {
        match_id_input: matchId,
        user_id_input: userId,
      })
      .single();

    if (error) {
      const normalized = error.message?.toLowerCase() ?? "";
      if (normalized.includes("already_joined")) {
        throw new Error("You already joined this match.");
      }
      if (normalized.includes("match_full")) {
        throw new Error("This match is full.");
      }
      if (normalized.includes("match_not_available")) {
        throw new Error("This match is no longer open for joining.");
      }
      if (normalized.includes("match_not_found")) {
        throw new Error("Match not found.");
      }
      throw error;
    }

    return { data: (data as JoinMatchAtomicResult | null) ?? null, error: null };
  } catch (error) {
    return {
      data: null,
      error: error instanceof Error ? error : new Error("Could not join the match."),
    };
  }
}

function isDiscoverableMatch(match: MatchRow, now: Date): boolean {
  const normalizedStatus = normalizeMatchStatus(match.status);
  if (normalizedStatus === "cancelled" || normalizedStatus === "completed") {
    return false;
  }

  if (!UPCOMING_STATUS_VALUES.has(normalizedStatus) && match.status != null) {
    return false;
  }

  if (isMatchFull(match)) {
    return false;
  }

  const scheduledAt = parseScheduledAt(match.scheduled_at);
  if (!scheduledAt) return true;

  if (normalizedStatus === "live") {
    return true;
  }

  // If match scheduled time is already in the past and it was never started, do not show it as open
  if (scheduledAt.getTime() < now.getTime()) {
    return false;
  }

  return true;
}

function matchesDateFilter(match: MatchRow, date?: string): boolean {
  if (!date) return true;
  const scheduledAt = parseScheduledAt(match.scheduled_at);
  if (!scheduledAt) return false;

  const start = new Date(date);
  start.setHours(0, 0, 0, 0);
  const end = new Date(date);
  end.setHours(23, 59, 59, 999);

  return scheduledAt >= start && scheduledAt <= end;
}

function matchesDiscoverFilters(match: MatchRow, filters?: DiscoverMatchesFilters): boolean {
  if (!filters) return true;

  if (filters.sport && filters.sport !== "All") {
    if (normalizeMatchText(match.sport) !== normalizeMatchText(filters.sport)) {
      return false;
    }
  }

  if (filters.skillLevel && filters.skillLevel !== "All") {
    if (normalizeMatchText(match.level) !== normalizeMatchText(filters.skillLevel)) {
      return false;
    }
  }

  if (filters.city?.trim()) {
    const cityQuery = normalizeMatchText(filters.city);
    if (!normalizeMatchText(match.location).includes(cityQuery)) {
      return false;
    }
  }

  if (!matchesDateFilter(match, filters.date)) {
    return false;
  }

  return true;
}

function sortDiscoverMatches(matches: MatchRow[]): MatchRow[] {
  return [...matches].sort((a, b) => {
    const aDate = parseScheduledAt(a.scheduled_at)?.getTime() ?? Number.POSITIVE_INFINITY;
    const bDate = parseScheduledAt(b.scheduled_at)?.getTime() ?? Number.POSITIVE_INFINITY;
    return aDate - bDate;
  });
}

const logDiscoverDebug = (label: string, payload: any) => {
  if (__DEV__) {
    console.info(`[discover-matches] ${label}`, payload);
  }
};

// ── New: venue-slot-linked match creation ──────────────────────────────────
export type CreateMatchWithVenueSlotInput = {
  slotId: string;
  sport: string;
  level: string;
  maxPlayers: number;
  title?: string;
  description?: string;
};

export type CreateMatchWithVenueSlotResult = {
  success: boolean;
  match_id?: string;
  booking_id?: string;
  total_price?: number;
  venue_name?: string;
  location?: string;
  scheduled_at?: string;
  error?: string;
  status?: string;
};
// ──────────────────────────────────────────────────────────────────────────

export async function createMatch(input: MatchInput) {
  const apiResponse = await apiRequest<MatchRow>("/api/matches", {
    method: "POST",
    body: JSON.stringify({
      sport: input.sport,
      level: input.level,
      location: input.location,
      scheduledAt: input.scheduledAt,
      maxPlayers: input.maxPlayers,
      venueId: input.venueId ?? null,
    }),
  });

  if (apiResponse) {
    return { data: apiResponse.data, error: apiResponse.error };
  }

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { data: null, error: authError ?? new Error("You must be logged in") };
  }

  const { data: match, error } = await supabase
    .from("matches")
    .insert({
      host_user_id: user.id,
      venue_id: input.venueId ?? null,
      sport: input.sport,
      level: input.level,
      location: input.location,
      scheduled_at: input.scheduledAt,
      max_players: input.maxPlayers,
      current_players: 1,
      status: "open",
    })
    .select("id, sport")
    .single();

  if (error || !match) {
    return { data: match, error };
  }

  const { error: participantError } = await supabase.from("match_participants").insert({
    match_id: match.id,
    user_id: user.id,
    role: "host",
    status: "accepted",
  });

  if (participantError) {
    return { data: match, error: participantError };
  }

  await syncMatchPlayerCount(match.id);

  return { data: match, error: null };
}

export async function getUpcomingMatches(limit = 8) {
  try {
    const result = await getDiscoverableMatches({ limit, includeOwnMatches: true });
    return { data: result.matches, error: null };
  } catch (error) {
    const apiResponse = await apiRequest<MatchRow[]>(
      `/api/matches/upcoming?limit=${encodeURIComponent(String(limit))}`,
      { method: "GET" }
    );

    return {
      data: apiResponse?.data ?? [],
      error:
        (error instanceof Error ? error : null) ||
        apiResponse?.error ||
        new Error("Failed to load upcoming matches"),
    };
  }
}

export async function getDiscoverableMatches(
  filters: DiscoverMatchesFilters = {}
): Promise<DiscoverMatchesResult> {
  const debugCounts: DiscoverMatchesDebugCounts = {
    rawMatches: 0,
    afterStatusFilter: 0,
    afterHostFilter: 0,
    afterCapacityFilter: 0,
    exactFiltered: 0,
    finalMatches: 0,
  };

  const {
    data: { session },
    error: authError,
  } = await supabase.auth.getSession();

  if (authError) {
    throw authError;
  }

  const user = session?.user ?? null;

  const queryLimit = Math.max(filters.limit ?? 20, DISCOVER_FETCH_LIMIT);
  const { data, error } = await supabase
    .from("matches")
    .select(
      "id, host_user_id, venue_id, venue_slot_id, venue_booking_id, sport, level, location, scheduled_at, max_players, current_players, status, title, description, home_score, away_score, winner_team, started_at, ended_at"
    )
    .order("scheduled_at", { ascending: true })
    .limit(queryLimit);

  if (error) {
    throw new Error(error.message || "Failed to load matches");
  }

  const rawMatches = (data as MatchRow[] | null) ?? [];
  debugCounts.rawMatches = rawMatches.length;

  const now = new Date();
  const discoverableMatches = rawMatches.filter((match) =>
    isDiscoverableMatch(match, now)
  );
  debugCounts.afterStatusFilter = discoverableMatches.length;

  const hostFilteredMatches =
    filters.includeOwnMatches === false && user?.id
      ? discoverableMatches.filter((match) => match.host_user_id !== user.id)
      : discoverableMatches;
  debugCounts.afterHostFilter = hostFilteredMatches.length;

  const capacityFilteredMatches = hostFilteredMatches.filter(
    (match) => !isMatchFull(match)
  );
  debugCounts.afterCapacityFilter = capacityFilteredMatches.length;

  const exactFilteredMatches = capacityFilteredMatches.filter((match) =>
    matchesDiscoverFilters(match, filters)
  );
  debugCounts.exactFiltered = exactFilteredMatches.length;

  const hasActiveFilters = Boolean(
    (filters.sport && filters.sport !== "All") ||
    (filters.skillLevel && filters.skillLevel !== "All") ||
    filters.city?.trim() ||
    filters.date
  );
  const usedBroadFallback =
    hasActiveFilters &&
    exactFilteredMatches.length === 0 &&
    capacityFilteredMatches.length > 0;

  const finalMatches = sortDiscoverMatches(
    (usedBroadFallback ? capacityFilteredMatches : exactFilteredMatches).slice(
      0,
      filters.limit ?? 20
    )
  );
  debugCounts.finalMatches = finalMatches.length;

  logDiscoverDebug("counts", { debugCounts, filters, usedBroadFallback });

  return {
    matches: finalMatches,
    usedBroadFallback,
    exactMatchesCount: exactFilteredMatches.length,
    debugCounts,
  };
}

export async function getMatchById(matchId: string) {
  const apiResponse = await apiRequest<MatchRow>(
    `/api/matches/${encodeURIComponent(matchId)}`,
    { method: "GET" }
  );

  if (apiResponse) {
    return { data: apiResponse.data, error: apiResponse.error };
  }

  return supabase
    .from("matches")
    .select("id, title, description, sport, level, location, scheduled_at, max_players, current_players, status, host_user_id, venue_id, cancel_reason, cancelled_by, venue_booking_id")
    .eq("id", matchId)
    .single();
}

export async function getMatchParticipants(matchId: string) {
  const apiResponse = await apiRequest<any[]>(
    `/api/matches/${encodeURIComponent(matchId)}/participants`,
    { method: "GET" }
  );

  if (apiResponse) {
    return { data: apiResponse.data, error: apiResponse.error };
  }

  return supabase
    .from("match_participants")
    .select("id, match_id, user_id, role, status, profiles(id, full_name, avatar_url, rating, skill_level)")
    .eq("match_id", matchId)
    .eq("status", "accepted")
    .order("created_at", { ascending: true });
}

export async function getLatestMatchRequest(
  matchId: string,
  requesterId: string
): Promise<{ data: MatchRequestRow | null; error: Error | null }> {
  const result = await getUserMatchRequestState(matchId, requesterId);
  if (result.error || !result.data) {
    return { data: null, error: result.error };
  }

  const latest = result.data.latest;
  if (!latest) {
    return { data: null, error: null };
  }

  return {
    data: {
      ...latest,
      cancel_count: result.data.cancelCount,
    },
    error: null,
  };
}

export async function requestToJoinMatch(matchId: string) {
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { data: null, error: authError ?? new Error("You must be logged in") };
  }

  const { data: match, error: matchError } = await getMatchById(matchId);
  if (matchError || !match) {
    return { data: null, error: matchError ?? new Error("Match not found") };
  }

  const isExpired = new Date(match.scheduled_at).getTime() < Date.now() && match.status !== "live" && match.status !== "completed" && match.status !== "cancelled";
  if (match.status === "live" || match.status === "completed" || match.status === "cancelled" || isExpired) {
    return { data: null, error: new Error("This match is no longer open for joining") };
  }

  if (match.host_user_id === user.id) {
    return { data: null, error: new Error("You are the host of this match") };
  }

  const syncRes = await syncMatchPlayerCount(matchId);
  const currentCount = syncRes?.current_players ?? match.current_players ?? 0;
  const maxPlayers = syncRes?.max_players ?? match.max_players ?? 0;

  if (currentCount >= maxPlayers) {
    return { data: null, error: new Error("This match is full") };
  }

  const [{ data: existingParticipant }, requestStateResult, { data: existingInvite }] = await Promise.all([
    supabase
      .from("match_participants")
      .select("id")
      .eq("match_id", matchId)
      .eq("user_id", user.id)
      .eq("status", "accepted")
      .maybeSingle(),
    getUserMatchRequestState(matchId, user.id),
    supabase
      .from("match_invites")
      .select("id, status")
      .eq("match_id", matchId)
      .eq("invited_user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);

  if (existingParticipant) {
    return { data: existingParticipant, error: new Error("You already joined this match") };
  }

  if (requestStateResult.error || !requestStateResult.data) {
    return { data: null, error: requestStateResult.error ?? new Error("Failed to load join request") };
  }

  const existingRequest = requestStateResult.data.latest;
  const activePendingRequest = requestStateResult.data.activePending;
  const cancelCount = requestStateResult.data.cancelCount;

  if (activePendingRequest) {
    return { data: activePendingRequest, error: new Error("Your request is already pending") };
  }

  if (existingRequest?.status === "accepted") {
    return { data: existingRequest, error: new Error("You already joined this match") };
  }

  if (cancelCount >= MAX_MATCH_REQUEST_CANCELLATIONS) {
    return {
      data: existingRequest,
      error: new Error("You can no longer request this match after multiple cancellations"),
    };
  }

  if (existingInvite?.status === "pending") {
    return {
      data: existingInvite,
      error: new Error("You already have an invite for this match. Please respond from Requests."),
    };
  }

  const requestPayload = {
    match_id: matchId,
    requester_id: user.id,
    status: "pending" as MatchRequestStatus,
  };

  const requestMutation = existingRequest
    ? supabase
        .from("match_requests")
        .update(requestPayload)
        .eq("id", existingRequest.id)
        .select()
        .single()
    : supabase
        .from("match_requests")
        .insert({
          ...requestPayload,
          cancel_count: 0,
        })
        .select()
        .single();

  let { data, error } = await requestMutation;

  if (error && String(error.message ?? "").toLowerCase().includes("cancel_count")) {
    const fallbackMutation = existingRequest
      ? supabase
          .from("match_requests")
          .update(requestPayload)
          .eq("id", existingRequest.id)
          .select()
          .single()
      : supabase
          .from("match_requests")
          .insert(requestPayload)
          .select()
          .single();

    ({ data, error } = await fallbackMutation);
  }

  if (error) {
    return { data: null, error: new Error("Could not send your request") };
  }

  return { data, error: null };
}

export async function getMatchRequests(matchId: string) {
  const apiResponse = await apiRequest<any[]>(
    `/api/matches/${encodeURIComponent(matchId)}/requests`,
    { method: "GET" }
  );

  if (apiResponse) {
    return { data: apiResponse.data, error: apiResponse.error };
  }

  return supabase
    .from("match_requests")
    .select("*, profiles(id, full_name, avatar_url, rating, skill_level)")
    .eq("match_id", matchId)
    .order("created_at", { ascending: false });
}

export async function respondToJoinRequest(matchId: string, requestId: string, status: "accepted" | "rejected") {
  const { data: requestRow, error: requestLookupError } = await supabase
    .from("match_requests")
    .select("*")
    .eq("id", requestId)
    .single();

  if (requestLookupError || !requestRow) {
    return { error: requestLookupError ?? new Error("Join request not found") };
  }

  if (requestRow.status !== "pending") {
    return { error: new Error("This request is no longer active") };
  }

  if (status === "accepted") {
    const { data: match, error: matchErr } = await getMatchById(matchId);
    if (matchErr || !match) {
      return { error: matchErr ?? new Error("Match not found") };
    }

    const isExpired = new Date(match.scheduled_at).getTime() < Date.now() && match.status !== "live" && match.status !== "completed" && match.status !== "cancelled";
    if (match.status === "live" || match.status === "completed" || match.status === "cancelled" || isExpired) {
      return { error: new Error("Cannot accept requests for a match that is live, completed, cancelled, or expired.") };
    }

    const { data: existingParticipant } = await supabase
      .from("match_participants")
      .select("id")
      .eq("match_id", matchId)
      .eq("user_id", requestRow.requester_id)
      .eq("status", "accepted")
      .maybeSingle();

    if (existingParticipant) {
      return { error: new Error("This player already joined the match") };
    }

    const { data: joinResult, error: joinError } = await joinMatchAtomic(matchId, requestRow.requester_id);
    if (joinError || !joinResult?.success) {
      return { error: joinError ?? new Error(joinResult?.message || "Could not accept the join request") };
    }
  }

  const { data: request, error: requestError } = await supabase
    .from("match_requests")
    .update({ status })
    .eq("id", requestId)
    .eq("status", "pending")
    .select()
    .single();

  const finalRequest = request;
  const finalRequestError = requestError;

  if (finalRequestError || !finalRequest) {
    return { error: finalRequestError ?? new Error("This request is no longer active") };
  }

  if (status === "accepted") {
    addAcceptedPlayerToExistingGroupChat(matchId, finalRequest.requester_id);
  }

  notifyJoinRequestDecision(matchId, finalRequest.requester_id, status);

  return { data: finalRequest, error: null };
}

function addAcceptedPlayerToExistingGroupChat(matchId: string, userId: string) {
  void (async () => {
    try {
      const { data: room } = await supabase
        .from("chat_rooms")
        .select("id")
        .eq("match_id", matchId)
        .eq("type", "group")
        .limit(1)
        .maybeSingle();

      if (room?.id) {
        await supabase.from("chat_room_members").upsert({
          room_id: room.id,
          user_id: userId,
        });
      }
    } catch {
      // Group chat membership should not delay accept/reject.
    }
  })();
}

function notifyJoinRequestDecision(matchId: string, requesterId: string, status: "accepted" | "rejected") {
  void (async () => {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      const { data: hostProfile } = await supabase
        .from("profiles")
        .select("full_name")
        .eq("id", user?.id ?? "")
        .single();

      await createNotification({
        userId: requesterId,
        type: status === "accepted" ? "match_joined" : "invite_rejected",
        title: status === "accepted" ? "You're In! 🎉" : "Request Declined",
        message: status === "accepted"
          ? `${hostProfile?.full_name || "The host"} accepted your join request`
          : `${hostProfile?.full_name || "The host"} declined your join request`,
        relatedId: matchId,
      });
    } catch {
      // Non-critical
    }
  })();
}

export async function leaveMatch(matchId: string) {
  const apiResponse = await apiRequest<any>(
    `/api/matches/${encodeURIComponent(matchId)}/leave`,
    { method: "POST" }
  );

  if (apiResponse) {
    return { data: apiResponse.data, error: apiResponse.error };
  }

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { data: null, error: authError ?? new Error("You must be logged in") };
  }

  const { data: match } = await getMatchById(matchId);
  if (!match) {
    return { data: null, error: new Error("Match not found") };
  }
  if (match.host_user_id === user.id) {
    return { data: null, error: new Error("Hosts should cancel the match instead of leaving") };
  }
  if (match.status === "live" || match.status === "completed" || match.status === "cancelled") {
    return { data: null, error: new Error("You can only leave a match before it starts, completes, or gets cancelled") };
  }
  const isExpired =
    new Date(match.scheduled_at).getTime() < Date.now() &&
    match.status !== "live" &&
    match.status !== "completed" &&
    match.status !== "cancelled";

  if (isExpired) {
    return { data: null, error: new Error("This match has expired and can no longer be left.") };
  }

  const { error } = await supabase
    .from("match_participants")
    .update({ status: "left" })
    .eq("match_id", matchId)
    .eq("user_id", user.id);

  if (!error) {
    await syncMatchPlayerCount(matchId);
  }

  return { data: { left: !error }, error };
}

export async function updateMatchStatus(matchId: string, status: "cancelled" | "completed", cancelReason?: string) {
  const apiResponse = await apiRequest<any>(
    `/api/matches/${encodeURIComponent(matchId)}/status`,
    {
      method: "PATCH",
      body: JSON.stringify({ status, cancelReason }),
    }
  );

  if (apiResponse) {
    return { data: apiResponse.data, error: apiResponse.error };
  }

  const updatePayload: any = { status };
  if (status === "cancelled" && cancelReason) {
    updatePayload.cancel_reason = cancelReason;
    updatePayload.cancelled_by = "host";
  }

  return supabase.from("matches").update(updatePayload).eq("id", matchId);
}

export async function createInvitation(matchId: string, receiverId: string) {
  const apiResponse = await apiRequest<any>(
    `/api/matches/${encodeURIComponent(matchId)}/invites`,
    {
      method: "POST",
      body: JSON.stringify({ receiverId }),
    }
  );

  if (apiResponse) {
    return { data: apiResponse.data, error: apiResponse.error };
  }

  // Fetch match details to verify player count
  const { data: match, error: matchErr } = await getMatchById(matchId);
  if (matchErr || !match) {
    return { data: null, error: matchErr ?? new Error("Match not found") };
  }

  const syncRes = await syncMatchPlayerCount(matchId);
  const effectiveStatus = syncRes?.status ?? match.status;
  const currentCount = syncRes?.current_players ?? match.current_players ?? 0;
  const maxPlayers = syncRes?.max_players ?? match.max_players ?? 0;
  const isExpired =
    new Date(match.scheduled_at).getTime() < Date.now() &&
    effectiveStatus !== "live" &&
    effectiveStatus !== "completed" &&
    effectiveStatus !== "cancelled";

  if (isExpired) {
    return { data: null, error: new Error("This match is not open for inviting") };
  }

  if (currentCount >= maxPlayers) {
    return { data: null, error: new Error("Match is full. Cannot send invites.") };
  }

  if (effectiveStatus !== "open" && effectiveStatus !== "upcoming") {
    return { data: null, error: new Error("This match is not open for inviting") };
  }

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { data: null, error: authError ?? new Error("You must be logged in") };
  }

  if (user.id === receiverId) {
    return { data: null, error: new Error("You cannot invite yourself") };
  }

  if (match.host_user_id !== user.id) {
    return { data: null, error: new Error("Only the host can invite players to this match") };
  }

  const { data: blocked } = await isUserBlocked(receiverId);
  if (blocked) {
    return { data: null, error: new Error("You cannot invite this user") };
  }

  const { data: settings } = await supabase
    .from("user_settings")
    .select("allow_invites")
    .eq("user_id", receiverId)
    .single();

  if (settings && settings.allow_invites === false) {
    return { data: null, error: new Error("This user does not accept match invites") };
  }

  const [{ data: existingParticipant }, { data: existingInvite }, { data: existingRequest }] = await Promise.all([
    supabase
      .from("match_participants")
      .select("id")
      .eq("match_id", matchId)
      .eq("user_id", receiverId)
      .eq("status", "accepted")
      .maybeSingle(),
    supabase
      .from("match_invites")
      .select("id, status")
      .eq("match_id", matchId)
      .eq("invited_user_id", receiverId)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase
      .from("match_requests")
      .select("id")
      .eq("match_id", matchId)
      .eq("requester_id", receiverId)
      .eq("status", "pending")
      .maybeSingle(),
  ]);

  if (existingParticipant) {
    return { data: null, error: new Error("This player has already joined the match") };
  }

  if (existingInvite?.status === "pending") {
    return { data: null, error: new Error("An invite is already pending for this player") };
  }

  if (existingRequest) {
    return { data: null, error: new Error("This player has already sent a pending join request for this match") };
  }

  return supabase.from("match_invites").insert({
    match_id: matchId,
    invited_by: user.id,
    invited_user_id: receiverId,
    status: "pending",
  });
}

export async function getMyInvites() {
  const apiResponse = await apiRequest<any[]>("/api/matches/invites", {
    method: "GET",
  });

  if (apiResponse) {
    return { data: apiResponse.data, error: apiResponse.error };
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return { data: [], error: null };

  return supabase
    .from("match_invites")
    .select("*, matches(*), profiles!invited_by(*)")
    .eq("invited_user_id", user.id)
    .eq("status", "pending")
    .order("created_at", { ascending: false });
}

export async function getMyHostedMatchesCount() {
  const apiResponse = await apiRequest<{ hosted: number }>(
    "/api/matches/stats/dashboard",
    { method: "GET" }
  );

  if (apiResponse) {
    return { count: apiResponse.data?.hosted ?? 0, error: apiResponse.error };
  }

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

export async function getMyDashboardStats() {
  const apiResponse = await apiRequest<{ hosted: number; joined: number; upcoming: number }>(
    "/api/matches/stats/dashboard",
    { method: "GET" }
  );

  if (apiResponse) {
    return { data: apiResponse.data ?? { hosted: 0, joined: 0, upcoming: 0 }, error: apiResponse.error };
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { data: { hosted: 0, joined: 0, upcoming: 0 }, error: null };
  }

  const [hosted, joined, upcoming] = await Promise.all([
    supabase.from("matches").select("id", { count: "exact", head: true }).eq("host_user_id", user.id),
    supabase.from("match_participants").select("id", { count: "exact", head: true }).eq("user_id", user.id).eq("status", "accepted"),
    supabase
      .from("match_participants")
      .select("matches!inner(id,scheduled_at)", { count: "exact", head: true })
      .eq("user_id", user.id)
      .eq("status", "accepted")
      .gte("matches.scheduled_at", new Date().toISOString()),
  ]);

  return {
    data: {
      hosted: hosted.count ?? 0,
      joined: joined.count ?? 0,
      upcoming: upcoming.count ?? 0,
    },
    error: hosted.error || joined.error || upcoming.error,
  };
}

export async function invitePlayer(matchId: string, userId: string) {
  return createInvitation(matchId, userId);
}

export async function respondToInvite(matchId: string, inviteId: string, status: "accepted" | "rejected") {
  try {
    logInviteAcceptPath("functionName", "respondToInvite");
    logInviteAcceptPath("inviteId", inviteId);
    logInviteAcceptPath("matchId", matchId);
    logInviteAcceptDebug("notificationType", "invite");
    logInviteAcceptDebug("matchId", matchId);
    logInviteAcceptDebug("inviteId", inviteId);

    const {
      data: { user: currentUser },
      error: authError,
    } = await supabase.auth.getUser();

    logInviteAcceptPath("currentUserId", currentUser?.id ?? null);
    logInviteAcceptDebug("currentUserId", currentUser?.id ?? null);

    if (authError || !currentUser) {
      return { data: null, error: authError ?? new Error("You must be logged in") };
    }

    const { data: invite, error: inviteLookupError } = await supabase
      .from("match_invites")
      .select("id, match_id, invited_user_id, invited_by, status")
      .eq("id", inviteId)
      .single();

    logInviteAcceptDebug("inviteData", invite ?? null);
    logInviteAcceptPath("invitedUserId", invite?.invited_user_id ?? null);
    logInviteAcceptPath("inviteStatus", invite?.status ?? null);

    if (inviteLookupError || !invite?.match_id || !invite?.invited_user_id) {
      return { data: null, error: inviteLookupError ?? new Error("Invite not found.") };
    }

    if (invite.match_id !== matchId) {
      return { data: null, error: new Error("Invite does not belong to this match.") };
    }

    if (invite.invited_user_id !== currentUser.id) {
      return { data: null, error: new Error("You are not allowed to accept this invite.") };
    }

    const inviteIsActive = invite.status === "pending" || invite.status === "invited";
    const inviteAlreadyAccepted = status === "accepted" && invite.status === "accepted";
    if (!inviteIsActive && !inviteAlreadyAccepted) {
      return { data: null, error: new Error("This invite is no longer active.") };
    }

    if (status === "accepted") {
      const { data: match, error: matchError } = await supabase
        .from("matches")
        .select("host_user_id, status, scheduled_at, current_players, max_players")
        .eq("id", invite.match_id)
        .single();

      if (matchError || !match) {
        return { data: null, error: matchError ?? new Error("Match not found") };
      }

      const [
        { data: alreadyParticipant, error: alreadyParticipantError },
        { count: acceptedParticipantCount, error: participantCountError },
      ] = await Promise.all([
        supabase
          .from("match_participants")
          .select("id, status")
          .eq("match_id", invite.match_id)
          .eq("user_id", invite.invited_user_id)
          .maybeSingle(),
        supabase
          .from("match_participants")
          .select("id", { count: "exact", head: true })
          .eq("match_id", invite.match_id)
          .eq("status", "accepted"),
      ]);

      const currentPlayers = acceptedParticipantCount ?? match.current_players ?? 0;
      const maxPlayers = match.max_players ?? 0;
      const isAlreadyAccepted = alreadyParticipant?.status === "accepted";

      logInviteAcceptPath("matchStatus", match.status);
      logInviteAcceptPath("participantCount", currentPlayers);
      logInviteAcceptPath("maxPlayers", maxPlayers);
      logInviteAcceptDebug("matchStatus", match.status);
      logInviteAcceptDebug("currentPlayers", currentPlayers);
      logInviteAcceptDebug("maxPlayers", maxPlayers);
      logInviteAcceptDebug("alreadyParticipant", alreadyParticipant ?? null);

      if (alreadyParticipantError) {
        logInviteAcceptDebug("joinResult", null);
        logInviteAcceptDebug("joinError", alreadyParticipantError);
        return { data: null, error: new Error(alreadyParticipantError.message || "Could not check match participation.") };
      }

      if (participantCountError && __DEV__) {
        console.log("[InviteAcceptDebug] participantCountError=", participantCountError);
      }

      let joinResult: { success: boolean; message: string; participantId?: string | null } | null =
        isAlreadyAccepted
          ? { success: true, message: "already_participant", participantId: alreadyParticipant.id }
          : null;
      let joinError: any = null;

      if (!isAlreadyAccepted) {
        if (match.status === "completed") {
          return { data: null, error: new Error("This match is completed.") };
        }

        if (match.status === "cancelled") {
          return { data: null, error: new Error("This match is cancelled.") };
        }

        const isExpired =
          new Date(match.scheduled_at).getTime() < Date.now() &&
          match.status !== "live" &&
          match.status !== "completed" &&
          match.status !== "cancelled";

        if (isExpired) {
          return { data: null, error: new Error("This match is no longer open.") };
        }

        if (!["open", "upcoming", "live", "full"].includes(match.status)) {
          return { data: null, error: new Error("This match is no longer open.") };
        }

        if (maxPlayers > 0 && currentPlayers >= maxPlayers) {
          return { data: null, error: new Error("Match is full.") };
        }

        if (alreadyParticipant?.id) {
          const { data: updatedParticipant, error: participantUpdateError } = await supabase
            .from("match_participants")
            .update({ status: "accepted", role: "player" })
            .eq("id", alreadyParticipant.id)
            .eq("user_id", invite.invited_user_id)
            .select("id, status")
            .single();

          joinError = participantUpdateError;
          joinResult = updatedParticipant
            ? { success: true, message: "participant_updated", participantId: updatedParticipant.id }
            : null;
        } else {
          const { data: insertedParticipant, error: participantInsertError } = await supabase
            .from("match_participants")
            .insert({
              match_id: invite.match_id,
              user_id: invite.invited_user_id,
              role: "player",
              status: "accepted",
            })
            .select("id, status")
            .single();

          joinError = participantInsertError;
          joinResult = insertedParticipant
            ? { success: true, message: "participant_inserted", participantId: insertedParticipant.id }
            : null;
        }
      }

      if (joinError || !joinResult?.success) {
        const msg = String(joinError?.message ?? joinResult?.message ?? "");
        const lowerMessage = msg.toLowerCase();

        if (
          lowerMessage.includes("duplicate") ||
          lowerMessage.includes("already") ||
          (joinError as any)?.code === "23505"
        ) {
          const { data: acceptedParticipant } = await supabase
            .from("match_participants")
            .select("id, status")
            .eq("match_id", invite.match_id)
            .eq("user_id", invite.invited_user_id)
            .eq("status", "accepted")
            .maybeSingle();

          if (acceptedParticipant) {
            joinError = null;
            joinResult = {
              success: true,
              message: "already_participant",
              participantId: acceptedParticipant.id,
            };
          }
        }

        logInviteAcceptDebug("joinResult", joinResult);
        logInviteAcceptDebug("joinError", joinError ?? null);

        if (joinError || !joinResult?.success) {
          if (lowerMessage.includes("full")) {
            return { data: null, error: new Error("Match is full.") };
          }
          if (lowerMessage.includes("row-level security") || lowerMessage.includes("permission")) {
            return { data: null, error: new Error("You are not allowed to accept this invite.") };
          }
          return { data: null, error: new Error(msg || "Failed to join match") };
        }
      }

      logInviteAcceptDebug("joinResult", joinResult);
      logInviteAcceptDebug("joinError", null);

      if (match.host_user_id === currentUser.id) {
        try {
          await syncMatchPlayerCount(invite.match_id);
        } catch (syncError) {
          if (__DEV__) {
            console.warn("[InviteAcceptPath] syncMatchPlayerCount warning=", syncError);
          }
        }
      }
    }

    const { data: updatedInvite, error: updateError } = await supabase
      .from("match_invites")
      .update({ status })
      .eq("id", inviteId)
      .eq("invited_user_id", currentUser.id)
      .select()
      .single();

    logInviteAcceptDebug("updateInviteError", updateError ?? null);

    if (updateError || !updatedInvite) {
      return { data: null, error: updateError ?? new Error("Failed to update invite") };
    }

    if (status === "accepted") {
      const { data: room } = await supabase
        .from("chat_rooms")
        .select("id")
        .eq("match_id", updatedInvite.match_id)
        .eq("type", "group")
        .limit(1)
        .maybeSingle();

      if (room?.id) {
        await supabase.from("chat_room_members").upsert({
          room_id: room.id,
          user_id: updatedInvite.invited_user_id,
        });
      }
    }

    try {
      const { data: responder } = await supabase
        .from("profiles")
        .select("full_name")
        .eq("id", invite.invited_user_id)
        .single();

      await createNotification({
        userId: invite.invited_by,
        type: status === "accepted" ? "invite_accepted" : "invite_rejected",
        title: status === "accepted" ? "Invite Accepted" : "Invite Declined",
        message: `${responder?.full_name || "A player"} has ${status} your match invite`,
        relatedId: invite.match_id,
      });
    } catch {
      // Non-critical notification failure.
    }

    return { data: updatedInvite, error: null };
  } catch (error) {
    return { data: null, error: error instanceof Error ? error : new Error("Could not update invite") };
  }
}

export async function createMatchWithVenueSlot(
  input: CreateMatchWithVenueSlotInput
): Promise<CreateMatchWithVenueSlotResult> {
  const { data, error } = await supabase.rpc('create_match_with_venue_slot', {
    p_slot_id: input.slotId,
    p_sport: input.sport,
    p_level: input.level,
    p_max_players: input.maxPlayers,
    p_title: input.title ?? null,
    p_description: input.description ?? null,
  });

  if (error) {
    console.error('[createMatchWithVenueSlot] RPC error:', error);
    if (error.code === '23505') return { success: false, error: 'slot_not_available' };
    return { success: false, error: error.message };
  }

  return (data ?? { success: false, error: 'no_response' }) as CreateMatchWithVenueSlotResult;
}

export async function cancelJoinRequest(matchId: string) {
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) return { error: authError ?? new Error("You must be logged in") };

  const rpcResult = await supabase.rpc("cancel_match_request_atomic", {
    match_id_input: matchId,
    user_id_input: user.id,
  });

  if (__DEV__) {
    console.log("[cancelJoinRequest] rpc result", {
      matchId,
      userId: user.id,
      error: rpcResult.error,
      data: rpcResult.data,
    });
  }

  if (!rpcResult.error) {
    const payload = (rpcResult.data ?? null) as CancelMatchRequestRpcResult | null;
    if (payload?.success) {
      void notifyHostRequestCancelled(matchId, user.id);
      return { data: payload, error: null };
    }
    if (payload?.error === "not_active") {
      return { data: payload, error: new Error("This request is no longer active.") };
    }
    if (payload?.message) {
      return { data: payload, error: new Error(payload.message) };
    }
  }

  if (__DEV__ && rpcResult.error) {
    console.log("[cancelJoinRequest] rpc failed, trying backend/direct fallback", {
      matchId,
      userId: user.id,
      code: (rpcResult.error as any)?.code,
      message: rpcResult.error.message,
      details: (rpcResult.error as any)?.details,
      hint: (rpcResult.error as any)?.hint,
    });
  }

  const apiResponse = await apiRequest<any[]>(
    `/api/matches/${encodeURIComponent(matchId)}/requests/cancel`,
    { method: "POST" }
  );

  if (apiResponse) {
    if (__DEV__ && apiResponse.error) {
      console.log("[cancelJoinRequest] backend cancel failed", {
        matchId,
        message: apiResponse.error.message,
        status: apiResponse.status,
        raw: apiResponse.raw,
      });
    }

    if (!apiResponse.error) {
      return { data: apiResponse.data, error: null };
    }
  }

  if (__DEV__) {
    console.log("[cancelJoinRequest] direct fallback", { matchId, userId: user.id, table: "match_requests" });
  }

  const requestStateResult = await getUserMatchRequestState(matchId, user.id);
  if (requestStateResult.error || !requestStateResult.data) {
    if (__DEV__) {
      console.log("[cancelJoinRequest] failed loading request state", {
        matchId,
        userId: user.id,
        error: requestStateResult.error?.message,
      });
    }
    return { data: null, error: requestStateResult.error ?? new Error("Failed to load join request") };
  }

  const activePendingRequest = requestStateResult.data.activePending;
  if (!activePendingRequest) {
    return { data: null, error: new Error("This request is no longer active") };
  }

  const nextCancelCount = requestStateResult.data.cancelCount + 1;
  let { error } = await supabase
    .from("match_requests")
    .update({
      status: "cancelled",
      cancelled_at: new Date().toISOString(),
      cancel_count: nextCancelCount,
    })
    .eq("match_id", matchId)
    .eq("requester_id", user.id)
    .eq("status", "pending");

  const errorMessage = String(error?.message ?? "").toLowerCase();
  if (
    error &&
    ["updated_at", "cancelled_at", "cancel_count"].some((column) =>
      errorMessage.includes(column)
    )
  ) {
    ({ error } = await supabase
      .from("match_requests")
      .update({
        status: "cancelled",
      })
      .eq("match_id", matchId)
      .eq("requester_id", user.id)
      .eq("status", "pending"));
  }

  if (error) {
    if (__DEV__) {
      console.log("[cancelJoinRequest] update failed", {
        matchId,
        userId: user.id,
        requestId: activePendingRequest.id,
        error,
      });
    }
    const lowerMessage = String(error.message ?? "").toLowerCase();
    if (lowerMessage.includes("row-level security") || lowerMessage.includes("permission")) {
      return { data: null, error: new Error("Unable to cancel request. Please try again.") };
    }
    return { data: null, error };
  }

  const latestStateResult = await getUserMatchRequestState(matchId, user.id);
  if (__DEV__) {
    console.log("[cancelJoinRequest] verification", {
      matchId,
      userId: user.id,
      requestId: activePendingRequest.id,
      activePendingAfterUpdate: latestStateResult.data?.activePending?.id ?? null,
      statuses: latestStateResult.data?.all?.map((row) => ({ id: row.id, status: row.status })) ?? [],
    });
  }

  if (!latestStateResult.error && latestStateResult.data && !latestStateResult.data.activePending) {
    void notifyHostRequestCancelled(matchId, user.id);
    return { data: latestStateResult.data.all, error: null };
  }

  if (latestStateResult.error) {
    return { data: null, error: latestStateResult.error };
  }

  return {
    data: null,
    error: new Error("Unable to cancel request. Please try again."),
  };
}

function notifyHostRequestCancelled(matchId: string, requesterId: string) {
  void (async () => {
    try {
      const [{ data: match }, { data: requesterProfile }] = await Promise.all([
        supabase
          .from("matches")
          .select("host_user_id")
          .eq("id", matchId)
          .single(),
        supabase
          .from("profiles")
          .select("full_name")
          .eq("id", requesterId)
          .single(),
      ]);

      const hostUserId = match?.host_user_id;
      if (!hostUserId) return;

      await createNotification({
        userId: hostUserId,
        type: "invite_rejected",
        title: "Join Request Cancelled",
        message: `${requesterProfile?.full_name || "A player"} cancelled their join request`,
        relatedId: matchId,
      });
    } catch {
      // Non-critical
    }
  })();
}
