import { createNotification } from "@/services/notifications";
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

  const [matchResult, existingInvite, targetProfile, blocked, existingParticipant, existingRequest] =
    await Promise.all([
      supabase
        .from("matches")
        .select("id, max_players, current_players, status, host_user_id, scheduled_at")
        .eq("id", matchId)
        .single(),
      checkExistingInvite(receiverId, matchId),
      supabase
        .from("profiles")
        .select(
          "id, full_name, user_settings(allow_invites, allow_matchmaking, profile_visibility)"
        )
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
    ]);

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

  if (existingInvite?.status === "pending") {
    throw new Error("An invite is already pending for this player");
  }

  if (existingRequest.data) {
    throw new Error("This player has already sent a pending join request for this match");
  }

  const profile = targetProfile.data as InviteTargetProfile | null;
  const settings = normalizeSettings(profile?.user_settings);
  if (settings.allow_matchmaking === false || settings.profile_visibility === false) {
    throw new Error("This player is not available for matchmaking");
  }
  if (settings.allow_invites === false) {
    throw new Error("This player does not accept match invites");
  }

  const { data, error } = await supabase
    .from("match_invites")
    .insert({
      match_id: matchId,
      invited_by: user.id,
      invited_user_id: receiverId,
      status: "pending",
    })
    .select()
    .single();

  if (error) {
    if (error.code === "23505") {
      throw new Error("An invite already exists for this player");
    }
    throw new Error(error.message || "Failed to send invite");
  }

  void notifyInviteSent(receiverId, matchId, user.id);

  return data as Invite;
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
  if (status === "accepted") {
    const { data: tempInvite, error: inviteLookupError } = await supabase
      .from("match_invites")
      .select("match_id")
      .eq("id", inviteId)
      .single();

    if (inviteLookupError || !tempInvite?.match_id) {
      throw new Error(inviteLookupError?.message || "Invite not found");
    }

    const { data: match, error: matchError } = await supabase
      .from("matches")
      .select("status, scheduled_at, current_players, max_players")
      .eq("id", tempInvite.match_id)
      .single();

    if (matchError || !match) {
      throw new Error(matchError?.message || "Match not found");
    }

    const { syncMatchPlayerCount } = require("./matches");
    const syncRes = await syncMatchPlayerCount(tempInvite.match_id);
    const effectiveStatus = syncRes?.status ?? match.status;
    const currentCount = syncRes?.current_players ?? match.current_players ?? 0;
    const maxPlayers = syncRes?.max_players ?? match.max_players ?? 0;
    const isExpired =
      new Date(match.scheduled_at).getTime() < Date.now() &&
      effectiveStatus !== "live" &&
      effectiveStatus !== "completed" &&
      effectiveStatus !== "cancelled";

    if (isExpired) {
      throw new Error("This match is no longer open for joining.");
    }
    if (currentCount >= maxPlayers) {
      throw new Error("This match is full");
    }
    if (effectiveStatus !== "open" && effectiveStatus !== "upcoming") {
      throw new Error("This match is no longer open for joining.");
    }
  }

  const { data: invite, error: updateError } = await supabase
    .from("match_invites")
    .update({ status })
    .eq("id", inviteId)
    .select()
    .single();

  if (updateError || !invite) {
    throw new Error(updateError?.message || "Failed to update invite");
  }

  if (status === "accepted" && invite.match_id) {
    const { error: participantError } = await supabase
      .from("match_participants")
      .upsert({
        match_id: invite.match_id,
        user_id: invite.invited_user_id,
        role: "player",
        status: "accepted",
      });

    if (participantError) {
      await supabase.from("match_invites").update({ status: "pending" }).eq("id", inviteId);
      throw new Error(
        participantError.message || "Failed to add player to match"
      );
    }

    const { syncMatchPlayerCount } = require("./matches");
    await syncMatchPlayerCount(invite.match_id);

    const { data: room } = await supabase
      .from("chat_rooms")
      .select("id")
      .eq("match_id", invite.match_id)
      .eq("type", "group")
      .limit(1)
      .maybeSingle();

    if (room?.id) {
      await supabase.from("chat_room_members").upsert({
        room_id: room.id,
        user_id: invite.invited_user_id,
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
