import { createNotification } from "@/services/notifications";
import { respondToInvite } from "./matches";
import { supabase } from "@/utils/supabase";
import type { Invite } from "@/types/matchmaking";

type MatchInviteTargetSettings = {
  allow_invites?: boolean | null;
  allow_matchmaking?: boolean | null;
  profile_visibility?: boolean | null;
};

type InviteTargetProfile = {
  id: string;
  full_name: string | null;
  user_settings?: MatchInviteTargetSettings | MatchInviteTargetSettings[] | null;
};

function normalizeSettings(
  settings: MatchInviteTargetSettings | MatchInviteTargetSettings[] | null | undefined
): MatchInviteTargetSettings {
  if (Array.isArray(settings)) {
    return settings[0] ?? {};
  }
  return settings ?? {};
}

async function isBlockedEitherWay(userId: string, otherUserId: string): Promise<boolean> {
  const { data } = await supabase
    .from("blocked_users")
    .select("id")
    .or(
      `and(blocker_id.eq.${userId},blocked_id.eq.${otherUserId}),and(blocker_id.eq.${otherUserId},blocked_id.eq.${userId})`
    )
    .limit(1);

  return Boolean(data && data.length > 0);
}

export async function sendPlayerInvite(
  receiverId: string,
  matchId: string
): Promise<Invite> {
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) throw new Error("You must be logged in to send invites");
  if (!matchId) throw new Error("A valid match is required for invites");
  if (user.id === receiverId) throw new Error("You cannot invite yourself");

  if (__DEV__) {
    console.log("[INVITE_DEBUG] sendPlayerInvite: Starting queries. receiverId =", receiverId, "matchId =", matchId);
  }

  const [matchResult, existingInvite, targetProfile, blocked, existingParticipant, existingRequest, userSettingsResult] =
    await Promise.all([
      supabase
        .from("matches")
        .select("id, max_players, current_players, status, host_user_id, scheduled_at")
        .eq("id", matchId)
        .single(),
      checkExistingInvite(receiverId, matchId),
      supabase
        .from("profiles")
        .select("id, full_name")
        .eq("id", receiverId)
        .single(),
      isBlockedEitherWay(user.id, receiverId),
      supabase
        .from("match_participants")
        .select("id")
        .eq("match_id", matchId)
        .eq("user_id", receiverId)
        .eq("status", "accepted")
        .maybeSingle(),
      supabase
        .from("match_requests")
        .select("id")
        .eq("match_id", matchId)
        .eq("requester_id", receiverId)
        .eq("status", "pending")
        .maybeSingle(),
      supabase
        .from("user_settings")
        .select("allow_invites, allow_matchmaking, profile_visibility")
        .eq("user_id", receiverId)
        .maybeSingle(),
    ]);

  if (__DEV__) {
    console.log("[INVITE_DEBUG] sendPlayerInvite queries completed:", JSON.stringify({
      match: matchResult.data,
      existingInvite,
      targetProfile: targetProfile.data,
      blocked,
      existingParticipant: existingParticipant.data,
      existingRequest: existingRequest.data,
      userSettings: userSettingsResult.data,
    }));
  }

  const match = matchResult.data;
  if (!match) throw new Error("Match not found");
  if (match.host_user_id !== user.id) {
    throw new Error("Only the host can invite players to this match");
  }

  const { syncMatchPlayerCount } = require("./matches");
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
    throw new Error("This match is not open");
  }
  if (currentCount >= maxPlayers) {
    throw new Error("This match is full");
  }
  if (effectiveStatus !== "open" && effectiveStatus !== "upcoming") {
    throw new Error("This match is not open");
  }

  if (blocked) {
    throw new Error("You cannot invite a blocked user");
  }

  if (existingParticipant.data) {
    throw new Error("This player has already joined the match");
  }

  if (existingInvite) {
    if (existingInvite.status === "pending") {
      throw new Error("An invite is already pending for this player");
    }
    if ((existingInvite.attempt_count ?? 1) >= 2) {
      throw new Error("You have reached the maximum request limit.");
    }
  }

  if (existingRequest.data) {
    throw new Error("This player has already sent a pending join request for this match");
  }

  const settings: MatchInviteTargetSettings = userSettingsResult.data || {};
  if (settings.allow_matchmaking === false || settings.profile_visibility === false) {
    throw new Error("This player is not available for matchmaking");
  }
  if (settings.allow_invites === false) {
    throw new Error("This player does not accept match invites");
  }

  let inviteResult;
  if (existingInvite) {
    const nextAttemptCount = (existingInvite.attempt_count ?? 1) + 1;
    if (__DEV__) {
      console.log("[INVITE_DEBUG] Re-inviting player, updating row. Attempt count =", nextAttemptCount);
    }
    const { data, error } = await supabase
      .from("match_invites")
      .update({
        status: "pending",
        invited_by: user.id,
        attempt_count: nextAttemptCount,
      })
      .eq("id", existingInvite.id)
      .select()
      .single();
    if (error) {
      if (__DEV__) {
        console.error("[INVITE_DEBUG] Update row failed:", JSON.stringify(error));
      }
      throw new Error(error.message || "Failed to send invite");
    }
    inviteResult = data;
  } else {
    if (__DEV__) {
      console.log("[INVITE_DEBUG] Creating new invite row");
    }
    const { data, error } = await supabase
      .from("match_invites")
      .insert({
        match_id: matchId,
        invited_by: user.id,
        invited_user_id: receiverId,
        status: "pending",
        attempt_count: 1,
      })
      .select()
      .single();

    if (error) {
      if (__DEV__) {
        console.error("[INVITE_DEBUG] Insert row failed:", JSON.stringify(error));
      }
      if (error.code === "23505") {
        throw new Error("An invite already exists for this player");
      }
      throw new Error(error.message || "Failed to send invite");
    }
    inviteResult = data;
  }

  if (__DEV__) {
    console.log("[INVITE_DEBUG] Invite row written successfully:", JSON.stringify(inviteResult));
  }

  void notifyInviteSent(receiverId, matchId, user.id);

  return inviteResult as Invite;
}

