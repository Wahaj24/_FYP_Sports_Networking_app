import { supabase } from "@/utils/supabase";
import { apiRequest } from "@/services/apiClient";

export type ChatMessage = {
  id: string;
  sender_id: string;
  receiver_id: string;
  content?: string;
  message?: string;
  conversation_id?: string;
  is_read?: boolean;
  is_delivered?: boolean;
  delivered_at?: string | null;
  read_at?: string | null;
  created_at: string;
  is_deleted?: boolean;
  deleted_at?: string | null;
  status?: "sending" | "sent" | "delivered" | "seen";
};

export type BackendConversation = {
  id: string;
  user1_id: string;
  user2_id: string;
  created_at: string;
};

export function getOtherConversationParticipant(
  conversation: Pick<BackendConversation, "user1_id" | "user2_id">,
  currentUserId: string
) {
  if (conversation.user1_id === currentUserId) {
    return conversation.user2_id;
  }

  if (conversation.user2_id === currentUserId) {
    return conversation.user1_id;
  }

  return null;
}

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
  role?: string | null;
};

export type BackendMessage = {
  id: string;
  conversation_id: string;
  sender_id: string;
  receiver_id: string;
  message: string;
  is_read: boolean;
  is_delivered: boolean;
  delivered_at: string | null;
  read_at: string | null;
  created_at: string;
  is_deleted?: boolean;
  deleted_at?: string | null;
};

export type ChatClearState = {
  id: string;
  chat_id: string;
  user_id: string;
  cleared_at: string;
  created_at?: string;
};

type ChatRoomListItem = ChatRoom & {
  other_user_id?: string;
  other_user?: SearchUser | null;
  last_message?: BackendMessage | null;
  unread_count?: number;
};

function getFriendlyChatError(error: unknown, fallback: string) {
  if (error instanceof Error && error.message) {
    return error.message;
  }
  return fallback;
}

/**
 * Returns true if the Supabase/Postgres error indicates the table doesn't exist.
 * Covers both the Postgres error code 42P01 (undefined_table) and
 * PostgREST PGRST205 (schema cache miss for a missing relation).
 */
function isMissingTableError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const code = (error as any).code as string | undefined;
  return code === "42P01" || code === "PGRST205";
}

async function getAuthenticatedUserOrThrow() {
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) {
    throw error ?? new Error("You must be logged in");
  }

  return user;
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
    .select("id, full_name, username, avatar_url, city, favorite_sport, skill_level, role")
    .neq("id", user.id)
    .order("full_name", { ascending: true })
    .limit(1000);

  const [{ data, error }, { data: blockedData }] = await Promise.all([
    query,
    supabase
      .from("blocked_users")
      .select("blocker_id, blocked_id")
      .or(`blocker_id.eq.${user.id},blocked_id.eq.${user.id}`),
  ]);
  if (error) return { data: [], error };

  const blockedIds = new Set(
    ((blockedData as { blocker_id: string; blocked_id: string }[] | null) ?? []).map((row) =>
      row.blocker_id === user.id ? row.blocked_id : row.blocker_id
    )
  );

  const users = ((data as SearchUser[]) ?? []).filter((profile) => {
    const role = profile.role?.toLowerCase();
    return role !== "vendor" && role !== "admin" && !blockedIds.has(profile.id);
  });
  const term = search.trim().toLowerCase();
  if (!term) return { data: users, error: null };

  return {
    data: users.filter((profile) =>
      [profile.full_name, profile.username, profile.city, profile.favorite_sport]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(term))
    ),
    error: null,
  };
}

