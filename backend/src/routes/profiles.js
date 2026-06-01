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
    const [hosted, joined, completed, cancelledParticipants, completedChallenges, ratings, sportsmanship, venueBookings, coachBookings, clubsJoined] =
      await Promise.all([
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
        req.supabase
          .from("match_participants")
          .select("match_id, matches!inner(id,status)")
          .eq("user_id", req.user.id)
          .eq("status", "accepted")
          .eq("matches.status", "cancelled"),
        req.supabase
          .from("challenge_participants")
          .select("id", { count: "exact", head: true })
          .eq("user_id", req.user.id)
          .eq("status", "completed"),
        req.supabase.from("player_ratings").select("overall_rating").eq("rated_user_id", req.user.id),
        req.supabase.from("player_ratings").select("sportsmanship_rating").eq("rated_user_id", req.user.id),
        req.supabase
          .from("venue_bookings")
          .select("id", { count: "exact", head: true })
          .eq("user_id", req.user.id)
          .neq("status", "cancelled"),
        req.supabase
          .from("coach_bookings")
          .select("id", { count: "exact", head: true })
          .eq("user_id", req.user.id)
          .neq("booking_status", "cancelled"),
        req.supabase
          .from("club_members")
          .select("id", { count: "exact", head: true })
          .eq("user_id", req.user.id)
          .eq("status", "approved"),
      ]);

    const cancelledMatchIds = new Set();
    if (Array.isArray(cancelledParticipants.data)) {
      cancelledParticipants.data.forEach((row) => {
        if (row.match_id) cancelledMatchIds.add(row.match_id);
      });
    }
    const hostCancelled = await req.supabase
      .from("matches")
      .select("id")
      .eq("host_user_id", req.user.id)
      .eq("status", "cancelled");
    if (hostCancelled.data && Array.isArray(hostCancelled.data)) {
      hostCancelled.data.forEach((row) => {
        if (row.id) cancelledMatchIds.add(row.id);
      });
    }

    const ratingValues = (ratings.data || []).map((review) => review.overall_rating);
    const averageRating =
      ratingValues.length > 0
        ? ratingValues.reduce((total, rating) => total + rating, 0) / ratingValues.length
        : 0;

    const winRate = null;
    const sportsRatings = (sportsmanship.data || []).map((row) => row.sportsmanship_rating ?? 0);
    const sportsmanshipAverage =
      sportsRatings.length > 0
        ? Math.round((sportsRatings.reduce((sum, value) => sum + value, 0) / sportsRatings.length) * 10) / 10
        : null;

    return sendData(res, {
      hosted: hosted.count || 0,
      joined: joined.count || 0,
      completed: completed.count || 0,
      cancelled: cancelledMatchIds.size,
      completedChallenges: completedChallenges.count || 0,
      reviewCount: ratingValues.length,
      averageRating,
      winRate,
      sportsmanship: sportsmanshipAverage,
      venueBookings: venueBookings.count || 0,
      coachBookings: coachBookings.count || 0,
      clubsJoined: clubsJoined.count || 0,
    });
  })
);

export default router;
