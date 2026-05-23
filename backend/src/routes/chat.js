import express from "express";
import { asyncHandler, sendData, sendError } from "../utils/http.js";

const router = express.Router();

async function getOrCreateConversation(supabase, user1Id, user2Id) {
  const { data: existing, error: existingError } = await supabase
    .from("conversations")
    .select("*")
    .or(
      `and(user1_id.eq.${user1Id},user2_id.eq.${user2Id}),and(user1_id.eq.${user2Id},user2_id.eq.${user1Id})`
    )
    .maybeSingle();

  if (existingError) return { data: null, error: existingError };
  if (existing) return { data: existing, error: null };

  const { data, error } = await supabase
    .from("conversations")
    .insert({ user1_id: user1Id, user2_id: user2Id })
    .select("*")
    .single();

  return { data, error };
}

router.get(
  "/chat/users",
  asyncHandler(async (req, res) => {
    const search = String(req.query.search || "").trim();

    let query = req.supabase
      .from("profiles")
      .select("id, full_name, username, avatar_url, city, favorite_sport, skill_level")
      .neq("id", req.user.id)
      .order("full_name", { ascending: true })
      .limit(100);

    if (search) {
      query = query.or(
        `full_name.ilike.%${search}%,username.ilike.%${search}%,city.ilike.%${search}%`
      );
    }

    const { data, error } = await query;
    if (error) {
      return sendError(res, 500, "Failed to fetch users", error);
    }

    return sendData(res, data || []);
  })
);

router.get(
  "/chat/direct/:otherUserId",
  asyncHandler(async (req, res) => {
    const { data: conversation, error: conversationError } = await getOrCreateConversation(
      req.supabase,
      req.user.id,
      req.params.otherUserId
    );

    if (conversationError || !conversation) {
      return sendError(res, 404, "Conversation not found", conversationError);
    }

    const { data, error } = await req.supabase
      .from("messages")
      .select(
        "id, conversation_id, sender_id, receiver_id, message, is_read, is_delivered, delivered_at, read_at, created_at"
      )
      .eq("conversation_id", conversation.id)
      .order("created_at", { ascending: true });

    if (error) {
      return sendError(res, 500, "Failed to fetch messages", error);
    }

    const mapped = (data || []).map((message) => ({
      ...message,
      content: message.message,
    }));

    return sendData(res, mapped);
  })
);

router.post(
  "/chat/direct/:otherUserId",
  asyncHandler(async (req, res) => {
    const content = String(req.body?.content || "").trim();
    if (!content) {
      return sendError(res, 400, "Message content is required");
    }

    const { data: conversation, error: conversationError } = await getOrCreateConversation(
      req.supabase,
      req.user.id,
      req.params.otherUserId
    );

    if (conversationError || !conversation) {
      return sendError(res, 404, "Conversation not found", conversationError);
    }

    const { data, error } = await req.supabase
      .from("messages")
      .insert({
        conversation_id: conversation.id,
        sender_id: req.user.id,
        receiver_id: req.params.otherUserId,
        message: content,
        is_read: false,
      })
      .select("*")
      .single();

    if (error) {
      return sendError(res, 500, "Failed to send message", error);
    }

    return sendData(res, data, 201);
  })
);

router.get(
  "/chat/rooms",
  asyncHandler(async (req, res) => {
    const { data: conversations, error } = await req.supabase
      .from("conversations")
      .select("*")
      .or(`user1_id.eq.${req.user.id},user2_id.eq.${req.user.id}`)
      .order("created_at", { ascending: false });

    if (error) {
      return sendError(res, 500, "Failed to fetch conversations", error);
    }

    const rows = conversations || [];
    const conversationIds = rows.map((row) => row.id);
    const otherUserIds = rows.map((row) =>
      row.user1_id === req.user.id ? row.user2_id : row.user1_id
    );

    const [{ data: profiles }, { data: messages }] = await Promise.all([
      otherUserIds.length
        ? req.supabase
            .from("profiles")
            .select("id, full_name, username, avatar_url, city, favorite_sport")
            .in("id", otherUserIds)
        : Promise.resolve({ data: [] }),
      conversationIds.length
        ? req.supabase
            .from("messages")
            .select(
              "id, conversation_id, sender_id, receiver_id, message, is_read, is_delivered, delivered_at, read_at, created_at"
            )
            .in("conversation_id", conversationIds)
            .order("created_at", { ascending: false })
        : Promise.resolve({ data: [] }),
    ]);

    const profileById = new Map((profiles || []).map((profile) => [profile.id, profile]));
    const lastMessageByConversation = new Map();
    const unreadByConversation = new Map();

    (messages || []).forEach((message) => {
      if (!lastMessageByConversation.has(message.conversation_id)) {
        lastMessageByConversation.set(message.conversation_id, message);
      }
      if (message.receiver_id === req.user.id && !message.is_read) {
        unreadByConversation.set(
          message.conversation_id,
          (unreadByConversation.get(message.conversation_id) || 0) + 1
        );
      }
    });

    const directRooms = rows
      .map((conversation) => {
        const otherUserId =
          conversation.user1_id === req.user.id
            ? conversation.user2_id
            : conversation.user1_id;
        const profile = profileById.get(otherUserId) || null;

        return {
          id: conversation.id,
          type: "direct",
          name: profile?.full_name || profile?.username || "Player",
          match_id: null,
          created_at: conversation.created_at,
          other_user_id: otherUserId,
          other_user: profile,
          last_message: lastMessageByConversation.get(conversation.id) || null,
          unread_count: unreadByConversation.get(conversation.id) || 0,
        };
      });

    const { data: memberships } = await req.supabase
      .from("chat_room_members")
      .select("room_id")
      .eq("user_id", req.user.id);

    const groupRoomIds = (memberships || []).map((member) => member.room_id);
    const [{ data: groupRooms }, { data: groupMessages }] = await Promise.all([
      groupRoomIds.length
        ? req.supabase
            .from("chat_rooms")
            .select("id, type, name, match_id, created_at")
            .in("id", groupRoomIds)
        : Promise.resolve({ data: [] }),
      groupRoomIds.length
        ? req.supabase
            .from("chat_messages")
            .select("id, room_id, sender_id, content, created_at")
            .in("room_id", groupRoomIds)
            .order("created_at", { ascending: false })
        : Promise.resolve({ data: [] }),
    ]);

    const lastMessageByRoom = new Map();
    (groupMessages || []).forEach((message) => {
      if (!lastMessageByRoom.has(message.room_id)) {
        lastMessageByRoom.set(message.room_id, message);
      }
    });

    const groupChatRooms = (groupRooms || []).map((room) => {
      const lastMessage = lastMessageByRoom.get(room.id);
      return {
        ...room,
        type: "group",
        last_message: lastMessage
          ? {
              message: lastMessage.content,
              sender_id: lastMessage.sender_id,
              created_at: lastMessage.created_at,
              is_read: true,
            }
          : null,
        unread_count: 0,
      };
    });

    const rooms = [...directRooms, ...groupChatRooms].sort((a, b) => {
      const aTime = a.last_message?.created_at || a.created_at;
      const bTime = b.last_message?.created_at || b.created_at;
      return new Date(bTime).getTime() - new Date(aTime).getTime();
    });

    return sendData(res, rooms);
  })
);

