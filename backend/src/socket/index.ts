import type { Server as HttpServer } from "http";
import { Server } from "socket.io";
import { env } from "../config/env";
import { getSupabase, getSupabaseAdmin } from "../config/supabase";

export function createSocketServer(httpServer: HttpServer) {
  const io = new Server(httpServer, {
    cors: {
      origin: env.CORS_ORIGIN || "*",
      methods: ["GET", "POST"],
    },
  });

  io.use(async (socket, next) => {
    const token =
      typeof socket.handshake.auth.token === "string"
        ? socket.handshake.auth.token
        : undefined;

    if (!token) return next(new Error("Missing auth token"));

    try {
      const { data, error } = await getSupabase().auth.getUser(token);
      if (error || !data.user) return next(new Error("Invalid auth token"));
      socket.data.userId = data.user.id;
      return next();
    } catch (error) {
      return next(error as Error);
    }
  });

  async function canAccessConversation(conversationId: string, userId: string) {
    const { data } = await getSupabaseAdmin()
      .from("chat_room_members")
      .select("id")
      .eq("room_id", conversationId)
      .eq("user_id", userId)
      .maybeSingle();

    return Boolean(data);
  }

  io.on("connection", (socket) => {
    socket.on("join_conversation", async (conversationId: string) => {
      if (!(await canAccessConversation(conversationId, socket.data.userId))) {
        socket.emit("socket_error", { error: "You are not a member of this conversation" });
        return;
      }

      socket.join(`conversation:${conversationId}`);
    });

    socket.on("leave_conversation", (conversationId: string) => {
      socket.leave(`conversation:${conversationId}`);
    });

    socket.on("send_message", async (payload) => {
      if (!(await canAccessConversation(payload.conversationId, socket.data.userId))) {
        socket.emit("socket_error", { error: "You are not a member of this conversation" });
        return;
      }

      io.to(`conversation:${payload.conversationId}`).emit("message_received", payload);
    });

    socket.on("typing_start", async (payload) => {
      if (!(await canAccessConversation(payload.conversationId, socket.data.userId))) return;
      socket.to(`conversation:${payload.conversationId}`).emit("typing_start", payload);
    });

    socket.on("typing_stop", async (payload) => {
      if (!(await canAccessConversation(payload.conversationId, socket.data.userId))) return;
      socket.to(`conversation:${payload.conversationId}`).emit("typing_stop", payload);
    });

    socket.on("mark_read", async (payload) => {
      if (!(await canAccessConversation(payload.conversationId, socket.data.userId))) return;
      socket.to(`conversation:${payload.conversationId}`).emit("message_read", payload);
    });
  });

  return io;
}
