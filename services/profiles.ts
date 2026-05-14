import { supabase } from "@/utils/supabase";
import { apiRequest } from "@/services/apiClient";

export type ProfileUpdate = {
  full_name: string;
  username: string;
  phone: string;
  city: string;
  favorite_sport: string;
  skill_level: string;
  bio: string;
  avatar_url: string;
};

export async function getCurrentProfile() {
  // 1. Try Supabase first for immediate results (Fastest)
  const { data: sessionData } = await supabase.auth.getSession();
  const user = sessionData?.session?.user;

  if (user) {
    const { data, error } = await supabase
      .from("profiles")
      .select("id, full_name, username, email, phone, city, favorite_sport, skill_level, bio, avatar_url, rating, total_matches, wins, role")
      .eq("id", user.id)
      .maybeSingle();
    
    if (data) return { data, error: null };
  }

  // 2. Fallback to API
  const apiResponse = await apiRequest<any>("/api/profile/me", { method: "GET" });
  if (apiResponse) {
    return { data: apiResponse.data, error: apiResponse.error };
  }

  return { data: null, error: new Error("No authenticated user or profile found") };
}

export async function updateCurrentProfile(input: ProfileUpdate) {
  const apiResponse = await apiRequest<any>("/api/profile/me", {
    method: "PATCH",
    body: JSON.stringify(input),
  });
  if (apiResponse) {
    return { data: apiResponse.data, error: apiResponse.error };
  }

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { data: null, error: authError ?? new Error("No authenticated user") };
  }

  return supabase
    .from("profiles")
    .update(input)
    .eq("id", user.id)
    .select("id, full_name, username, email, phone, city, favorite_sport, skill_level, bio, avatar_url, rating, total_matches, wins, role")
    .single();
}

export async function getDiscoverProfiles(activeCategory: string) {
  const apiResponse = await apiRequest<any[]>(
    `/api/profiles/discover?category=${encodeURIComponent(activeCategory)}`,
    { method: "GET" }
  );
  if (apiResponse) {
    return { data: apiResponse.data ?? [], error: apiResponse.error };
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();

  let query = supabase
    .from("profiles")
    .select("id, full_name, city, favorite_sport, skill_level, rating, total_matches, avatar_url")
    .eq("role", "user") // Exclude vendors and admins from player discovery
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

export async function getDiscoverProfilesWithScores(activeCategory: string) {
  // Single API request path (backend)
  const apiResponse = await apiRequest<{ profiles: any[] }>(
    `/api/profiles/discover-scores?category=${encodeURIComponent(activeCategory)}`,
    { method: "GET" }
  );
  if (apiResponse) {
    return { data: apiResponse.data?.profiles ?? [], error: apiResponse.error };
  }

  // Single auth call for current user
  const { data: { user } } = await supabase.auth.getUser();

  // Fetch current profile and discover profiles in parallel with one auth call
  let discoverQuery = supabase
    .from("profiles")
    .select("id, full_name, city, favorite_sport, skill_level, rating, total_matches, avatar_url")
    .eq("role", "user")
    .order("rating", { ascending: false })
    .limit(20); // Reduced from 50 — 20 is plenty for discovery

  if (activeCategory !== "All") {
    discoverQuery = discoverQuery.eq("favorite_sport", activeCategory);
  }
  if (user) {
    discoverQuery = discoverQuery.neq("id", user.id);
  }

  const [currentProfileResult, discoverResult] = await Promise.all([
    user
      ? supabase.from("profiles").select("favorite_sport, city, skill_level").eq("id", user.id).single()
      : Promise.resolve({ data: null }),
    discoverQuery,
  ]);

  const { data, error } = discoverResult as any;
  if (error) return { data: null, error };

  const current = (currentProfileResult as any).data;
  const scored = ((data as any[]) ?? []).map((profile) => {
    let score = 35;
    if (current?.favorite_sport && current.favorite_sport === profile.favorite_sport) score += 25;
    if (current?.city && current.city?.toLowerCase() === profile.city?.toLowerCase()) score += 15;
    if (current?.skill_level && current.skill_level === profile.skill_level) score += 15;
    score += Math.min(10, Math.round(((profile.rating ?? 4.5) / 5) * 10));
    return { ...profile, compatibility: Math.min(98, Math.max(45, score)), explanation: null as string | null };
  });
  scored.sort((a, b) => b.compatibility - a.compatibility);

  // Skip AI explanation call on mobile to avoid cold-start latency
  // AI enhancement is available when backend is online via apiResponse path above

  return { data: scored, error: null };
}

export async function getProfileStats() {
  // 1. Try Supabase first (Fastest)
  const { data: sessionData } = await supabase.auth.getSession();
  const user = sessionData?.session?.user;

  if (user) {
    const [hosted, joined, completed, reviews] = await Promise.all([
      supabase.from("matches").select("id", { count: "exact", head: true }).eq("host_user_id", user.id),
      supabase.from("match_participants").select("id", { count: "exact", head: true }).eq("user_id", user.id).eq("status", "accepted"),
      supabase
        .from("match_participants")
        .select("matches!inner(id,status)", { count: "exact", head: true })
        .eq("user_id", user.id)
        .eq("status", "accepted")
        .eq("matches.status", "completed"),
      supabase.from("reviews").select("rating").eq("reviewed_user_id", user.id),
    ]);

    const ratings = ((reviews.data as { rating: number }[]) ?? []).map((review) => review.rating);
    const averageRating =
      ratings.length > 0
        ? ratings.reduce((total, rating) => total + rating, 0) / ratings.length
        : 4.5;

    if (!hosted.error && !joined.error && !completed.error) {
      return {
        data: {
          hosted: hosted.count ?? 0,
          joined: joined.count ?? 0,
          completed: completed.count ?? 0,
          reviewCount: ratings.length,
          averageRating,
        },
        error: null,
      };
    }
  }

  // 2. Fallback to API
  const apiResponse = await apiRequest<any>("/api/profile/stats", {
    method: "GET",
  });
  if (apiResponse) {
    return { data: apiResponse.data, error: apiResponse.error };
  }

  return { data: null, error: new Error("No authenticated user or stats found") };
}
