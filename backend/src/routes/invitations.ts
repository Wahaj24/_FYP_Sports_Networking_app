import { Router } from "express";
import { getSupabaseAdmin } from "../config/supabase";
import { requireAuth } from "../middleware/auth";
import { asyncHandler } from "../utils/async-handler";

const router = Router();

router.get(
  "/",
  requireAuth,
  asyncHandler(async (req, res) => {
    const { data, error } = await getSupabaseAdmin()
      .from("match_invitations")
      .select("id, match_id, sender_id, receiver_id, status, created_at, matches(id, sport, location, scheduled_at)")
      .eq("receiver_id", req.user!.id)
      .order("created_at", { ascending: false });

    if (error) return res.status(500).json({ error: error.message });
    return res.json({ invitations: data || [] });
  })
);

router.post(
  "/",
  requireAuth,
  asyncHandler(async (req, res) => {
    const { matchId, receiverId } = req.body;

    if (!matchId || !receiverId) {
      return res.status(400).json({ error: "matchId and receiverId are required" });
    }

    const { data, error } = await getSupabaseAdmin()
      .from("match_invitations")
      .insert({
        match_id: matchId,
        sender_id: req.user!.id,
        receiver_id: receiverId,
        status: "pending",
      })
      .select("id, status")
      .single();

    if (error) return res.status(500).json({ error: error.message });
    return res.status(201).json({ invitation: data });
  })
);

router.patch(
  "/:id",
  requireAuth,
  asyncHandler(async (req, res) => {
    const { status } = req.body;

    if (!["accepted", "declined"].includes(status)) {
      return res.status(400).json({ error: "status must be accepted or declined" });
    }

    const supabaseAdmin = getSupabaseAdmin();
    const { data: invitation, error } = await supabaseAdmin
      .from("match_invitations")
      .update({ status })
      .eq("id", req.params.id)
      .eq("receiver_id", req.user!.id)
      .select("id, match_id, status")
      .maybeSingle();

    if (error) return res.status(500).json({ error: error.message });
    if (!invitation) return res.status(404).json({ error: "Invitation not found" });

    if (status === "accepted") {
      await supabaseAdmin.from("match_participants").upsert({
        match_id: invitation.match_id,
        user_id: req.user!.id,
        role: "player",
        status: "accepted",
      });
    }

    return res.json({ invitation });
  })
);

export default router;
