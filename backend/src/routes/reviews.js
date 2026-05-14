import express from "express";
import { asyncHandler, requireFields, sendData, sendError } from "../utils/http.js";

const router = express.Router();

router.post(
  "/reviews",
  asyncHandler(async (req, res) => {
    const missing = requireFields(req.body, [
      "matchId",
      "reviewedUserId",
      "rating",
    ]);
    if (missing.length > 0) {
      return sendError(res, 400, `Missing fields: ${missing.join(", ")}`);
    }

    const { data, error } = await req.supabase.from("reviews").upsert({
      match_id: req.body.matchId,
      reviewer_id: req.user.id,
      reviewed_user_id: req.body.reviewedUserId,
      rating: req.body.rating,
      feedback: req.body.feedback?.trim() || null,
    });

    if (error) {
      return sendError(res, 500, "Failed to submit review", error);
    }

    return sendData(res, data, 201);
  })
);

router.get(
  "/users/:id/reviews",
  asyncHandler(async (req, res) => {
    const { data, error } = await req.supabase
      .from("reviews")
      .select("id, rating, feedback, created_at, reviewer_id")
      .eq("reviewed_user_id", req.params.id)
      .order("created_at", { ascending: false });

    if (error) {
      return sendError(res, 500, "Failed to fetch reviews", error);
    }

    return sendData(res, data || []);
  })
);

export default router;
