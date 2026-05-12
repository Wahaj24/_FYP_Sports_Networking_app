import { Router } from "express";

const router = Router();

type AiMessage = {
  role?: string;
  content?: string;
};

type ProviderResult =
  | { ok: true; reply: string; model: string }
  | { ok: false; status: number; payload: any; model: string };

const SYSTEM_INSTRUCTION =
  "You are SportsMatch AI, a helpful assistant inside a sports matchmaking app. " +
  "Help users with sports training, match preparation, tactics, venue planning, fitness habits, and app guidance. " +
  "Give practical, concise advice. For medical injuries, suggest seeing a qualified professional.";

function validateMessages(messages: unknown) {
  if (!Array.isArray(messages) || messages.length === 0) {
    return "messages must be a non-empty array";
  }

  for (const message of messages) {
    const candidate = message as AiMessage;
    if (!candidate || typeof candidate.content !== "string" || !candidate.content.trim()) {
      return "each message must have non-empty content";
    }
  }

  return null;
}

function normalizeChatHistory(messages: AiMessage[]) {
  const normalized: { role: "user" | "assistant"; content: string }[] = [];
  let expectedRole: "user" | "assistant" = "user";

  for (const message of messages.slice(-12)) {
    const role = message.role === "assistant" ? "assistant" : "user";
    const content = typeof message.content === "string" ? message.content.trim() : "";

    if (!content) continue;

    if (role !== expectedRole) {
      if (role === "assistant") continue;
      if (normalized.length > 0 && normalized[normalized.length - 1].role === "user") {
        normalized[normalized.length - 1].content += `\n\n${content}`;
        expectedRole = "assistant";
        continue;
      }
    }

    normalized.push({ role, content });
    expectedRole = role === "user" ? "assistant" : "user";
  }

  if (normalized.length === 0) {
    normalized.push({ role: "user", content: "Hello" });
  }

  if (normalized[normalized.length - 1].role !== "user") {
    normalized.pop();
  }

  return normalized;
}

function buildOpenAiMessages(messages: AiMessage[], supportsSystemRole: boolean) {
  const recentMessages = normalizeChatHistory(messages);

  if (supportsSystemRole) {
    return [{ role: "system", content: SYSTEM_INSTRUCTION }, ...recentMessages];
  }

  if (recentMessages.length === 0) {
    return [{ role: "user", content: SYSTEM_INSTRUCTION }];
  }

  return [
    {
      role: "user",
      content: `${SYSTEM_INSTRUCTION}\n\nUser message: ${recentMessages[0].content}`,
    },
    ...recentMessages.slice(1),
  ];
}

function toGeminiContents(messages: AiMessage[]) {
  return messages.slice(-12).map((message) => ({
    role: message.role === "assistant" ? "model" : "user",
    parts: [{ text: message.content || "" }],
  }));
}

function getModelCandidates(model: string) {
  const candidates = [model];
  if (model === "gemini-1.5-flash") {
    candidates.push("gemini-1.5-flash-latest");
  }
  return [...new Set(candidates)];
}

async function readJson(response: Response) {
  return response.json().catch(() => ({}));
}

