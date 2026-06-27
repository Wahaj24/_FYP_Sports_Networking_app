import { supabase } from "@/utils/supabase";
import * as WebBrowser from "expo-web-browser";
import { getFriendlyAuthErrorMessage } from "@/utils/authErrors";
import { ensureCurrentProfileRecord } from "@/services/profiles";
import {
  buildAvailabilityPersistencePayload,
  isAvailabilityColumnMissingError,
  isSchemaColumnMissingError,
  sanitizeAvailabilitySlots,
  serializeAvailabilityToLegacyPreferences,
} from "@/utils/availability";

import { Platform } from "react-native";
import { makeRedirectUri } from "expo-auth-session";
import type { AuthError, Session } from "@supabase/supabase-js";

// Make sure the browser activity modal closes
WebBrowser.maybeCompleteAuthSession();

type AuthActionResult<T> = {
  data: T | null;
  error: Error | null;
  friendlyMessage?: string | null;
};

function getGoogleAuthRedirectUrl() {
  // Supabase dashboard setup:
  // 1. Authentication -> Providers -> Google -> enable and add the Google client ID/secret.
  // 2. Authentication -> URL Configuration -> add playpal://auth/callback and exp://*
  // 3. In Google Cloud Console, authorize https://YOUR_PROJECT_REF.supabase.co/auth/v1/callback.
  return makeRedirectUri({
    scheme: "playpal",
    path: "auth/callback",
  });
}

function getOAuthRedirectMismatchErrorMessage(redirectTarget: string) {
  const normalized = redirectTarget.toLowerCase();

  if (normalized.includes("localhost:3000")) {
    return "Google login is redirecting to localhost:3000 from Supabase. Update Supabase Auth URL Configuration to use playpal://auth/callback instead of localhost.";
  }

  if (normalized.startsWith("http://localhost") || normalized.startsWith("https://localhost")) {
    return "Google login is redirecting to a local web URL from Supabase. Update Supabase Auth URL Configuration to use playpal://auth/callback.";
  }

  return "Google login redirect is misconfigured. Please update the Supabase Auth redirect URLs.";
}

function validateOAuthRedirectUrl(oauthUrl: string) {
  try {
    const parsed = new URL(oauthUrl);
    const redirectTarget = parsed.searchParams.get("redirect_to");

    if (!redirectTarget) {
      return null;
    }

    const normalizedTarget = decodeURIComponent(redirectTarget).toLowerCase();
    if (
      normalizedTarget.includes("localhost:3000") ||
      normalizedTarget.startsWith("http://localhost") ||
      normalizedTarget.startsWith("https://localhost")
    ) {
      return new Error(getOAuthRedirectMismatchErrorMessage(redirectTarget));
    }

    return null;
  } catch {
    return null;
  }
}

function parseCallbackParams(url: string) {
  const params: Record<string, string> = {};
  const hashIndex = url.indexOf("#");

  if (hashIndex !== -1) {
    const hash = url.substring(hashIndex + 1);
    hash.split("&").forEach((pair) => {
      const [key, val] = pair.split("=");
      if (key && val) {
        params[decodeURIComponent(key)] = decodeURIComponent(val);
      }
    });
  }

  const queryIndex = url.indexOf("?");
  const queryEnd = hashIndex !== -1 ? hashIndex : url.length;
  if (queryIndex !== -1) {
    const query = url.substring(queryIndex + 1, queryEnd);
    query.split("&").forEach((pair) => {
      const [key, val] = pair.split("=");
      if (key && val) {
        params[decodeURIComponent(key)] = decodeURIComponent(val);
      }
    });
  }

  return params;
}

