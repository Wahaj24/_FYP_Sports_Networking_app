import { supabase } from "@/utils/supabase";
import { apiRequest } from "@/services/apiClient";

export async function createReview(input: {
  matchId: string;
  reviewedUserId: string;
  rating: number;
  feedback: string;
}) {
  const apiResponse = await apiRequest<any>("/api/reviews", {
    method: "POST",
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
    return { data: null, error: authError ?? new Error("You must be logged in") };
  }

  return supabase.from("reviews").upsert({
    match_id: input.matchId,
    reviewer_id: user.id,
    reviewed_user_id: input.reviewedUserId,
    rating: input.rating,
    feedback: input.feedback.trim() || null,
  });
}

export async function getReviewsForUser(userId: string) {
  const apiResponse = await apiRequest<any[]>(
    `/api/users/${encodeURIComponent(userId)}/reviews`,
    { method: "GET" }
  );
  if (apiResponse) {
    return { data: apiResponse.data ?? [], error: apiResponse.error };
  }

  return supabase
    .from("reviews")
    .select("id, rating, feedback, created_at, reviewer_id")
    .eq("reviewed_user_id", userId)
    .order("created_at", { ascending: false });
}
