import { supabase } from "@/utils/supabase";

export async function getCurrentProfile() {
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { data: null, error: authError ?? new Error("No authenticated user") };
  }

  return supabase
    .from("profiles")
    .select("id, full_name, username, email, phone, city, favorite_sport, skill_level, bio, avatar_url, rating, total_matches, wins")
    .eq("id", user.id)
    .maybeSingle();
}

export async function getDiscoverProfiles(activeCategory: string) {
  const {
    data: { user },
  } = await supabase.auth.getUser();

  let query = supabase
    .from("profiles")
    .select("id, full_name, city, favorite_sport, skill_level, rating, total_matches, avatar_url")
    .order("rating", { ascending: false })
    .limit(50);

  if (activeCategory !== "All") {
    query = query.eq("favorite_sport", activeCategory);
  }

  if (user) {
    query = query.neq("id", user.id);
  }

  return query;
}
