# React Native Socket.IO Chat Example

Install client package in the Expo app:

```bash
npm install socket.io-client
```

Example usage:

```ts
import { io } from "socket.io-client";

const API_URL = "http://localhost:4000";

const socket = io(API_URL, {
  transports: ["websocket"],
});

export function connectChat(userId: string, conversationId: string) {
  socket.on("connect", () => {
    console.log("Connected:", socket.id);

    socket.emit("join_user", userId);
    socket.emit("join_conversation", conversationId);
  });

  socket.on("receive_message", (message) => {
    console.log("New message:", message);
  });

  socket.on("new_message_notification", (notification) => {
    console.log("Notification:", notification);
  });

  socket.on("typing", (payload) => {
    console.log("Typing:", payload);
  });

  socket.on("messages_read", (payload) => {
    console.log("Read:", payload);
  });

  socket.on("chat_error", (payload) => {
    console.warn("Chat error:", payload.error);
  });
}

export function sendMessage(params: {
  conversationId: string;
  senderId: string;
  receiverId: string;
  message: string;
}) {
  socket.emit("send_message", {
    conversation_id: params.conversationId,
    sender_id: params.senderId,
    receiver_id: params.receiverId,
    message: params.message,
  });
}

export function sendTyping(conversationId: string, userId: string, isTyping: boolean) {
  socket.emit("typing", {
    conversation_id: conversationId,
    user_id: userId,
    is_typing: isTyping,
  });
}

export function markConversationRead(conversationId: string, userId: string) {
  socket.emit("mark_read", {
    conversation_id: conversationId,
    user_id: userId,
  });
}
```

REST examples:

```ts
await fetch(`${API_URL}/api/conversations/create`, {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ user1_id: userA, user2_id: userB }),
});

await fetch(`${API_URL}/api/conversations/${userId}`);

await fetch(`${API_URL}/api/messages/${conversationId}`);
```