export async function getDirectMessages(otherUserId: string) {
  let user;
  try {
    user = await getAuthenticatedUserOrThrow();
  } catch (error) {
    return { data: null, error: error as Error };
  }

  if (user.id === otherUserId) {
    return { data: null, error: new Error("You cannot chat with yourself.") };
  }

  const { data: conversation, error: conversationError } = await getOrCreateSupabaseConversation(user.id, otherUserId);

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

  if (user.id === otherUserId) {
    return { data: null, error: new Error("You cannot chat with yourself.") };
  }

  const { data: blockedData, error: blockedError } = await supabase
    .from("blocked_users")
    .select("id")
    .or(`and(blocker_id.eq.${user.id},blocked_id.eq.${otherUserId}),and(blocker_id.eq.${otherUserId},blocked_id.eq.${user.id})`)
    .limit(1);

  if (blockedError) {
    return { data: null, error: blockedError };
  }

  if ((blockedData ?? []).length > 0) {
    return { data: null, error: new Error("You cannot send messages to this user.") };
  }

  const { data: conversation, error: conversationError } = await getOrCreateSupabaseConversation(user.id, otherUserId);

  if (conversationError || !conversation) {
    return { data: null, error: conversationError ?? new Error("Conversation not found") };
  }

  // Check allow_messages setting
  const { data: settings } = await supabase
    .from("user_settings")
    .select("allow_messages")
    .eq("user_id", otherUserId)
    .maybeSingle();

  if (settings && settings.allow_messages === false) {
    return { data: null, error: new Error("This user does not accept direct messages") };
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
  last_message?: {
    message: string;
    sender_id: string;
    created_at: string;
    is_read: boolean;
  } | null;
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

  const [{ data: profiles }, { data: messages }, { data: clearStates }, { data: blockedData }] = await Promise.all([
    otherUserIds.length
      ? supabase
        .from("profiles")
        .select("id, full_name, username, avatar_url, city, favorite_sport")
        .in("id", otherUserIds)
      : Promise.resolve({ data: [] }),
    conversationIds.length
      ? supabase
        .from("messages")
        .select("id, conversation_id, sender_id, receiver_id, message, is_read, is_delivered, delivered_at, read_at, created_at, is_deleted, deleted_at")
        .in("conversation_id", conversationIds)
        .order("created_at", { ascending: false })
        .then((res) => {
          if (res.error && ((res.error as any).code === "PGRST204" || (res.error as any).code === "42703")) {
            return supabase
              .from("messages")
              .select("id, conversation_id, sender_id, receiver_id, message, is_read, is_delivered, delivered_at, read_at, created_at")
              .in("conversation_id", conversationIds)
              .order("created_at", { ascending: false });
          }
          return res;
        })
      : Promise.resolve({ data: [] }),
    conversationIds.length
      ? supabase
        .from("chat_clears")
        .select("id, chat_id, user_id, cleared_at, created_at")
        .eq("user_id", user.id)
        .in("chat_id", conversationIds)
        .then((res) => {
          if (res.error && (res.error as any).code === "PGRST205") {
            return { data: [], error: null };
          }
          return res;
        })
      : Promise.resolve({ data: [] }),
    supabase
      .from("blocked_users")
      .select("blocker_id, blocked_id")
      .or(`blocker_id.eq.${user.id},blocked_id.eq.${user.id}`),
  ]);

  const profileById = new Map(((profiles as any[]) ?? []).map((profile) => [profile.id, profile]));
  const lastMessageByConversation = new Map<string, BackendMessage>();
  const unreadByConversation = new Map<string, number>();
  const clearStateByConversation = new Map(
    ((clearStates as ChatClearState[]) ?? []).map((state) => [state.chat_id, state])
  );
  const blockedIds = new Set(
    ((blockedData as { blocker_id: string; blocked_id: string }[] | null) ?? []).map((row) =>
      row.blocker_id === user.id ? row.blocked_id : row.blocker_id
    )
  );

  for (const message of ((messages as BackendMessage[]) ?? [])) {
    const clearedAt = clearStateByConversation.get(message.conversation_id)?.cleared_at;
    if (clearedAt && new Date(message.created_at).getTime() <= new Date(clearedAt).getTime()) {
      continue;
    }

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

  const directRooms = rows
    .map((conversation) => {
      const otherUserId = conversation.user1_id === user.id ? conversation.user2_id : conversation.user1_id;
      const isBlocked = blockedIds.has(otherUserId);
      const lastMessage = lastMessageByConversation.get(conversation.id) || null;
      const clearState = clearStateByConversation.get(conversation.id);
      const isHiddenByClear = !shouldShowChatInInbox(
        { created_at: conversation.created_at, last_message: lastMessage },
        clearState
      );

      return {
        id: conversation.id,
        type: "direct" as const,
        name: profileById.get(otherUserId)?.full_name || profileById.get(otherUserId)?.username || "Player",
        match_id: null,
        created_at: conversation.created_at,
        other_user_id: otherUserId,
        other_user: profileById.get(otherUserId) || null,
        last_message: lastMessage,
        unread_count: unreadByConversation.get(conversation.id) || 0,
        hidden_by_clear: isHiddenByClear,
        hidden_by_block: isBlocked,
      };
    })
    .filter((room: any) => !room.hidden_by_clear && !room.hidden_by_block)
    .sort((a, b) => {
      const aTime = a.last_message?.created_at || a.created_at;
      const bTime = b.last_message?.created_at || b.created_at;
      return new Date(bTime).getTime() - new Date(aTime).getTime();
    });

  return { data: directRooms as ChatRoomListItem[], error: null };
}

export async function getRoomMessages(roomId: string) {
  const apiResponse = await apiRequest<RoomMessage[]>(
    `/api/chat/rooms/${encodeURIComponent(roomId)}/messages`,
    { method: "GET" }
  );
  if (apiResponse) {
    return { data: apiResponse.data ?? [], error: apiResponse.error };
  }

  const { data: chatRoom } = await supabase
    .from("chat_rooms")
    .select("id")
    .eq("id", roomId)
    .maybeSingle();

  if (chatRoom) {
    return supabase
      .from("chat_messages")
      .select("id, room_id, sender_id, content, created_at")
      .eq("room_id", roomId)
      .order("created_at", { ascending: true });
  }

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
  const apiResponse = await apiRequest<RoomMessage>(
    `/api/chat/rooms/${encodeURIComponent(roomId)}/messages`,
    {
      method: "POST",
      body: JSON.stringify({ content }),
    }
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

  const { data: chatRoom } = await supabase
    .from("chat_rooms")
    .select("id")
    .eq("id", roomId)
    .maybeSingle();

  if (chatRoom) {
    return supabase
      .from("chat_messages")
      .insert({
        room_id: roomId,
        sender_id: user.id,
        content: content,
      })
      .select("*")
      .single();
  }

  return { data: null, error: new Error("Chat room not found") };
}

export async function getOrCreateSupabaseConversation(user1Id: string, user2Id: string) {
  if (user1Id === user2Id) {
    return { data: null, error: new Error("You cannot chat with yourself.") };
  }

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
  const result = await supabase
    .from("messages")
    .select("id, conversation_id, sender_id, receiver_id, message, is_read, is_delivered, delivered_at, read_at, created_at, is_deleted, deleted_at")
    .eq("conversation_id", conversationId)
    .order("created_at", { ascending: true });

  if (result.error && ((result.error as any).code === "PGRST204" || (result.error as any).code === "42703")) {
    return supabase
      .from("messages")
      .select("id, conversation_id, sender_id, receiver_id, message, is_read, is_delivered, delivered_at, read_at, created_at")
      .eq("conversation_id", conversationId)
      .order("created_at", { ascending: true });
  }

  return result;
}

export async function markConversationRead(conversationId: string, userId: string) {
  return supabase
    .from("messages")
    .update({
      is_read: true,
      read_at: new Date().toISOString()
    })
    .eq("conversation_id", conversationId)
    .eq("receiver_id", userId)
    .eq("is_read", false);
}

export async function markMessageDelivered(messageId: string) {
  return supabase
    .from("messages")
    .update({
      is_delivered: true,
      delivered_at: new Date().toISOString()
    })
    .eq("id", messageId)
    .eq("is_delivered", false);
}

export async function markMessageSeen(messageId: string) {
  const apiResponse = await apiRequest<{ id: string; is_read: boolean }>(
    `/api/chat/messages/${encodeURIComponent(messageId)}/seen`,
    { method: "POST" }
  );
  if (apiResponse) {
    return { data: apiResponse.data, error: apiResponse.error };
  }

  return supabase
    .from("messages")
    .update({
      is_read: true,
      read_at: new Date().toISOString()
    })
    .eq("id", messageId)
    .eq("is_read", false);
}

export async function getChatClearState(chatId: string, userId?: string) {
  try {
    const currentUser = userId ? { id: userId } : await getAuthenticatedUserOrThrow();
    const { data, error } = await supabase
      .from("chat_clears")
      .select("id, chat_id, user_id, cleared_at, created_at")
      .eq("chat_id", chatId)
      .eq("user_id", currentUser.id)
      .maybeSingle();

    // If table doesn't exist yet, return null gracefully (no cleared state)
    if (error && isMissingTableError(error)) {
      return { data: null, error: null };
    }

    return { data: (data as ChatClearState | null) ?? null, error };
  } catch (error) {
    return { data: null, error: error as Error };
  }
}

export async function getMessagesAfterClearedAt(chatId: string, clearedAt?: string | null) {
  const { data, error } = await getSupabaseMessages(chatId);
  if (error) {
    return { data: null, error };
  }

  if (!clearedAt) {
    return { data, error: null };
  }

  const threshold = new Date(clearedAt).getTime();
  return {
    data: (data ?? []).filter((message) => new Date(message.created_at).getTime() > threshold),
    error: null,
  };
}

export function shouldShowChatInInbox(
  room: { created_at: string; last_message?: { created_at: string } | null },
  clearState?: ChatClearState | null
) {
  if (!clearState?.cleared_at) {
    return true;
  }

  const visibleActivityAt = room.last_message?.created_at || room.created_at;
  return new Date(visibleActivityAt).getTime() > new Date(clearState.cleared_at).getTime();
}

export async function softDeleteMessage(messageId: string) {
  try {
    const user = await getAuthenticatedUserOrThrow();
    let existingQuery = supabase
      .from("messages")
      .select("id, sender_id, is_deleted")
      .eq("id", messageId)
      .maybeSingle();

    let { data: existing, error: existingError } = await existingQuery as { data: any; error: any };

    if (existingError && ((existingError as any).code === "PGRST204" || (existingError as any).code === "42703")) {
      const fallbackQuery = await supabase
        .from("messages")
        .select("id, sender_id")
        .eq("id", messageId)
        .maybeSingle();
      existing = fallbackQuery.data;
      existingError = fallbackQuery.error;
    }

    if (existingError) {
      throw existingError;
    }

    if (!existing) {
      throw new Error("Message not found.");
    }

    if (existing.sender_id !== user.id) {
      throw new Error("You can only delete your own messages.");
    }

    let updatePayload: Record<string, any> = {
      message: "This message was deleted",
      is_deleted: true,
      deleted_at: new Date().toISOString(),
    };

    let updateResult = await supabase
      .from("messages")
      .update(updatePayload)
      .eq("id", messageId)
      .eq("sender_id", user.id)
      .select("id, conversation_id, sender_id, receiver_id, message, is_read, is_delivered, delivered_at, read_at, created_at, is_deleted, deleted_at")
      .maybeSingle();

    if (updateResult.error && ((updateResult.error as any).code === "PGRST204" || (updateResult.error as any).code === "42703")) {
      updateResult = await supabase
        .from("messages")
        .update({
          message: "This message was deleted",
        })
        .eq("id", messageId)
        .eq("sender_id", user.id)
        .select("id, conversation_id, sender_id, receiver_id, message, is_read, is_delivered, delivered_at, read_at, created_at")
        .maybeSingle();
    }

    if (updateResult.error) {
      throw updateResult.error;
    }

    return { data: updateResult.data as BackendMessage | null, error: null };
  } catch (error) {
    return { data: null, error: new Error(getFriendlyChatError(error, "Could not delete the message.")) };
  }
}

export async function deleteMessage(messageId: string) {
  return softDeleteMessage(messageId);
}

export async function clearChatForUser(chatId: string, userId?: string) {
  try {
    const currentUser = userId ? { id: userId } : await getAuthenticatedUserOrThrow();
    const clearedAt = new Date().toISOString();

    const { data, error } = await supabase
      .from("chat_clears")
      .upsert(
        {
          chat_id: chatId,
          user_id: currentUser.id,
          cleared_at: clearedAt,
        },
        { onConflict: "chat_id,user_id" }
      )
      .select("id, chat_id, user_id, cleared_at, created_at")
      .maybeSingle();

    if (error) {
      if (isMissingTableError(error)) {
        if (__DEV__) {
          console.error(
            "[clearChatForUser] chat_clears table is missing.",
            error
          );
        }
        throw new Error("Chat clearing is not available until database setup is completed.");
      }
      throw error;
    }

    return { data: data as ChatClearState | null, error: null };
  } catch (error) {
    return { data: null, error: new Error(getFriendlyChatError(error, "Could not clear the chat.")) };
  }
}

export async function hideConversationForUser(chatId: string, userId?: string) {
  return clearChatForUser(chatId, userId);
}

