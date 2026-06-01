import { supabase } from "@/utils/supabase";

export type ReportType = "user" | "message" | "match";
export type ReportReason = 
  | "Harassment or abuse"
  | "Fake profile"
  | "Spam"
  | "Inappropriate content"
  | "No-show / misconduct"
  | "Other";

export type BlockRelation = {
  isBlocked: boolean;
  blockedByMe: boolean;
  blockedMe: boolean;
};

// ============================================================================
// Blocking
// ============================================================================

/**
 * Blocks a user by inserting a record into blocked_users.
 */
export async function blockUser(blockedUserId: string) {
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) return { error: authError ?? new Error("You must be logged in") };

  if (user.id === blockedUserId) return { error: new Error("You cannot block yourself") };

  const { data, error } = await supabase.from("blocked_users").insert({
    blocker_id: user.id,
    blocked_id: blockedUserId,
  });

  return { data, error };
}

/**
 * Unblocks a user by deleting the record from blocked_users.
 */
export async function unblockUser(blockedUserId: string) {
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) return { error: authError ?? new Error("You must be logged in") };

  const { data, error } = await supabase
    .from("blocked_users")
    .delete()
    .eq("blocker_id", user.id)
    .eq("blocked_id", blockedUserId);

  return { data, error };
}

/**
 * Checks if a blocked relationship exists between current user and target user
 * (either current user blocked target, or target blocked current user).
 */
export async function getBlockRelation(targetUserId: string) {
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) {
    return {
      data: null,
      error: authError ?? new Error("Not logged in"),
    };
  }

  if (user.id === targetUserId) {
    return {
      data: {
        isBlocked: false,
        blockedByMe: false,
        blockedMe: false,
      } satisfies BlockRelation,
      error: null,
    };
  }

  const { data, error } = await supabase
    .from("blocked_users")
    .select("blocker_id, blocked_id")
    .or(`and(blocker_id.eq.${user.id},blocked_id.eq.${targetUserId}),and(blocker_id.eq.${targetUserId},blocked_id.eq.${user.id})`);

  if (error) {
    return { data: null, error };
  }

  const rows = (data as { blocker_id: string; blocked_id: string }[] | null) ?? [];
  const blockedByMe = rows.some(
    (row) => row.blocker_id === user.id && row.blocked_id === targetUserId
  );
  const blockedMe = rows.some(
    (row) => row.blocker_id === targetUserId && row.blocked_id === user.id
  );

  return {
    data: {
      isBlocked: blockedByMe || blockedMe,
      blockedByMe,
      blockedMe,
    } satisfies BlockRelation,
    error: null,
  };
}

export async function isUserBlocked(targetUserId: string) {
  const result = await getBlockRelation(targetUserId);
  return { data: result.data?.isBlocked ?? false, error: result.error };
}

/**
 * Gets a list of users blocked by the current user.
 */
export async function getBlockedUsers() {
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) return { data: [], error: authError ?? new Error("Not logged in") };

  // Fetch the blocked_users records and join with profiles table to get names/avatars
  const { data, error } = await supabase
    .from("blocked_users")
    .select(`
      id,
      blocked_id,
      created_at,
      profiles!blocked_users_blocked_id_fkey (
        id,
        full_name,
        username,
        avatar_url
      )
    `)
    .eq("blocker_id", user.id)
    .order("created_at", { ascending: false });

  return { data, error };
}

// ============================================================================
// Reporting
// ============================================================================

/**
 * Reports a user.
 */
export async function reportUser(reportedUserId: string, reason: ReportReason, description?: string) {
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) return { error: authError ?? new Error("You must be logged in") };

  const { data, error } = await supabase.from("reports").insert({
    reporter_id: user.id,
    reported_user_id: reportedUserId,
    report_type: "user",
    reason,
    description,
    status: "pending",
  });

  return { data, error };
}

/**
 * Reports a specific chat message.
 */
export async function reportMessage(messageId: string, reportedUserId: string, reason: ReportReason, description?: string) {
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) return { error: authError ?? new Error("You must be logged in") };

  const { data, error } = await supabase.from("reports").insert({
    reporter_id: user.id,
    reported_message_id: messageId,
    reported_user_id: reportedUserId,
    report_type: "message",
    reason,
    description,
    status: "pending",
  });

  return { data, error };
}

/**
 * Reports a match listing or event.
 */
export async function reportMatch(matchId: string, reason: ReportReason, description?: string) {
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) return { error: authError ?? new Error("You must be logged in") };

  const { data, error } = await supabase.from("reports").insert({
    reporter_id: user.id,
    reported_match_id: matchId,
    report_type: "match",
    reason,
    description,
    status: "pending",
  });

  return { data, error };
}

export async function getMyReports() {
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) return { data: [], error: authError ?? new Error("Not logged in") };

  const { data, error } = await supabase
    .from("reports")
    .select(`
      *,
      reported_user:profiles!reported_user_id(full_name),
      reported_match:matches!reported_match_id(title)
    `)
    .eq("reporter_id", user.id)
    .order("created_at", { ascending: false });

  return { data, error };
}
