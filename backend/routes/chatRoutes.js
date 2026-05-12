const express = require("express");
const { getSupabase } = require("../config/supabase");

const router = express.Router();

function isUuid(value) {
  return typeof value === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

function validateUserPair(user1Id, user2Id) {
  if (!isUuid(user1Id) || !isUuid(user2Id)) {
    return "user1_id and user2_id must be valid UUIDs";
  }

  if (user1Id === user2Id) {
    return "A user cannot create a conversation with themselves";
  }

  return null;
}

// POST /api/conversations/create
// Creates a direct conversation, or returns the existing one if both users already have a room.
router.post("/conversations/create", async (req, res) => {
  try {
    const { user1_id, user2_id } = req.body;
    const supabase = getSupabase();
    const validationError = validateUserPair(user1_id, user2_id);

    if (validationError) {
      return res.status(400).json({ error: validationError });
    }

    const { data: existing, error: existingError } = await supabase
      .from("conversations")
      .select("*")
      .or(
        `and(user1_id.eq.${user1_id},user2_id.eq.${user2_id}),and(user1_id.eq.${user2_id},user2_id.eq.${user1_id})`
      )
      .maybeSingle();

    if (existingError) {
      return res.status(500).json({ error: existingError.message });
    }

    if (existing) {
      return res.json({ conversation: existing, existed: true });
    }

    const { data, error } = await supabase
      .from("conversations")
      .insert({ user1_id, user2_id })
      .select("*")
      .single();

    if (error) {
      return res.status(500).json({ error: error.message });
    }

    return res.status(201).json({ conversation: data, existed: false });
  } catch (error) {
    return res.status(500).json({ error: "Failed to create conversation" });
  }
});

// GET /api/conversations/:userId
// Returns all direct conversations for one user.
router.get("/conversations/:userId", async (req, res) => {
  try {
    const { userId } = req.params;
    const supabase = getSupabase();

    if (!isUuid(userId)) {
      return res.status(400).json({ error: "userId must be a valid UUID" });
    }

    const { data, error } = await supabase
      .from("conversations")
      .select("*")
      .or(`user1_id.eq.${userId},user2_id.eq.${userId}`)
      .order("created_at", { ascending: false });

    if (error) {
      return res.status(500).json({ error: error.message });
    }

    return res.json({ conversations: data || [] });
  } catch (error) {
    return res.status(500).json({ error: "Failed to load conversations" });
  }
});

// GET /api/users/search?userId=AUTH_USER_ID&q=search
// Searches player profiles so users can start chats.
router.get("/users/search", async (req, res) => {
  try {
    const { userId, q = "" } = req.query;
    const supabase = getSupabase();

    if (!isUuid(userId)) {
      return res.status(400).json({ error: "userId must be a valid UUID" });
    }

    let query = supabase
      .from("profiles")
      .select("id, full_name, username, avatar_url, city, favorite_sport, skill_level")
      .neq("id", userId)
      .order("full_name", { ascending: true })
      .limit(50);

    if (String(q).trim()) {
      query = query.or(
        `full_name.ilike.%${String(q).trim()}%,username.ilike.%${String(q).trim()}%,city.ilike.%${String(q).trim()}%`
      );
    }

    const { data, error } = await query;

    if (error) {
      return res.status(500).json({ error: error.message });
    }

    return res.json({ users: data || [] });
  } catch (error) {
    return res.status(500).json({ error: "Failed to search users" });
  }
});

// GET /api/inbox/:userId
// Returns conversations with other user profile, last message, and unread count.
router.get("/inbox/:userId", async (req, res) => {
  try {
    const { userId } = req.params;
    const supabase = getSupabase();

    if (!isUuid(userId)) {
      return res.status(400).json({ error: "userId must be a valid UUID" });
    }

    const { data: conversations, error: conversationError } = await supabase
      .from("conversations")
      .select("*")
      .or(`user1_id.eq.${userId},user2_id.eq.${userId}`)
      .order("created_at", { ascending: false });

    if (conversationError) {
      return res.status(500).json({ error: conversationError.message });
    }

    const conversationRows = conversations || [];
    const conversationIds = conversationRows.map((conversation) => conversation.id);
    const otherUserIds = conversationRows.map((conversation) =>
      conversation.user1_id === userId ? conversation.user2_id : conversation.user1_id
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

    const profileById = new Map((profiles || []).map((profile) => [profile.id, profile]));
    const lastMessageByConversation = new Map();
    const unreadByConversation = new Map();

    for (const message of messages || []) {
      if (!lastMessageByConversation.has(message.conversation_id)) {
        lastMessageByConversation.set(message.conversation_id, message);
      }

      if (message.receiver_id === userId && !message.is_read) {
        unreadByConversation.set(
          message.conversation_id,
          (unreadByConversation.get(message.conversation_id) || 0) + 1
        );
      }
    }

    const inbox = conversationRows
      .map((conversation) => {
        const otherUserId = conversation.user1_id === userId ? conversation.user2_id : conversation.user1_id;
        return {
          ...conversation,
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

    return res.json({ inbox });
  } catch (error) {
    return res.status(500).json({ error: "Failed to load inbox" });
  }
});

// GET /api/messages/:conversationId
// Returns chat history for one conversation.
router.get("/messages/:conversationId", async (req, res) => {
  try {
    const { conversationId } = req.params;
    const supabase = getSupabase();

    if (!isUuid(conversationId)) {
      return res.status(400).json({ error: "conversationId must be a valid UUID" });
    }

    const { data, error } = await supabase
      .from("messages")
      .select("*")
      .eq("conversation_id", conversationId)
      .order("created_at", { ascending: true });

    if (error) {
      return res.status(500).json({ error: error.message });
    }

    return res.json({ messages: data || [] });
  } catch (error) {
    return res.status(500).json({ error: "Failed to load messages" });
  }
});

module.exports = router;
