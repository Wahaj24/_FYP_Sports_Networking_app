import { apiFetch } from "./api";

export type AiChatMessage = {
  id: string;
  role: "user" | "assistant";
  content: string;
};

export type AiStatus = {
  connected: boolean;
  provider: string;
  model?: string;
};

export async function sendAiChat(messages: AiChatMessage[]) {
  return apiFetch<{ reply: string; provider: string; model: string }>("/api/ai/chat", {
    method: "POST",
    body: JSON.stringify({
      messages: messages.map(({ role, content }) => ({ role, content })),
    }),
  });
}

export async function getAiStatus() {
  return apiFetch<AiStatus>("/api/ai/status");
}
