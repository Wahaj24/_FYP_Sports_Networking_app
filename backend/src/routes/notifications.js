import express from "express";
import { asyncHandler, sendData, sendError } from "../utils/http.js";

const router = express.Router();

router.get(
  "/notifications",
  asyncHandler(async (req, res) => {
    const { data, error } = await req.supabase
      .from("notifications")
      .select("*")
      .eq("user_id", req.user.id)
      .order("created_at", { ascending: false })
      .limit(50);

    if (error) {
      return sendError(res, 500, "Failed to fetch notifications", error);
    }

    return sendData(res, data || []);
  })
);

router.post(
  "/notifications/:id/read",
  asyncHandler(async (req, res) => {
    const { data, error } = await req.supabase
      .from("notifications")
      .update({ is_read: true })
      .eq("id", req.params.id)
      .select("id, is_read")
      .single();

    if (error) {
      return sendError(res, 500, "Failed to update notification", error);
    }

    return sendData(res, data);
  })
);

router.post(
  "/notifications/read-all",
  asyncHandler(async (req, res) => {
    const { error } = await req.supabase
      .from("notifications")
      .update({ is_read: true })
      .eq("user_id", req.user.id)
      .eq("is_read", false);

    if (error) {
      return sendError(res, 500, "Failed to update notifications", error);
    }

    return sendData(res, { updated: true });
  })
);

export default router;