async function notifyInviteSent(receiverId: string, matchId: string, senderId: string) {
  try {
    const { data: senderProfile } = await supabase
      .from("profiles")
      .select("full_name")
      .eq("id", senderId)
      .single();

    await createNotification({
      userId: receiverId,
      type: "match_invite",
      title: "Match Invitation",
      message: `${senderProfile?.full_name || "A player"} invited you to join a match`,
      relatedId: matchId,
    });
  } catch {
    // Notification failures should not block the invite itself.
  }
}

export async function getSentInvites(): Promise<Invite[]> {
  try {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return [];

    const { data, error } = await supabase
      .from("match_invites")
      .select("*")
      .eq("invited_by", user.id)
      .order("created_at", { ascending: false });

    if (error || !data) return [];
    return data as Invite[];
  } catch {
    return [];
  }
}

export async function getReceivedInvites(): Promise<Invite[]> {
  try {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return [];

    const { data, error } = await supabase
      .from("match_invites")
      .select("*, matches(*), profiles!invited_by(*)")
      .eq("invited_user_id", user.id)
      .eq("status", "pending")
      .order("created_at", { ascending: false });

    if (error || !data) return [];
    return data as Invite[];
  } catch {
    return [];
  }
}

export async function updateInviteStatus(
  inviteId: string,
  status: "accepted" | "rejected"
): Promise<void> {
  const { data: invite, error: inviteLookupError } = await supabase
    .from("match_invites")
    .select("match_id")
    .eq("id", inviteId)
    .single();

  if (inviteLookupError || !invite?.match_id) {
    throw new Error(inviteLookupError?.message || "Invite not found");
  }

  const { error } = await respondToInvite(invite.match_id, inviteId, status);
  if (error) throw error;
}

export async function checkExistingInvite(
  receiverId: string,
  matchId: string
): Promise<Invite | null> {
  try {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return null;

    const { data } = await supabase
      .from("match_invites")
      .select("*")
      .eq("invited_by", user.id)
      .eq("invited_user_id", receiverId)
      .eq("match_id", matchId)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    return (data as Invite) ?? null;
  } catch {
    return null;
  }
}
