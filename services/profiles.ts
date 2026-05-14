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

function normalizeProfile(profile: any, user: any) {
  const userMeta = user?.user_metadata ?? {};
  const fallbackFullName = userMeta.full_name || user?.email || "Player";

  return {
    ...profile,
    id: profile?.id || user?.id,
    full_name: profile?.full_name || fallbackFullName,
    username: profile?.username || userMeta.username || undefined,
    email: profile?.email || user?.email || undefined,
    city: profile?.city || userMeta.city || undefined,
    favorite_sport: profile?.favorite_sport || userMeta.favorite_sport || undefined,
    skill_level: profile?.skill_level || userMeta.skill_level || undefined,
    bio: profile?.bio || undefined,
    avatar_url: profile?.avatar_url || undefined,
    rating: profile?.rating ?? 4.5,
    total_matches: profile?.total_matches ?? 0,
    wins: profile?.wins ?? 0,
  };
}

export async function getCurrentProfile() {
  const apiResponse = await apiRequest<any>("/api/profile/me", { method: "GET" });
  if (apiResponse && !apiResponse.error && apiResponse.data) {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    return { data: normalizeProfile(apiResponse.data, user), error: null };
  }

  // If the API request fails or returns no profile row, still try the auth-based profile lookup.
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { data: null, error: authError ?? new Error("No authenticated user") };
  }

  const { data: profileData, error: profileError } = await supabase
    .from("profiles")
    .select("id, full_name, username, email, phone, city, favorite_sport, skill_level, bio, avatar_url, rating, total_matches, wins")
    .eq("id", user.id)
    .maybeSingle();

  if (!profileData) {
    console.warn("Profile row not found for user", user.id);
  }

  return {
    data: normalizeProfile(profileData ?? null, user),
    error: profileError ?? null,
  };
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
    .select("id, full_name, username, email, phone, city, favorite_sport, skill_level, bio, avatar_url, rating, total_matches, wins")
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
  const apiResponse = await apiRequest<{ profiles: any[] }>(
    `/api/profiles/discover-scores?category=${encodeURIComponent(activeCategory)}`,
    { method: "GET" }
  );
  if (apiResponse) {
    return { data: apiResponse.data?.profiles ?? [], error: apiResponse.error };
  }

  const [{ data: currentProfile }, { data, error }] = await Promise.all([
    getCurrentProfile(),
    getDiscoverProfiles(activeCategory),
  ]);

  if (error) {
    return { data: null, error };
  }

  const current = currentProfile as any;
  const scored = ((data as any[]) ?? []).map((profile) => {
    let score = 35;
    if (current?.favorite_sport && current.favorite_sport === profile.favorite_sport) score += 25;
    if (current?.city && current.city?.toLowerCase() === profile.city?.toLowerCase()) score += 15;
    if (current?.skill_level && current.skill_level === profile.skill_level) score += 15;
    score += Math.min(10, Math.round(((profile.rating ?? 4.5) / 5) * 10));

    return {
      ...profile,
      compatibility: Math.min(98, Math.max(45, score)),
      explanation: null as string | null
    };
  });

  scored.sort((a, b) => b.compatibility - a.compatibility);

  // AI Enhancement for top 3 in Discover
  const top3 = scored.slice(0, 3);
  if (top3.length > 0 && current) {
    try {
      const { data: aiData } = await supabase.functions.invoke('ai-assistant', {
        body: {
          action: 'explain',
          systemInstruction: "You are a social sports connector. Write a 5-word reason why these users should play together.",
          prompt: `User 1: ${current.favorite_sport}, ${current.skill_level}, ${current.city}. Top 3 Matches: ${top3.map(p => `${p.full_name} (${p.favorite_sport}, ${p.skill_level})`).join("; ")}`
        }
      });
      if (aiData?.result) {
        const reasons = aiData.result.split('\n').filter((l: string) => l.trim());
        top3.forEach((p, idx) => {
          if (reasons[idx]) (p as any).explanation = reasons[idx];
        });
      }
    } catch (err) {
       console.warn("Discover AI failed");
    }
  }

  return { data: scored, error: null };
}

export async function getProfileStats() {
  const apiResponse = await apiRequest<any>("/api/profile/stats", {
    method: "GET",
  });
  if (apiResponse) {
    return { data: apiResponse.data, error: apiResponse.error };
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { data: null, error: new Error("No authenticated user") };
  }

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

  return {
    data: {
      hosted: hosted.count ?? 0,
      joined: joined.count ?? 0,
      completed: completed.count ?? 0,
      reviewCount: ratings.length,
      averageRating,
    },
    error: hosted.error || joined.error || completed.error || reviews.error,
  };
}