router.get(
  "/chat/rooms/:roomId/messages",
  asyncHandler(async (req, res) => {
    const roomId = req.params.roomId;

    const { data: chatRoom } = await req.supabase
      .from("chat_rooms")
      .select("id")
      .eq("id", roomId)
      .maybeSingle();

    if (chatRoom) {
      const { data, error } = await req.supabase
        .from("chat_messages")
        .select("id, room_id, sender_id, content, created_at")
        .eq("room_id", roomId)
        .order("created_at", { ascending: true });

      if (error) {
        return sendError(res, 500, "Failed to fetch chat messages", error);
      }

      return sendData(res, data || []);
    }

    const { data, error } = await req.supabase
      .from("messages")
      .select(
        "id, conversation_id, sender_id, receiver_id, message, is_read, is_delivered, delivered_at, read_at, created_at"
      )
      .eq("conversation_id", roomId)
      .order("created_at", { ascending: true });

    if (error) {
      return sendError(res, 500, "Failed to fetch direct messages", error);
    }

    const mapped = (data || []).map((message) => ({
      id: message.id,
      room_id: message.conversation_id,
      sender_id: message.sender_id,
      content: message.message,
      created_at: message.created_at,
    }));

    return sendData(res, mapped);
  })
);

router.post(
  "/chat/rooms/:roomId/messages",
  asyncHandler(async (req, res) => {
    const content = String(req.body?.content || "").trim();
    if (!content) {
      return sendError(res, 400, "Message content is required");
    }

    const { data, error } = await req.supabase
      .from("chat_messages")
      .insert({
        room_id: req.params.roomId,
        sender_id: req.user.id,
        content,
      })
      .select("*")
      .single();

    if (error) {
      return sendError(res, 500, "Failed to send message", error);
    }

    return sendData(res, data, 201);
  })
);

router.post(
  "/chat/conversations/:conversationId/read",
  asyncHandler(async (req, res) => {
    const { error } = await req.supabase
      .from("messages")
      .update({
        is_read: true,
        read_at: new Date().toISOString(),
      })
      .eq("conversation_id", req.params.conversationId)
      .eq("receiver_id", req.user.id)
      .eq("is_read", false);

    if (error) {
      return sendError(res, 500, "Failed to mark conversation read", error);
    }

    return sendData(res, { updated: true });
  })
);

router.post(
  "/chat/messages/:messageId/delivered",
  asyncHandler(async (req, res) => {
    const { data, error } = await req.supabase
      .from("messages")
      .update({
        is_delivered: true,
        delivered_at: new Date().toISOString(),
      })
      .eq("id", req.params.messageId)
      .eq("is_delivered", false)
      .select("id, is_delivered")
      .single();

    if (error) {
      return sendError(res, 500, "Failed to mark message delivered", error);
    }

    return sendData(res, data);
  })
);

router.post(
  "/chat/messages/:messageId/seen",
  asyncHandler(async (req, res) => {
    const { data, error } = await req.supabase
      .from("messages")
      .update({
        is_read: true,
        read_at: new Date().toISOString(),
      })
      .eq("id", req.params.messageId)
      .eq("is_read", false)
      .select("id, is_read")
      .single();

    if (error) {
      return sendError(res, 500, "Failed to mark message seen", error);
    }

    return sendData(res, data);
  })
);

export default router;
