import { io, Socket } from "socket.io-client";
import { API_URL } from "./api";

let socket: Socket | null = null;

export function getChatSocket() {
  if (!socket) {
    socket = io(API_URL, {
      transports: ["websocket"],
      autoConnect: false,
    });
  }

  return socket;
}

export function connectChatSocket() {
  const activeSocket = getChatSocket();
  if (!activeSocket.connected) {
    activeSocket.connect();
  }
  return activeSocket;
}

export function disconnectChatSocket() {
  if (socket?.connected) {
    socket.disconnect();
  }
}
