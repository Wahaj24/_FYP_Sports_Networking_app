import { serve } from "https://deno.land/std@0.168.0/http/server.ts"

const NVIDIA_API_KEY = Deno.env.get("NVIDIA_API_KEY")
const NVIDIA_BASE_URL = Deno.env.get("NVIDIA_BASE_URL") || "https://integrate.api.nvidia.com/v1"
const NVIDIA_MODEL = Deno.env.get("NVIDIA_MODEL") || "nvidia/nemotron-3-super-120b-a12b"

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    const { action, prompt, systemInstruction, messages } = await req.json()

    if (!NVIDIA_API_KEY) {
      throw new Error("NVIDIA_API_KEY is not configured on the server.")
    }

    let result = ""

    const aiMessages = []
    if (systemInstruction) {
      aiMessages.push({ role: "system", content: systemInstruction })
    }

    if (action === "chat") {
      aiMessages.push(...messages)
    } else {
      aiMessages.push({ role: "user", content: prompt })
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
        max_tokens: 1024,
      }),
    })

    const data = await response.json()
    result = data?.choices?.[0]?.message?.content?.trim() || "Sorry, I couldn't generate a response. Please try again."

    return new Response(JSON.stringify({ result }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      status: 200,
    })

  } catch (error) {
    // Never expose internal error details to the client
    console.error("[ai-assistant] Error:", error)
    return new Response(JSON.stringify({ error: "AI assistant is unavailable right now. Please try again." }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      status: 400,
    })
  }
})
