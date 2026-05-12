const { getSupabase } = require("../config/supabase");

function isValidMessagePayload(payload) {
  return (
    payload &&
    payload.conversation_id &&
    payload.sender_id &&
    payload.receiver_id &&
    typeof payload.message === "string" &&
    payload.message.trim().length > 0
  );
}

function registerChatSocket(io) {
  io.on("connection", (socket) => {
    console.log("Socket connected:", socket.id);

    // Personal room, used for notifications.
    // Example room name: user:USER_UUID
    socket.on("join_user", (userId) => {
      if (!userId) {
        socket.emit("chat_error", { error: "userId is required" });
        return;
      }

      socket.join(`user:${userId}`);
      socket.emit("joined_user", { userId });
    });

    // Conversation room, used for realtime message updates.
    // Example room name: conversation:CONVERSATION_UUID
    socket.on("join_conversation", (conversationId) => {
      if (!conversationId) {
        socket.emit("chat_error", { error: "conversationId is required" });
        return;
      }

      socket.join(`conversation:${conversationId}`);
      socket.emit("joined_conversation", { conversationId });
    });

    // Save message in Supabase, then broadcast it to the conversation.
    socket.on("send_message", async (payload) => {
      try {
        if (!isValidMessagePayload(payload)) {
          socket.emit("chat_error", {
            error: "conversation_id, sender_id, receiver_id, and message are required",
          });
          return;
        }

        const messageText = payload.message.trim();
        const supabase = getSupabase();

        const { data, error } = await supabase
          .from("messages")
          .insert({
            conversation_id: payload.conversation_id,
            sender_id: payload.sender_id,
            receiver_id: payload.receiver_id,
            message: messageText,
            is_read: false,
          })
          .select("*")
          .single();

        if (error) {
          socket.emit("chat_error", { error: error.message });
          return;
        }

        io.to(`conversation:${payload.conversation_id}`).emit("receive_message", data);

        const { data: senderProfile } = await supabase
          .from("profiles")
          .select("id, full_name, username, avatar_url")
          .eq("id", payload.sender_id)
          .maybeSingle();

        io.to(`user:${payload.receiver_id}`).emit("new_message_notification", {
          conversation_id: payload.conversation_id,
          sender_id: payload.sender_id,
          receiver_id: payload.receiver_id,
          message: data,
          sender: senderProfile,
        });
      } catch (error) {
        socket.emit("chat_error", { error: "Failed to send message" });
      }
    });

    // Typing indicator goes to everyone else in the conversation.
    socket.on("typing", (payload) => {
      if (!payload || !payload.conversation_id || !payload.user_id) {
        socket.emit("chat_error", { error: "conversation_id and user_id are required" });
        return;
      }

      socket.to(`conversation:${payload.conversation_id}`).emit("typing", {
        conversation_id: payload.conversation_id,
        user_id: payload.user_id,
        is_typing: Boolean(payload.is_typing),
      });
    });

    // Mark all received messages in a conversation as read.
    socket.on("mark_read", async (payload) => {
      try {
        if (!payload || !payload.conversation_id || !payload.user_id) {
          socket.emit("chat_error", { error: "conversation_id and user_id are required" });
          return;
        }
        const supabase = getSupabase();

        const { error } = await supabase
          .from("messages")
          .update({ is_read: true })
          .eq("conversation_id", payload.conversation_id)
          .eq("receiver_id", payload.user_id)
          .eq("is_read", false);

        if (error) {
          socket.emit("chat_error", { error: error.message });
          return;
        }

        io.to(`conversation:${payload.conversation_id}`).emit("messages_read", {
          conversation_id: payload.conversation_id,
          user_id: payload.user_id,
        });
      } catch (error) {
        socket.emit("chat_error", { error: "Failed to mark messages as read" });
      }
    });

    socket.on("disconnect", () => {
      console.log("Socket disconnected:", socket.id);
    });
  });
}

module.exports = registerChatSocket;
