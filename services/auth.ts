import { supabase } from "@/utils/supabase";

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
}) {
  const { email, password, fullName, username, phone, city, favoriteSport } = params;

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
  });

  if (profileError) {
    return { data: signUpResult.data, error: profileError };
  }

  return signUpResult;
}

export async function signOut() {
  return supabase.auth.signOut();
}

export async function getCurrentUser() {
  const { data } = await supabase.auth.getUser();
  return data.user;
}
