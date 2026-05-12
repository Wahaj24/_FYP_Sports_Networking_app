import { Router } from "express";
import { getSupabaseAdmin } from "../config/supabase";
import { requireAuth } from "../middleware/auth";
import { asyncHandler } from "../utils/async-handler";

const router = Router();

router.get(
  "/me",
  requireAuth,
  asyncHandler(async (req, res) => {
    const { data, error } = await getSupabaseAdmin()
      .from("profiles")
      .select("id, full_name, username, email, phone, city, favorite_sport, skill_level, bio, avatar_url, rating, total_matches, wins")
      .eq("id", req.user!.id)
      .maybeSingle();

    if (error) return res.status(500).json({ error: error.message });
    return res.json({ profile: data });
  })
);

router.put(
  "/me",
  requireAuth,
  asyncHandler(async (req, res) => {
    const allowedFields = [
      "full_name",
      "username",
      "phone",
      "city",
      "favorite_sport",
      "skill_level",
      "bio",
      "avatar_url",
    ];

    const updates: Record<string, unknown> = {};
    for (const field of allowedFields) {
      if (Object.prototype.hasOwnProperty.call(req.body, field)) {
        updates[field] = req.body[field];
      }
    }

    const { data, error } = await getSupabaseAdmin()
      .from("profiles")
      .update(updates)
      .eq("id", req.user!.id)
      .select("id, full_name, username, email, phone, city, favorite_sport, skill_level, bio, avatar_url, rating, total_matches, wins")
      .single();

    if (error) return res.status(500).json({ error: error.message });
    return res.json({ profile: data });
  })
);

export default router;
