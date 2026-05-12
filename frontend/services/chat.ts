import { supabase } from "@/utils/supabase";

export type ChatMessage = {
  id: string;
  sender_id: string;
  receiver_id: string;
  content?: string;
  message?: string;
  conversation_id?: string;
  is_read?: boolean;
  created_at: string;
};

export type BackendConversation = {
  id: string;
  user1_id: string;
  user2_id: string;
  created_at: string;
};

export type InboxConversation = BackendConversation & {
  other_user_id: string;
  other_user: {
    id: string;
    full_name: string | null;
    username: string | null;
    avatar_url: string | null;
    city: string | null;
    favorite_sport: string | null;
  } | null;
  last_message: BackendMessage | null;
  unread_count: number;
};

export type SearchUser = {
  id: string;
  full_name: string | null;
  username: string | null;
  avatar_url: string | null;
  city: string | null;
  favorite_sport: string | null;
  skill_level: string | null;
};

export type BackendMessage = {
  id: string;
  conversation_id: string;
  sender_id: string;
  receiver_id: string;
  message: string;
  is_read: boolean;
  created_at: string;
};

function isMissingTableError(error: any) {
  const message = String(error?.message || error || "").toLowerCase();
  return error?.code === "PGRST205" || message.includes("could not find the table");
}

function directConversationId(userA: string, userB: string) {
  return [userA, userB].sort().join(":");
}

function mapDirectMessage(row: any): BackendMessage {
  return {
    id: row.id,
    conversation_id: row.conversation_id || directConversationId(row.sender_id, row.receiver_id),
    sender_id: row.sender_id,
    receiver_id: row.receiver_id,
    message: row.message || row.content || "",
    is_read: Boolean(row.is_read),
    created_at: row.created_at,
  };
}

export async function getInboxUsers(search = "") {
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { data: [], error: null };
  }

  let query = supabase
    .from("profiles")
    .select("id, full_name, username, avatar_url, city, favorite_sport, skill_level")
    .neq("id", user.id)
    .order("full_name", { ascending: true })
    .limit(100);

  if (search.trim()) {
    const term = search.trim();
    query = query.or(`full_name.ilike.%${term}%,username.ilike.%${term}%,city.ilike.%${term}%`);
  }

  const { data, error } = await query;
  return { data: (data as SearchUser[]) ?? [], error };
}

export async function getDirectMessages(otherUserId: string) {
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { data: null, error: new Error("You must be logged in") };
  }

  const { data: conversation, error: conversationError } = await getOrCreateSupabaseConversation(user.id, otherUserId);
  if (conversationError && isMissingTableError(conversationError)) {
    return getLegacyDirectMessages(user.id, otherUserId);
  }

  if (conversationError || !conversation) {
    return { data: null, error: conversationError ?? new Error("Conversation not found") };
  }

  const { data, error } = await getSupabaseMessages(conversation.id);
  const mapped = (data ?? []).map((message) => ({
    ...message,
    content: message.message,
  }));
  return { data: mapped, error };
}

export async function sendDirectMessage(otherUserId: string, content: string) {
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { data: null, error: authError ?? new Error("You must be logged in") };
  }

  const { data: conversation, error: conversationError } = await getOrCreateSupabaseConversation(user.id, otherUserId);
  if (conversationError && isMissingTableError(conversationError)) {
    return sendLegacyDirectMessage(user.id, otherUserId, content);
  }

  if (conversationError || !conversation) {
    return { data: null, error: conversationError ?? new Error("Conversation not found") };
  }

  return supabase
    .from("messages")
    .insert({
      conversation_id: conversation.id,
      sender_id: user.id,
      receiver_id: otherUserId,
      message: content,
      is_read: false,
    })
    .select("*")
    .single();
}

async function getLegacyDirectMessages(userId: string, otherUserId: string) {
  const { data, error } = await supabase
    .from("direct_messages")
    .select("id, sender_id, receiver_id, content, created_at")
    .or(
      `and(sender_id.eq.${userId},receiver_id.eq.${otherUserId}),and(sender_id.eq.${otherUserId},receiver_id.eq.${userId})`
    )
    .order("created_at", { ascending: true });

  return { data: ((data as any[]) ?? []).map(mapDirectMessage), error };
}

async function sendLegacyDirectMessage(userId: string, otherUserId: string, content: string) {
  const { data, error } = await supabase
    .from("direct_messages")
    .insert({
      sender_id: userId,
      receiver_id: otherUserId,
      content,
    })
    .select("id, sender_id, receiver_id, content, created_at")
    .single();

  return { data: data ? mapDirectMessage(data) : null, error };
}

export async function getUserById(userId: string) {
  return supabase
    .from("profiles")
    .select("id, full_name, avatar_url")
    .eq("id", userId)
    .maybeSingle();
}

export type ChatRoom = {
  id: string;
  type: "direct" | "group";
  name: string | null;
  match_id: string | null;
  created_at: string;
};

