import { supabase } from "@/utils/supabase";
import * as WebBrowser from "expo-web-browser";
import {
  buildAvailabilityPersistencePayload,
  isAvailabilityColumnMissingError,
} from "@/utils/availability";

import { Platform } from "react-native";
import { makeRedirectUri } from "expo-auth-session";

// Make sure the browser activity modal closes
WebBrowser.maybeCompleteAuthSession();

export async function signInWithEmail(email: string, password: string) {
  return supabase.auth.signInWithPassword({ email, password });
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

  const signUpResult = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: {
        full_name: fullName,
        username,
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

  const availabilityPayload = buildAvailabilityPersistencePayload(availability ?? []);

  let { error: profileError } = await supabase.from("profiles").upsert({
    id: signUpResult.data.user.id,
    full_name: fullName,
    username,
    email,
    phone,
    city,
    favorite_sport: favoriteSport,
    skill_level: skillLevel || "Intermediate",
    latitude,
    longitude,
    gender: gender || "Prefer not to say",
    ...availabilityPayload,
  });

  if (profileError && isAvailabilityColumnMissingError(profileError)) {
    const fallback = await supabase.from("profiles").upsert({
      id: signUpResult.data.user.id,
      full_name: fullName,
      username,
      email,
      phone,
      city,
      favorite_sport: favoriteSport,
      skill_level: skillLevel || "Intermediate",
      latitude,
      longitude,
      gender: gender || "Prefer not to say",
      preferred_times: (availabilityPayload as any).preferred_times,
    });
    profileError = fallback.error;
  }

  if (profileError) {
    if (__DEV__) {
      console.warn("[SignUp] Primary profile upsert failed, trying minimal fallback:", profileError);
    }
    const fallbackMinimal = await supabase.from("profiles").upsert({
      id: signUpResult.data.user.id,
      email,
      full_name: fullName,
      username,
      role: "user",
      gender: gender || "Prefer not to say",
    });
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
  return supabase.auth.resetPasswordForEmail(email);
}

export async function getCurrentUser() {
  const { data } = await supabase.auth.getUser();
  return data.user;
}

export async function handleAuthCallback(url: string) {
  try {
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

    const { access_token, refresh_token } = params;
    if (access_token && refresh_token) {
      const { data, error } = await supabase.auth.setSession({
        access_token,
        refresh_token,
      });
      if (error) throw error;
      return { data, error: null };
    }
    return { data: null, error: null };
  } catch (error) {
    if (__DEV__) {
      console.error("Error setting session from callback:", error);
    }
    return { data: null, error };
  }
}

export async function signInWithGoogle() {
  try {
    const redirectTo = makeRedirectUri({
      scheme: "playpal",
      path: "auth/callback",
    });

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
      if (error) throw error;
      return { data, error: null };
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

      if (error) throw error;
      if (!data?.url) throw new Error("No URL returned from Supabase OAuth.");

      const res = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);

      if (res.type === "success" && res.url) {
        const callbackResult = await handleAuthCallback(res.url);
        if (callbackResult.error) throw callbackResult.error;
        return { data: callbackResult.data, error: null };
      }

      return { data: null, error: new Error("Authentication flow cancelled or failed.") };
    }
  } catch (error) {
    return { data: null, error };
  }
}

export async function signInWithFacebook() {
  try {
    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: "facebook",
    });

    if (error) throw error;
    return { data, error: null };
  } catch (error) {
    return { data: null, error };
  }
}
