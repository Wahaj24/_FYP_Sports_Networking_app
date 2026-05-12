import { Router } from "express";
import { getSupabaseAdmin } from "../config/supabase";
import { requireAuth } from "../middleware/auth";
import { asyncHandler } from "../utils/async-handler";

const router = Router();

async function isRoomMember(roomId: string, userId: string) {
  const { data } = await getSupabaseAdmin()
    .from("chat_room_members")
    .select("id")
    .eq("room_id", roomId)
    .eq("user_id", userId)
    .maybeSingle();

  return Boolean(data);
}

router.get(
  "/conversations",
  requireAuth,
  asyncHandler(async (req, res) => {
    const { data, error } = await getSupabaseAdmin()
      .from("chat_room_members")
      .select("chat_rooms(id, type, name, match_id, created_at)")
      .eq("user_id", req.user!.id)
      .order("created_at", { ascending: false });

    if (error) return res.status(500).json({ error: error.message });

    const conversations = ((data as any[]) || [])
      .map((row) => row.chat_rooms)
      .filter(Boolean)
      .flat();

    return res.json({ conversations });
  })
);

router.get(
  "/:id/messages",
  requireAuth,
  asyncHandler(async (req, res) => {
    const roomId = String(req.params.id);

    if (!(await isRoomMember(roomId, req.user!.id))) {
      return res.status(403).json({ error: "You are not a member of this conversation" });
    }

    const { data, error } = await getSupabaseAdmin()
      .from("chat_messages")
      .select("id, room_id, sender_id, content, created_at")
      .eq("room_id", roomId)
      .order("created_at", { ascending: true });

    if (error) return res.status(500).json({ error: error.message });
    return res.json({ messages: data || [] });
  })
);

router.post(
  "/conversation",
  requireAuth,
  asyncHandler(async (req, res) => {
    const { otherUserId, matchId, name } = req.body;
    const supabaseAdmin = getSupabaseAdmin();

    if (otherUserId) {
      const { data: myRooms } = await supabaseAdmin
        .from("chat_room_members")
        .select("room_id, chat_rooms!inner(id, type)")
        .eq("user_id", req.user!.id)
        .eq("chat_rooms.type", "direct");

      const roomIds = ((myRooms as any[]) || []).map((row) => row.room_id);
      if (roomIds.length > 0) {
        const { data: existing } = await supabaseAdmin
          .from("chat_room_members")
          .select("room_id")
          .eq("user_id", otherUserId)
          .in("room_id", roomIds)
          .maybeSingle();

        if (existing?.room_id) return res.json({ conversation: { id: existing.room_id } });
      }

      const { data: room, error: roomError } = await supabaseAdmin
        .from("chat_rooms")
        .insert({ type: "direct", created_by: req.user!.id })
        .select("id")
        .single();

      if (roomError || !room) return res.status(500).json({ error: roomError?.message || "Could not create conversation" });

      const { error: memberError } = await supabaseAdmin.from("chat_room_members").insert([
        { room_id: room.id, user_id: req.user!.id },
        { room_id: room.id, user_id: otherUserId },
      ]);

      if (memberError) return res.status(500).json({ error: memberError.message });
      return res.status(201).json({ conversation: room });
    }

    if (matchId) {
      const { data: room, error } = await supabaseAdmin
        .from("chat_rooms")
        .insert({ type: "group", match_id: matchId, name: name || "Match Chat", created_by: req.user!.id })
        .select("id")
        .single();

      if (error || !room) return res.status(500).json({ error: error?.message || "Could not create conversation" });
      await supabaseAdmin.from("chat_room_members").insert({ room_id: room.id, user_id: req.user!.id });
      return res.status(201).json({ conversation: room });
    }

    return res.status(400).json({ error: "otherUserId or matchId is required" });
  })
);

export default router;
