import { Router } from "express";
import { getSupabaseAdmin } from "../config/supabase";
import { requireAuth } from "../middleware/auth";
import { asyncHandler } from "../utils/async-handler";

const router = Router();

router.get(
  "/",
  requireAuth,
  asyncHandler(async (_req, res) => {
    const { data, error } = await getSupabaseAdmin()
      .from("matches")
      .select("id, sport, level, location, scheduled_at, max_players, current_players, status, host_user_id, venue_id")
      .gte("scheduled_at", new Date().toISOString())
      .order("scheduled_at", { ascending: true })
      .limit(30);

    if (error) return res.status(500).json({ error: error.message });
    return res.json({ matches: data || [] });
  })
);

router.post(
  "/",
  requireAuth,
  asyncHandler(async (req, res) => {
    const { sport, level, location, scheduledAt, maxPlayers, venueId } = req.body;

    if (!sport || !location || !scheduledAt || !maxPlayers) {
      return res.status(400).json({ error: "sport, location, scheduledAt, and maxPlayers are required" });
    }

    const supabaseAdmin = getSupabaseAdmin();

    const { data: match, error } = await supabaseAdmin
      .from("matches")
      .insert({
        host_user_id: req.user!.id,
        venue_id: venueId || null,
        sport,
        level: level || null,
        location,
        scheduled_at: scheduledAt,
        max_players: Number(maxPlayers),
        current_players: 1,
        status: "open",
      })
      .select("id, sport")
      .single();

    if (error || !match) {
      return res.status(500).json({ error: error?.message || "Could not create match" });
    }

    const { error: participantError } = await supabaseAdmin.from("match_participants").insert({
      match_id: match.id,
      user_id: req.user!.id,
      role: "host",
      status: "accepted",
    });

    if (participantError) return res.status(500).json({ error: participantError.message });
    return res.status(201).json({ match });
  })
);

router.post(
  "/:id/join",
  requireAuth,
  asyncHandler(async (req, res) => {
    const matchId = req.params.id;
    const supabaseAdmin = getSupabaseAdmin();

    const { data: match, error: matchError } = await supabaseAdmin
      .from("matches")
      .select("id, host_user_id, max_players, current_players, status")
      .eq("id", matchId)
      .single();

    if (matchError || !match) return res.status(404).json({ error: "Match not found" });
    if (match.host_user_id === req.user!.id) {
      return res.status(400).json({ error: "Host is already part of this match" });
    }
    if (match.status !== "open" || match.current_players >= match.max_players) {
      return res.status(400).json({ error: "This match is not open for joining" });
    }

    const { error: participantError } = await supabaseAdmin.from("match_participants").upsert({
      match_id: matchId,
      user_id: req.user!.id,
      role: "player",
      status: "accepted",
    });

    if (participantError) return res.status(500).json({ error: participantError.message });

    const nextCount = Math.min(match.max_players, match.current_players + 1);
    const nextStatus = nextCount >= match.max_players ? "full" : "open";

    const { error: updateError } = await supabaseAdmin
      .from("matches")
      .update({ current_players: nextCount, status: nextStatus })
      .eq("id", matchId);

    if (updateError) return res.status(500).json({ error: updateError.message });
    return res.json({ joined: true });
  })
);

router.post(
  "/:id/leave",
  requireAuth,
  asyncHandler(async (req, res) => {
    const matchId = req.params.id;
    const supabaseAdmin = getSupabaseAdmin();

    const { data: match, error: matchError } = await supabaseAdmin
      .from("matches")
      .select("id, host_user_id, current_players")
      .eq("id", matchId)
      .single();

    if (matchError || !match) return res.status(404).json({ error: "Match not found" });
    if (match.host_user_id === req.user!.id) {
      return res.status(400).json({ error: "Host should cancel the match instead of leaving" });
    }

    const { error } = await supabaseAdmin
      .from("match_participants")
      .update({ status: "left" })
      .eq("match_id", matchId)
      .eq("user_id", req.user!.id);

    if (error) return res.status(500).json({ error: error.message });

    await supabaseAdmin
      .from("matches")
      .update({ current_players: Math.max(1, match.current_players - 1), status: "open" })
      .eq("id", matchId);

    return res.json({ left: true });
  })
);

router.patch(
  "/:id/cancel",
  requireAuth,
  asyncHandler(async (req, res) => {
    const { data, error } = await getSupabaseAdmin()
      .from("matches")
      .update({ status: "cancelled" })
      .eq("id", req.params.id)
      .eq("host_user_id", req.user!.id)
      .select("id, status")
      .maybeSingle();

    if (error) return res.status(500).json({ error: error.message });
    if (!data) return res.status(404).json({ error: "Match not found or you are not the host" });
    return res.json({ match: data });
  })
);

router.patch(
  "/:id/complete",
  requireAuth,
  asyncHandler(async (req, res) => {
    const { data, error } = await getSupabaseAdmin()
      .from("matches")
      .update({ status: "completed" })
      .eq("id", req.params.id)
      .eq("host_user_id", req.user!.id)
      .select("id, status")
      .maybeSingle();

    if (error) return res.status(500).json({ error: error.message });
    if (!data) return res.status(404).json({ error: "Match not found or you are not the host" });
    return res.json({ match: data });
  })
);

router.delete(
  "/:id",
  requireAuth,
  asyncHandler(async (req, res) => {
    const { data, error } = await getSupabaseAdmin()
      .from("matches")
      .delete()
      .eq("id", req.params.id)
      .eq("host_user_id", req.user!.id)
      .select("id")
      .maybeSingle();

    if (error) return res.status(500).json({ error: error.message });
    if (!data) return res.status(404).json({ error: "Match not found or you are not the host" });
    return res.json({ deleted: true });
  })
);

export default router;
