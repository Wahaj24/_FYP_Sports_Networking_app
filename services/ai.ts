import { supabase } from "@/utils/supabase";

export type AiChatMessage = {
  id: string;
  role: "user" | "assistant";
  content: string;
};

export type AiStatus = {
  connected: boolean;
  provider: string;
  model: string;
};

export async function getAiStatus(): Promise<AiStatus> {
  // Edge functions are always "connected" if the URL is valid
  return { connected: true, provider: "supabase-edge", model: "gemini-1.5-flash" };
}

export async function sendAiChat(messages: AiChatMessage[], systemInstruction?: string) {
  const { data, error } = await supabase.functions.invoke('ai-assistant', {
    body: {
      action: 'chat',
      systemInstruction,
      messages: messages.map(m => ({ role: m.role, content: m.content }))
    }
  });

  if (error) throw error;
  
  return {
    reply: data.result,
    provider: 'google',
    model: 'gemini-1.5-flash'
  };
}

export async function generateAiExplanation(prompt: string, systemInstruction: string) {
  const { data, error } = await supabase.functions.invoke('ai-assistant', {
    body: {
      action: 'explain',
      prompt,
      systemInstruction
    }
  });

  if (error) {
    console.warn("AI Explanation failed:", error);
    return null;
  }

  return data.result;
}
