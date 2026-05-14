import { supabase } from "@/utils/supabase";

export type InviteStatus = "pending" | "accepted" | "rejected";

export type Invite = {
  id: string;
  match_id: string | null;
  sender_id: string;
  receiver_id: string;
  status: InviteStatus;
  created_at: string;
  updated_at?: string | null;
};

async function getCurrentUserId(): Promise<string> {
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) {
    throw new Error("Authentication required");
  }
  return data.user.id;
}

export async function sendPlayerInvite(
  receiverId: string,
  matchId: string | null = null
): Promise<{ data: Invite | null; error: Error | null }> {
  const senderId = await getCurrentUserId();

  const query = supabase
    .from<Invite>("match_invites")
    .select("id,status")
    .eq("sender_id", senderId)
    .eq("receiver_id", receiverId)
    .limit(1);

  if (matchId) {
    query.eq("match_id", matchId);
  } else {
    query.is("match_id", null);
  }

  const { data: existing, error: lookupError } = await query;
  if (lookupError) {
    return { data: null, error: lookupError };
  }

  const existingInvite = Array.isArray(existing) ? existing[0] : null;
  if (existingInvite) {
    const message =
      existingInvite.status === "pending"
        ? "A pending invite already exists."
        : existingInvite.status === "accepted"
        ? "This player already accepted an invite."
        : "An invite was already sent to this player.";
    return { data: null, error: new Error(message) };
  }

  const { data, error } = await supabase
    .from<Invite>("match_invites")
    .insert({
      match_id: matchId,
      sender_id: senderId,
      receiver_id: receiverId,
      status: "pending",
    })
    .select()
    .single();

  if (error || !data) {
    return { data: null, error: error ?? new Error("Failed to send invite") };
  }

  return { data, error: null };
}

export async function getSentInvites(): Promise<{ data: Invite[]; error: Error | null }> {
  const senderId = await getCurrentUserId();
  const { data, error } = await supabase
    .from<Invite>("match_invites")
    .select("*")
    .eq("sender_id", senderId)
    .order("created_at", { ascending: false });
  return { data: data ?? [], error };
}

export async function getReceivedInvites(): Promise<{ data: Invite[]; error: Error | null }> {
  const receiverId = await getCurrentUserId();
  const { data, error } = await supabase
    .from<Invite>("match_invites")
    .select("*")
    .eq("receiver_id", receiverId)
    .order("created_at", { ascending: false });
  return { data: data ?? [], error };
}

export async function updateInviteStatus(
  inviteId: string,
  status: InviteStatus
): Promise<{ data: Invite | null; error: Error | null }> {
  const { data, error } = await supabase
    .from<Invite>("match_invites")
    .update({ status })
    .eq("id", inviteId)
    .select()
    .single();

  if (error || !data) {
    return { data: null, error: error ?? new Error("Failed to update invite") };
  }

  return { data, error: null };
}

// NOTE: RLS policies should allow authenticated users to insert/read their own match_invites rows.
// A unique constraint on (sender_id, receiver_id, match_id, status) is recommended to prevent duplicate invites.