function buildFriendlyGoogleAuthMessage(error: unknown) {
  const message =
    error instanceof Error
      ? error.message
      : typeof error === "string"
        ? error
        : "";
  const raw = message.toLowerCase();

  if (raw.includes("cancel")) {
    return "Google sign-in cancelled";
  }

  if (
    raw.includes("redirecting to localhost:3000") ||
    raw.includes("redirecting to a local web url") ||
    raw.includes("supabase auth redirect urls")
  ) {
    return "Google login is not configured correctly in Supabase yet";
  }

  if (
    raw.includes("provider is not enabled") ||
    raw.includes("unsupported provider") ||
    raw.includes("validation_failed") ||
    raw.includes("oauth") && raw.includes("not configured")
  ) {
    return "Google login is not configured yet";
  }

  if (
    raw.includes("network request failed") ||
    raw.includes("network error") ||
    raw.includes("failed to fetch")
  ) {
    return "Please check your connection and try again";
  }

  if (
    raw.includes("jwt expired") ||
    raw.includes("refresh token") ||
    raw.includes("session expired") ||
    raw.includes("invalid grant")
  ) {
    return "Session expired. Please try again";
  }

  const fallback = getFriendlyAuthErrorMessage(
    error && typeof error === "object" ? (error as AuthError) : null
  );
  if (fallback !== "Something went wrong. Please try again.") {
    return fallback;
  }

  return "Unable to sign in with Google";
}

async function finalizeGoogleAuthSession() {
  const {
    data: { session },
    error: sessionError,
  } = await supabase.auth.getSession();

  if (sessionError) {
    console.error("\n[CALLBACK] CAUGHT EXCEPTION:", {
      name: sessionError?.name,
      message: sessionError?.message,
      stack: sessionError?.stack,
      code: (sessionError as any)?.code,
      status: (sessionError as any)?.status,
      cause: (sessionError as any)?.cause,
      raw: sessionError,
    });
    throw sessionError;
  }

  if (!session?.user) {
    throw new Error("No authenticated session was created.");
  }

  console.log("[CALLBACK] ensure profile");
  const ensured = await ensureCurrentProfileRecord();
  if (ensured.error) {
    console.error("\n[CALLBACK] CAUGHT EXCEPTION:", {
      name: ensured.error?.name,
      message: ensured.error?.message,
      stack: ensured.error?.stack,
      code: (ensured.error as any)?.code,
      status: (ensured.error as any)?.status,
      cause: (ensured.error as any)?.cause,
      raw: ensured.error,
    });
    throw ensured.error;
  }

  return session;
}

export async function signInWithEmail(email: string, password: string) {
  return supabase.auth.signInWithPassword({ email, password });
}

export function getPasswordResetRedirectUrl() {
  return makeRedirectUri({
    scheme: "playpal",
    path: "reset-password",
  });
}

export function isEmailConfirmationRequired(session: unknown) {
  return !session;
}

