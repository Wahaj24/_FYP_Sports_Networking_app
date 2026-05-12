import { createClient } from "@supabase/supabase-js";
import { env } from "./env";
import { AppError } from "../utils/app-error";

function ensureSupabaseConfig() {
  if (!env.SUPABASE_URL || !env.SUPABASE_ANON_KEY) {
    throw new AppError(500, "Supabase backend environment is not configured");
  }
}

export function getSupabase() {
  ensureSupabaseConfig();
  return createClient(env.SUPABASE_URL!, env.SUPABASE_ANON_KEY!);
}

export function getSupabaseAdmin() {
  ensureSupabaseConfig();
  return createClient(
    env.SUPABASE_URL!,
    env.SUPABASE_SERVICE_ROLE_KEY || env.SUPABASE_ANON_KEY!
  );
}