export type RoomMessage = {
  id: string;
  room_id: string;
  sender_id: string;
  content: string;
  created_at: string;
};

export async function getOrCreateDirectRoom(otherUserId: string) {
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { data: null, error: authError ?? new Error("You must be logged in") };
  }

  return getOrCreateSupabaseConversation(user.id, otherUserId);
}

export async function getMyChatRooms() {
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { data: [], error: null };
  }

  const { data: conversations, error } = await supabase
    .from("conversations")
    .select("*")
    .or(`user1_id.eq.${user.id},user2_id.eq.${user.id}`)
    .order("created_at", { ascending: false });

  if (error) return { data: [], error };

  const rows = (conversations as BackendConversation[]) ?? [];
  const conversationIds = rows.map((conversation) => conversation.id);
  const otherUserIds = rows.map((conversation) =>
    conversation.user1_id === user.id ? conversation.user2_id : conversation.user1_id
  );

  const [{ data: profiles }, { data: messages }] = await Promise.all([
    otherUserIds.length
      ? supabase
          .from("profiles")
          .select("id, full_name, username, avatar_url, city, favorite_sport")
          .in("id", otherUserIds)
      : Promise.resolve({ data: [] }),
    conversationIds.length
      ? supabase
          .from("messages")
          .select("id, conversation_id, sender_id, receiver_id, message, is_read, created_at")
          .in("conversation_id", conversationIds)
          .order("created_at", { ascending: false })
      : Promise.resolve({ data: [] }),
  ]);

  const profileById = new Map(((profiles as any[]) ?? []).map((profile) => [profile.id, profile]));
  const lastMessageByConversation = new Map<string, BackendMessage>();
  const unreadByConversation = new Map<string, number>();

  for (const message of ((messages as BackendMessage[]) ?? [])) {
    if (!lastMessageByConversation.has(message.conversation_id)) {
      lastMessageByConversation.set(message.conversation_id, message);
    }
    if (message.receiver_id === user.id && !message.is_read) {
      unreadByConversation.set(
        message.conversation_id,
        (unreadByConversation.get(message.conversation_id) ?? 0) + 1
      );
    }
  }

  const rooms = rows
    .map((conversation) => {
      const otherUserId = conversation.user1_id === user.id ? conversation.user2_id : conversation.user1_id;
      return {
        id: conversation.id,
        type: "direct" as const,
        name: profileById.get(otherUserId)?.full_name || profileById.get(otherUserId)?.username || "Player",
        match_id: null,
        created_at: conversation.created_at,
        other_user_id: otherUserId,
        other_user: profileById.get(otherUserId) || null,
        last_message: lastMessageByConversation.get(conversation.id) || null,
        unread_count: unreadByConversation.get(conversation.id) || 0,
      };
    })
    .sort((a, b) => {
      const aTime = a.last_message?.created_at || a.created_at;
      const bTime = b.last_message?.created_at || b.created_at;
      return new Date(bTime).getTime() - new Date(aTime).getTime();
    });

  return { data: rooms as ChatRoom[], error: null };
}

export async function getRoomMessages(roomId: string) {
  const { data, error } = await getSupabaseMessages(roomId);
  const mapped = (data ?? []).map((message) => ({
    id: message.id,
    room_id: message.conversation_id,
    sender_id: message.sender_id,
    content: message.message,
    created_at: message.created_at,
  }));
  return { data: mapped, error };
}

export async function sendRoomMessage(roomId: string, content: string) {
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { data: null, error: authError ?? new Error("You must be logged in") };
  }

  return { data: null, error: new Error("Use sendDirectMessage with a receiver for backend chat rooms.") };
}

export async function getOrCreateSupabaseConversation(user1Id: string, user2Id: string) {
  const { data: existing, error: existingError } = await supabase
    .from("conversations")
    .select("*")
    .or(
      `and(user1_id.eq.${user1Id},user2_id.eq.${user2Id}),and(user1_id.eq.${user2Id},user2_id.eq.${user1Id})`
    )
    .maybeSingle();

  if (existingError) return { data: null, error: existingError };
  if (existing) return { data: existing as BackendConversation, error: null };

  const { data, error } = await supabase
    .from("conversations")
    .insert({ user1_id: user1Id, user2_id: user2Id })
    .select("*")
    .single();

  return { data: data as BackendConversation | null, error };
}

export async function getSupabaseMessages(conversationId: string) {
  return supabase
    .from("messages")
    .select("id, conversation_id, sender_id, receiver_id, message, is_read, created_at")
    .eq("conversation_id", conversationId)
    .order("created_at", { ascending: true });
}

export async function markConversationRead(conversationId: string, userId: string) {
  return supabase
    .from("messages")
    .update({ is_read: true })
    .eq("conversation_id", conversationId)
    .eq("receiver_id", userId)
    .eq("is_read", false);
}
