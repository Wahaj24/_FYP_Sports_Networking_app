import {
  AI_EXPLANATIONS_ENABLED,
  AI_PROVIDER,
  NVIDIA_API_KEY,
  NVIDIA_BASE_URL,
  NVIDIA_MODEL,
} from "../config.js";

async function callNvidia({ systemInstruction, prompt, messages }) {
  if (!NVIDIA_API_KEY) {
    throw new Error("NVIDIA_API_KEY is not configured");
  }

  const aiMessages = [];
  if (systemInstruction) {
    aiMessages.push({ role: "system", content: systemInstruction });
  }
  if (Array.isArray(messages) && messages.length > 0) {
    aiMessages.push(...messages);
  } else if (prompt) {
    aiMessages.push({ role: "user", content: prompt });
  }

  const response = await fetch(`${NVIDIA_BASE_URL}/chat/completions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${NVIDIA_API_KEY}`,
    },
    body: JSON.stringify({
      model: NVIDIA_MODEL,
      messages: aiMessages,
      temperature: 0.3,
      max_tokens: 500,
    }),
  });

  const data = await response.json();
  return data?.choices?.[0]?.message?.content?.trim() || "";
}

async function callSupabaseEdge({ supabase, systemInstruction, prompt, messages }) {
  if (!supabase) {
    throw new Error("Supabase client not available for Edge Function call");
  }

  const action = Array.isArray(messages) && messages.length > 0 ? "chat" : "explain";

  const { data, error } = await supabase.functions.invoke("ai-assistant", {
    body: {
      action,
      systemInstruction,
      prompt,
      messages,
    },
  });

  if (error) {
    throw error;
  }

  return data?.result || "";
}

export async function explainWithAi({ supabase, systemInstruction, prompt, messages }) {
  if (!AI_EXPLANATIONS_ENABLED) {
    return { text: null, provider: "disabled" };
  }

  const provider = AI_PROVIDER || "supabase-edge";

  console.log(`[AI] Requesting explanation using provider: ${provider}`);
  try {
    if (provider === "nvidia") {
      const text = await callNvidia({ systemInstruction, prompt, messages });
      console.log(`[AI] NVIDIA response received (${text.length} chars)`);
      return { text, provider: "nvidia" };
    }

    const text = await callSupabaseEdge({
      supabase,
      systemInstruction,
      prompt,
      messages,
    });
    console.log(`[AI] Supabase Edge response received (${text.length} chars)`);
    return { text, provider: "supabase-edge" };
  } catch (err) {
    console.error(`[AI] ${provider} error:`, err.message);
    return { text: null, provider, error: err?.message || "AI request failed" };
  }
}
