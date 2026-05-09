import { supabase } from "@/utils/supabase";

export type ChatMessage = {
  id: string;
  sender_id: string;
  receiver_id: string;
  content: string;
  created_at: string;
};

export async function getInboxUsers(search = "") {
  let query = supabase
    .from("profiles")
    .select("id, full_name, avatar_url, city")
    .order("full_name", { ascending: true })
    .limit(100);

  if (search.trim()) {
    query = query.ilike("full_name", `%${search.trim()}%`);
  }

  return query;
}

export async function getDirectMessages(otherUserId: string) {
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { data: null, error: new Error("You must be logged in") };
  }

  return supabase
    .from("direct_messages")
    .select("id, sender_id, receiver_id, content, created_at")
    .or(
      `and(sender_id.eq.${user.id},receiver_id.eq.${otherUserId}),and(sender_id.eq.${otherUserId},receiver_id.eq.${user.id})`
    )
    .order("created_at", { ascending: true });
}

export async function sendDirectMessage(otherUserId: string, content: string) {
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { data: null, error: authError ?? new Error("You must be logged in") };
  }

  return supabase.from("direct_messages").insert({
    sender_id: user.id,
    receiver_id: otherUserId,
    content,
  });
}

export async function getUserById(userId: string) {
  return supabase
    .from("profiles")
    .select("id, full_name, avatar_url")
    .eq("id", userId)
    .maybeSingle();
}