async function callOpenAiCompatibleProvider(
  messages: AiMessage[],
  options: {
    apiKey?: string;
    baseUrl: string;
    model: string;
    providerName: string;
    supportsSystemRole?: boolean;
  }
): Promise<ProviderResult> {
  const { apiKey, baseUrl, model, providerName, supportsSystemRole = true } = options;

  if (!apiKey) {
    return {
      ok: false,
      status: 500,
      payload: { error: { message: `${providerName} API key is not configured` } },
      model,
    };
  }

  const response = await fetch(`${baseUrl.replace(/\/$/, "")}/chat/completions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      messages: buildOpenAiMessages(messages, supportsSystemRole),
      temperature: 0.2,
      top_p: 0.7,
      max_tokens: 1024,
      stream: false,
    }),
  });

  const payload = await readJson(response);

  if (!response.ok) {
    return { ok: false, status: response.status, payload, model };
  }

  return {
    ok: true,
    model,
    reply: payload?.choices?.[0]?.message?.content?.trim() || "I could not generate a reply. Please try again.",
  };
}

async function callGroq(messages: AiMessage[]) {
  return callOpenAiCompatibleProvider(messages, {
    apiKey: process.env.GROQ_API_KEY,
    baseUrl: "https://api.groq.com/openai/v1",
    model: process.env.GROQ_MODEL || "openai/gpt-oss-20b",
    providerName: "Groq",
  });
}

async function callNvidia(messages: AiMessage[]) {
  return callOpenAiCompatibleProvider(messages, {
    apiKey: process.env.NVIDIA_API_KEY,
    baseUrl: process.env.NVIDIA_BASE_URL || "https://integrate.api.nvidia.com/v1",
    model: process.env.NVIDIA_MODEL || "google/gemma-2-2b-it",
    providerName: "NVIDIA",
    supportsSystemRole: false,
  });
}

async function callGemini(messages: AiMessage[]): Promise<ProviderResult> {
  const apiKey = process.env.GEMINI_API_KEY;
  const model = process.env.GEMINI_MODEL || "gemini-1.5-flash-latest";

  if (!apiKey) {
    return {
      ok: false,
      status: 500,
      payload: { error: { message: "Gemini API key is not configured" } },
      model,
    };
  }

  let lastPayload: any = null;
  let lastStatus = 500;
  let usedModel = model;

  for (const candidate of getModelCandidates(model)) {
    usedModel = candidate;
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${candidate}:generateContent?key=${apiKey}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          systemInstruction: {
            parts: [{ text: SYSTEM_INSTRUCTION }],
          },
          contents: toGeminiContents(messages),
          generationConfig: {
            temperature: 0.7,
            maxOutputTokens: 700,
          },
        }),
      }
    );

    const payload = await readJson(response);

    if (response.ok) {
      const reply =
        payload?.candidates?.[0]?.content?.parts
          ?.map((part: { text?: string }) => part.text || "")
          .join("")
          .trim() || "I could not generate a reply. Please try again.";

      return { ok: true, reply, model: candidate };
    }

    lastPayload = payload;
    lastStatus = response.status;
  }

  return {
    ok: false,
    status: lastStatus,
    payload: lastPayload || { error: { message: "Gemini request failed" } },
    model: usedModel,
  };
}

function getProviderConfig(provider: string) {
  if (provider === "gemini") {
    return {
      key: process.env.GEMINI_API_KEY,
      model: process.env.GEMINI_MODEL || "gemini-1.5-flash-latest",
    };
  }

  if (provider === "nvidia") {
    return {
      key: process.env.NVIDIA_API_KEY,
      model: process.env.NVIDIA_MODEL || "google/gemma-2-2b-it",
    };
  }

  return {
    key: process.env.GROQ_API_KEY,
    model: process.env.GROQ_MODEL || "openai/gpt-oss-20b",
  };
}

router.post("/chat", async (req, res) => {
  try {
    const provider = (process.env.AI_PROVIDER || "groq").toLowerCase();
    const { messages } = req.body as { messages?: AiMessage[] };

    const validationError = validateMessages(messages);
    if (validationError) {
      return res.status(400).json({ error: validationError });
    }

    let result: ProviderResult;
    if (provider === "gemini") {
      result = await callGemini(messages!);
    } else if (provider === "nvidia") {
      result = await callNvidia(messages!);
    } else {
      result = await callGroq(messages!);
    }

    if (result.ok) {
      return res.json({
        reply: result.reply,
        provider,
        model: result.model,
      });
    }

    const errorMessage =
      result.payload?.error?.message || result.payload?.error || `${provider} request failed`;
    const friendlyError = String(errorMessage).toLowerCase().includes("quota")
      ? `${provider} API quota is not available for this key. Check billing/quota, then try again.`
      : errorMessage;

    return res.status(result.status || 500).json({
      error: friendlyError,
      provider,
      model: result.model,
    });
  } catch (error) {
    console.error("AI chat failed", error);
    return res.status(500).json({ error: "AI provider request failed" });
  }
});

router.get("/status", (_req, res) => {
  const provider = (process.env.AI_PROVIDER || "groq").toLowerCase();
  const providerConfig = getProviderConfig(provider);

  res.json({
    connected: Boolean(providerConfig.key),
    provider,
    model: providerConfig.model,
  });
});

export default router;
