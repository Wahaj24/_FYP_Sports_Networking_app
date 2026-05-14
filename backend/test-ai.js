import { explainWithAi } from "./src/services/aiService.js";
import { SUPABASE_URL, SUPABASE_ANON_KEY } from "./src/config.js";
import { createClient } from "@supabase/supabase-js";

const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

async function testAi() {
  console.log("Testing AI with NVIDIA...");
  try {
    const result = await explainWithAi({
      supabase,
      systemInstruction: "You are a sports assistant.",
      prompt: "Say hello!"
    });
    console.log("Result:", JSON.stringify(result, null, 2));
  } catch (err) {
    console.error("Test failed:", err);
  }
}

testAi();
