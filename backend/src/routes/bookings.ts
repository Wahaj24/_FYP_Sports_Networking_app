import { Router } from "express";
import { getSupabaseAdmin } from "../config/supabase";
import { requireAuth } from "../middleware/auth";
import { asyncHandler } from "../utils/async-handler";

const router = Router();

router.post(
  "/",
  requireAuth,
  asyncHandler(async (req, res) => {
    const { venueId, startsAt, durationMinutes, matchId } = req.body;

    if (!venueId || !startsAt) {
      return res.status(400).json({ error: "venueId and startsAt are required" });
    }

    const supabaseAdmin = getSupabaseAdmin();

    const { data: existing, error: checkError } = await supabaseAdmin
      .from("venue_bookings")
      .select("id")
      .eq("venue_id", venueId)
      .eq("starts_at", startsAt)
      .in("status", ["pending", "confirmed"])
      .maybeSingle();

    if (checkError) return res.status(500).json({ error: checkError.message });
    if (existing) return res.status(409).json({ error: "This venue is already booked at that time" });

    const { data, error } = await supabaseAdmin
      .from("venue_bookings")
      .insert({
        venue_id: venueId,
        user_id: req.user!.id,
        match_id: matchId || null,
        starts_at: startsAt,
        duration_minutes: Number(durationMinutes || 60),
        status: "confirmed",
      })
      .select("id, status")
      .single();

    if (error) return res.status(500).json({ error: error.message });
    return res.status(201).json({ booking: data });
  })
);

export default router;