export async function signUpWithEmail(params: {
  email: string;
  password: string;
  fullName: string;
  username: string;
  phone: string;
  city: string;
  favoriteSport: string;
  skillLevel?: string;
  latitude?: number | null;
  longitude?: number | null;
  gender?: string;
  availability?: { day: string; start: string; end: string }[] | null;
}) {
  const {
    email,
    password,
    fullName,
    username,
    phone,
    city,
    favoriteSport,
    skillLevel,
    latitude,
    longitude,
    gender,
    availability,
  } = params;

  const normalizedUsername = username.trim().toLowerCase();

  const signUpResult = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: {
        full_name: fullName,
        username: normalizedUsername,
        phone,
        city,
        favorite_sport: favoriteSport,
        skill_level: skillLevel || "Intermediate",
        gender: gender || "Prefer not to say",
      },
    },
  });

  if (signUpResult.error || !signUpResult.data.user) {
    return signUpResult;
  }

  const sanitizedAvailability = sanitizeAvailabilitySlots(availability ?? []);
  const availabilityPayload = buildAvailabilityPersistencePayload(sanitizedAvailability);
  const preferredTimes = serializeAvailabilityToLegacyPreferences(sanitizedAvailability);

  let { error: profileError } = await supabase.from("profiles").upsert(
    {
      id: signUpResult.data.user.id,
      full_name: fullName,
      username: normalizedUsername,
      email,
      phone,
      city,
      favorite_sport: favoriteSport,
      skill_level: skillLevel || "Intermediate",
      latitude,
      longitude,
      gender: gender || "Prefer not to say",
      profile_completed: false,
      created_at: new Date().toISOString(),
      ...availabilityPayload,
    },
    { onConflict: "id" }
  );

  if (
    profileError &&
    (isAvailabilityColumnMissingError(profileError) ||
      isSchemaColumnMissingError(profileError, "profile_completed"))
  ) {
    const fallbackPayload: Record<string, unknown> = {
      id: signUpResult.data.user.id,
      full_name: fullName,
      username: normalizedUsername,
      email,
      phone,
      city,
      favorite_sport: favoriteSport,
      skill_level: skillLevel || "Intermediate",
      latitude,
      longitude,
      gender: gender || "Prefer not to say",
      created_at: new Date().toISOString(),
      preferred_times: preferredTimes,
    };

    if (!isSchemaColumnMissingError(profileError, "profile_completed")) {
      fallbackPayload.profile_completed = false;
    }

    if (!isAvailabilityColumnMissingError(profileError)) {
      Object.assign(fallbackPayload, availabilityPayload);
    }

    const fallback = await supabase.from("profiles").upsert(
      fallbackPayload,
      { onConflict: "id" }
    );
    profileError = fallback.error;
  }

  if (profileError) {
    if (__DEV__) {
      console.warn("[SignUp] Primary profile upsert failed, trying minimal fallback:", profileError);
    }
    // TODO: Add `profile_completed` column to profiles table, then include it here.
    const minimalPayload: Record<string, unknown> = {
      id: signUpResult.data.user.id,
      email,
      full_name: fullName,
      username: normalizedUsername,
      role: "user",
      gender: gender || "Prefer not to say",
      profile_completed: false,
      created_at: new Date().toISOString(),
    };
    let fallbackMinimal = await supabase.from("profiles").upsert(
      minimalPayload,
      { onConflict: "id" }
    );
    // If profile_completed column doesn't exist, strip it and retry
    if (
      fallbackMinimal.error &&
      isSchemaColumnMissingError(fallbackMinimal.error, "profile_completed")
    ) {
      delete minimalPayload.profile_completed;
      fallbackMinimal = await supabase.from("profiles").upsert(
        minimalPayload,
        { onConflict: "id" }
      );
    }
    profileError = fallbackMinimal.error;
  }

  if (profileError) {
    if (__DEV__) {
      console.error("[SignUp] Profile minimal fallback failed:", profileError);
    }
    return { data: signUpResult.data, error: profileError };
  }

  return signUpResult;
}

export async function signOut() {
  return supabase.auth.signOut();
}

export async function resetPassword(email: string) {
  return supabase.auth.resetPasswordForEmail(email, {
    // Configure the same deep link in Supabase Auth redirect URLs for password recovery.
    redirectTo: getPasswordResetRedirectUrl(),
  });
}

export async function updatePassword(password: string) {
  const result = await supabase.auth.updateUser({ password });

  if (result.error) {
    return {
      ...result,
      friendlyMessage: getFriendlyAuthErrorMessage(result.error),
    };
  }

  return {
    ...result,
    friendlyMessage: null,
  };
}

export async function getCurrentUser() {
  const { data } = await supabase.auth.getUser();
  return data.user;
}

const consumedAuthCodes = new Set<string>();

export async function handleAuthCallback(url: string): Promise<
  AuthActionResult<{ session: Session | null; params: Record<string, string> }> & {
    params: Record<string, string>;
  }
