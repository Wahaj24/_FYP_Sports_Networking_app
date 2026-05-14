import { createAnonClient, createUserClient } from "../supabase.js";
import { sendError } from "../utils/http.js";

function extractBearerToken(headerValue) {
  if (!headerValue) return "";
  const [scheme, token] = headerValue.split(" ");
  if (scheme?.toLowerCase() !== "bearer" || !token) return "";
  return token.trim();
}

export async function requireAuth(req, res, next) {
  const token = extractBearerToken(req.headers.authorization);
  if (!token) {
    return sendError(res, 401, "Missing Authorization header");
  }

  let anonClient;
  try {
    anonClient = createAnonClient();
  } catch (err) {
    return sendError(res, 500, err.message || "Supabase config missing");
  }

  const { data, error } = await anonClient.auth.getUser(token);
  if (error || !data?.user) {
    return sendError(res, 401, "Invalid or expired token");
  }

  req.user = data.user;
  req.token = token;
  req.supabase = createUserClient(token);

  return next();
}
