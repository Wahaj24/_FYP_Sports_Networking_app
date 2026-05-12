import "dotenv/config";
import { z } from "zod";

const optionalConfigValue = z.preprocess((value) => {
  if (typeof value !== "string") {
    return value;
  }

  const trimmed = value.trim();
  if (!trimmed || trimmed.toLowerCase().startsWith("your_")) {
    return undefined;
  }

  return trimmed;
}, z.string().min(1).optional());

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().positive().default(4000),
  SUPABASE_URL: optionalConfigValue.pipe(z.string().url().optional()),
  SUPABASE_ANON_KEY: optionalConfigValue,
  SUPABASE_SERVICE_ROLE_KEY: optionalConfigValue,
  DATABASE_URL: optionalConfigValue,
  DIRECT_URL: optionalConfigValue,
  CORS_ORIGIN: z.string().optional(),
});

const parsedEnv = envSchema.safeParse(process.env);

if (!parsedEnv.success) {
  console.error("Invalid backend environment:");
  console.error(parsedEnv.error.flatten().fieldErrors);
  process.exit(1);
}

export const env = parsedEnv.data;

export const missingExternalEnv = [
  ["SUPABASE_URL", env.SUPABASE_URL],
  ["SUPABASE_ANON_KEY", env.SUPABASE_ANON_KEY],
  ["SUPABASE_SERVICE_ROLE_KEY", env.SUPABASE_SERVICE_ROLE_KEY],
  ["DATABASE_URL", env.DATABASE_URL],
  ["DIRECT_URL", env.DIRECT_URL],
]
  .filter(([, value]) => !value)
  .map(([key]) => key);
