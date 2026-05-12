import { Router } from "express";
import { getSupabaseAdmin } from "../config/supabase";
import { requireAuth } from "../middleware/auth";
import { asyncHandler } from "../utils/async-handler";

const router = Router();

router.post(
  "/",
  requireAuth,
  asyncHandler(async (req, res) => {
    const { matchId, reviewedUserId, rating, feedback } = req.body;

    if (!matchId || !reviewedUserId || !rating) {
      return res.status(400).json({ error: "matchId, reviewedUserId, and rating are required" });
    }

    const numericRating = Number(rating);
    if (!Number.isInteger(numericRating) || numericRating < 1 || numericRating > 5) {
      return res.status(400).json({ error: "rating must be an integer from 1 to 5" });
    }

    if (reviewedUserId === req.user!.id) {
      return res.status(400).json({ error: "You cannot review yourself" });
    }

    const supabaseAdmin = getSupabaseAdmin();
    const { data: match } = await supabaseAdmin
      .from("matches")
      .select("id, status")
      .eq("id", matchId)
      .eq("status", "completed")
      .maybeSingle();

    if (!match) return res.status(400).json({ error: "Reviews are only allowed after completed matches" });

    const { data, error } = await supabaseAdmin
      .from("reviews")
      .insert({
        match_id: matchId,
        reviewer_id: req.user!.id,
        reviewed_user_id: reviewedUserId,
        rating: numericRating,
        feedback: feedback || null,
      })
      .select("id, rating, feedback, created_at")
      .single();

    if (error) return res.status(500).json({ error: error.message });

    const { data: ratings } = await supabaseAdmin
      .from("reviews")
      .select("rating")
      .eq("reviewed_user_id", reviewedUserId);

    const values = ((ratings as { rating: number }[]) || []).map((row) => row.rating);
    if (values.length > 0) {
      const average = values.reduce((sum, value) => sum + value, 0) / values.length;
      await supabaseAdmin
        .from("profiles")
        .update({ rating: Number(average.toFixed(2)) })
        .eq("id", reviewedUserId);
    }

    return res.status(201).json({ review: data });
  })
);

export default router;
