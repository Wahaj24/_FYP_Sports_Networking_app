import { supabase } from "@/utils/supabase";
import * as WebBrowser from "expo-web-browser";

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
}) {
  const { email, password, fullName, username, phone, city, favoriteSport, skillLevel, latitude, longitude } = params;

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
      },
    },
  });

  if (signUpResult.error || !signUpResult.data.user) {
    return signUpResult;
  }

  const { error: profileError } = await supabase.from("profiles").upsert({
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
  });

  if (profileError) {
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

export async function signInWithGoogle() {
  try {
    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        queryParams: {
          access_type: "offline",
          prompt: "consent",
        },
      },
    });

    if (error) throw error;
    return { data, error: null };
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
