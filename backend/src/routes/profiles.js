import express from "express";
import { asyncHandler, sendData, sendError } from "../utils/http.js";
import { explainWithAi } from "../services/aiService.js";

const router = express.Router();

router.get(
  "/profile/me",
  asyncHandler(async (req, res) => {
    const { data, error } = await req.supabase
      .from("profiles")
      .select(
        "id, full_name, username, email, phone, city, favorite_sport, skill_level, bio, avatar_url, rating, total_matches, wins, role"
      )
      .eq("id", req.user.id)
      .maybeSingle();

    if (error) {
      return sendError(res, 500, "Failed to fetch profile", error);
    }

    return sendData(res, data);
  })
);

router.patch(
  "/profile/me",
  asyncHandler(async (req, res) => {
    const { data, error } = await req.supabase
      .from("profiles")
      .update(req.body)
      .eq("id", req.user.id)
      .select(
        "id, full_name, username, email, phone, city, favorite_sport, skill_level, bio, avatar_url, rating, total_matches, wins, role"
      )
      .single();

    if (error) {
      return sendError(res, 500, "Failed to update profile", error);
    }

    return sendData(res, data);
  })
);

router.get(
  "/profiles/discover",
  asyncHandler(async (req, res) => {
    const category = String(req.query.category || req.query.sport || "All");

    let query = req.supabase
      .from("profiles")
      .select("id, full_name, city, favorite_sport, skill_level, rating, total_matches, avatar_url")
      .order("rating", { ascending: false })
      .limit(50)
      .neq("id", req.user.id);

    if (category && category !== "All") {
      query = query.eq("favorite_sport", category);
    }

    const { data, error } = await query;
    if (error) {
      return sendError(res, 500, "Failed to fetch profiles", error);
    }

    return sendData(res, data || []);
  })
);

router.get(
  "/profiles/discover-scores",
  asyncHandler(async (req, res) => {
    const category = String(req.query.category || req.query.sport || "All");

    const { data: currentUser, error: currentError } = await req.supabase
      .from("profiles")
      .select("*")
      .eq("id", req.user.id)
      .single();

    if (currentError || !currentUser) {
      return sendError(res, 500, "Failed to load current profile", currentError);
    }

    let query = req.supabase
      .from("profiles")
      .select("id, full_name, city, favorite_sport, skill_level, rating, total_matches, avatar_url")
      .order("rating", { ascending: false })
      .limit(50)
      .neq("id", req.user.id);

    if (category && category !== "All") {
      query = query.eq("favorite_sport", category);
    }

    const { data, error } = await query;
    if (error) {
      return sendError(res, 500, "Failed to fetch profiles", error);
    }

    const scored = (data || []).map((profile) => {
      let score = 35;
      if (
        currentUser?.favorite_sport &&
        currentUser.favorite_sport === profile.favorite_sport
      )
        score += 25;
      if (
        currentUser?.city &&
        profile.city &&
        currentUser.city.toLowerCase() === profile.city.toLowerCase()
      )
        score += 15;
      if (currentUser?.skill_level === profile.skill_level) score += 15;
      score += Math.min(10, Math.round(((profile.rating ?? 4.5) / 5) * 10));

      return {
        ...profile,
        compatibility: Math.min(98, Math.max(45, score)),
        explanation: null,
      };
    });

    scored.sort((a, b) => b.compatibility - a.compatibility);

    const top3 = scored.slice(0, 3);
    let aiResult = { text: null, provider: "heuristic" };

    if (top3.length > 0) {
      aiResult = await explainWithAi({
        supabase: req.supabase,
        systemInstruction:
          "You are a social sports connector. Write a 5-word reason why these users should play together.",
        prompt: `User 1: ${currentUser.favorite_sport}, ${currentUser.skill_level}, ${currentUser.city}. Top 3 Matches: ${top3
          .map((p) => `${p.full_name} (${p.favorite_sport}, ${p.skill_level})`)
          .join("; ")}`,
      });

      if (aiResult.text) {
        const reasons = aiResult.text.split("\n").filter((line) => line.trim());
        top3.forEach((profile, index) => {
          if (reasons[index]) profile.explanation = reasons[index];
        });
      }
    }

    return sendData(res, {
      profiles: scored,
      ai_enhanced: Boolean(aiResult.text),
      provider: aiResult.provider,
    });
  })
);

router.get(
  "/profile/stats",
  asyncHandler(async (req, res) => {
    const [hosted, joined, completed, reviews] = await Promise.all([
      req.supabase
        .from("matches")
        .select("id", { count: "exact", head: true })
        .eq("host_user_id", req.user.id),
      req.supabase
        .from("match_participants")
        .select("id", { count: "exact", head: true })
        .eq("user_id", req.user.id)
        .eq("status", "accepted"),
      req.supabase
        .from("match_participants")
        .select("matches!inner(id,status)", { count: "exact", head: true })
        .eq("user_id", req.user.id)
        .eq("status", "accepted")
        .eq("matches.status", "completed"),
      req.supabase.from("reviews").select("rating").eq("reviewed_user_id", req.user.id),
    ]);

    const ratings = (reviews.data || []).map((review) => review.rating);
    const averageRating =
      ratings.length > 0
        ? ratings.reduce((total, rating) => total + rating, 0) / ratings.length
        : 4.5;

    return sendData(res, {
      hosted: hosted.count || 0,
      joined: joined.count || 0,
      completed: completed.count || 0,
      reviewCount: ratings.length,
      averageRating,
    });
  })
);

export default router;