> {
  console.log("[CALLBACK] entered");
  try {
    const params = parseCallbackParams(url);
    console.log("[CALLBACK] parsed params");

    const dedupeKey = params.code || params.access_token;
    if (dedupeKey) {
      if (consumedAuthCodes.has(dedupeKey)) {
        return {
          data: { session: null, params },
          error: null,
          friendlyMessage: null,
          params,
        };
      }
      consumedAuthCodes.add(dedupeKey);
    }

    if (params.error_description || params.error) {
      const callbackError = new Error(params.error_description || params.error);
      return {
        data: null,
        error: callbackError,
        friendlyMessage: buildFriendlyGoogleAuthMessage(callbackError),
        params,
      };
    }

    if (params.code) {
      console.log("[CALLBACK] exchanging code");
      const { error } = await supabase.auth.exchangeCodeForSession(params.code);
      if (error) {
        console.error("\n[CALLBACK] CAUGHT EXCEPTION:", {
          name: error?.name,
          message: error?.message,
          stack: error?.stack,
          code: (error as any)?.code,
          status: (error as any)?.status,
          cause: (error as any)?.cause,
          raw: error,
        });
        throw error;
      }
      console.log("[CALLBACK] exchange succeeded");

      const session = await finalizeGoogleAuthSession();
      console.log("[CALLBACK] session received");
      console.log("[CALLBACK] returning success");
      return {
        data: { session, params },
        error: null,
        friendlyMessage: null,
        params,
      };
    }

    const { access_token, refresh_token } = params;
    if (access_token && refresh_token) {
      console.log("[CALLBACK] exchanging token");
      const { error } = await supabase.auth.setSession({
        access_token,
        refresh_token,
      });
      if (error) {
        console.error("\n[CALLBACK] CAUGHT EXCEPTION:", {
          name: error?.name,
          message: error?.message,
          stack: error?.stack,
          code: (error as any)?.code,
          status: (error as any)?.status,
          cause: (error as any)?.cause,
          raw: error,
        });
        throw error;
      }
      console.log("[CALLBACK] exchange succeeded");

      const session = await finalizeGoogleAuthSession();
      console.log("[CALLBACK] session received");
      console.log("[CALLBACK] returning success");
      return {
        data: { session, params },
        error: null,
        friendlyMessage: null,
        params,
      };
    }

    return {
      data: { session: null, params },
      error: null,
      friendlyMessage: null,
      params,
    };
  } catch (error: any) {
    console.error("\n[CALLBACK] CAUGHT EXCEPTION:", {
      name: error?.name,
      message: error?.message,
      stack: error?.stack,
      code: error?.code,
      status: error?.status,
      cause: error?.cause,
      raw: error,
    });
    return {
      data: null,
      error: error instanceof Error ? error : new Error("Unable to complete authentication."),
      friendlyMessage: buildFriendlyGoogleAuthMessage(error),
      params: {},
    };
  }
}

export async function signInWithGoogle() {
  try {
    const redirectTo = getGoogleAuthRedirectUrl();

    if (__DEV__) {
      console.log("[GoogleAuth] redirectTo:", redirectTo);
    }
    // TODO: If Android Google OAuth is enabled later, verify the Android client ID
    // and redirect URI are also configured in Supabase and the Google console.

    if (Platform.OS === "web") {
      const { data, error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo,
          queryParams: {
            access_type: "offline",
            prompt: "consent",
          },
        },
      });
      if (error) {
        throw error;
      }

      return { data, error: null, friendlyMessage: null };
    } else {
      const { data, error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo,
          skipBrowserRedirect: true,
          queryParams: {
            access_type: "offline",
            prompt: "consent",
          },
        },
      });

      if (error) {
        throw error;
      }
      if (!data?.url) {
        throw new Error("Google login is not configured yet");
      }

      const redirectValidationError = validateOAuthRedirectUrl(data.url);
      if (redirectValidationError) {
        throw redirectValidationError;
      }

      const res = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);

      if (res.type === "success" && res.url) {
        const callbackResult = await handleAuthCallback(res.url);
        if (callbackResult.error) {
          return {
            data: null,
            error: callbackResult.error,
            friendlyMessage: callbackResult.friendlyMessage,
          };
        }

        return {
          data: callbackResult.data,
          error: null,
          friendlyMessage: null,
        };
      }

      if (res.type === "cancel" || res.type === "dismiss") {
        return {
          data: null,
          error: new Error("Google sign-in cancelled"),
          friendlyMessage: "Google sign-in cancelled",
        };
      }

      return {
        data: null,
        error: new Error("Unable to sign in with Google"),
        friendlyMessage: "Unable to sign in with Google",
      };
    }
  } catch (error) {
    return {
      data: null,
      error: error instanceof Error ? error : new Error("Unable to sign in with Google"),
      friendlyMessage: buildFriendlyGoogleAuthMessage(error),
    };
  }
}

export async function signInWithFacebook() {
  try {
    // TODO: Add the mobile AuthSession callback flow here if Facebook login is enabled later.
    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: "facebook",
    });

    if (error) throw error;
    return { data, error: null };
  } catch (error) {
    return { data: null, error };
  }
}
