import { Router } from "express";
import { getSupabaseAdmin } from "../config/supabase";
import { requireAuth } from "../middleware/auth";
import { asyncHandler } from "../utils/async-handler";

const router = Router();

router.get(
  "/",
  requireAuth,
  asyncHandler(async (req, res) => {
    const { sport, city, minRating } = req.query;
    let query = getSupabaseAdmin().from("venues").select("*");

    if (typeof sport === "string") query = query.contains("sports", [sport]);
    if (typeof city === "string") query = query.eq("city", city);
    if (typeof minRating === "string") query = query.gte("rating", Number(minRating));

    const { data, error } = await query.order("rating", { ascending: false });

    if (error) return res.status(500).json({ error: error.message });
    return res.json({ venues: data || [] });
  })
);

router.get(
  "/:id",
  requireAuth,
  asyncHandler(async (req, res) => {
    const { data, error } = await getSupabaseAdmin()
      .from("venues")
      .select("*")
      .eq("id", req.params.id)
      .single();

    if (error) return res.status(404).json({ error: "Venue not found" });
    return res.json({ venue: data });
  })
);

export default router;
