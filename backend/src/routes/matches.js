import express from "express";
import { createServiceClient } from "../supabase.js";
import {
  asyncHandler,
  requireFields,
  sendData,
  sendError,
  toNumber,
} from "../utils/http.js";

const router = express.Router();

async function getMatchById(supabase, matchId) {
  return supabase
    .from("matches")
    .select(
      "id, sport, level, location, scheduled_at, max_players, current_players, status, host_user_id, venue_id, title, description, profiles:host_user_id(id, full_name, username, avatar_url)"
    )
    .eq("id", matchId)
    .single();
}

async function updateMatchRequestCancellation(supabase, matchId, requesterId, nextCancelCount) {
  let result = await supabase
    .from("match_requests")
    .update({
      status: "cancelled",
      cancelled_at: new Date().toISOString(),
      cancel_count: nextCancelCount,
    })
    .eq("match_id", matchId)
    .eq("requester_id", requesterId)
    .eq("status", "pending");

  const errorMessage = String(result.error?.message ?? "").toLowerCase();
  if (
    result.error &&
    ["updated_at", "cancelled_at", "cancel_count"].some((column) =>
      errorMessage.includes(column)
    )
  ) {
    result = await supabase
      .from("match_requests")
      .update({ status: "cancelled" })
      .eq("match_id", matchId)
      .eq("requester_id", requesterId)
      .eq("status", "pending");
  }

  return result;
}

async function getUserMatchRequestRows(supabase, matchId, requesterId) {
  return supabase
    .from("match_requests")
    .select("*")
    .eq("match_id", matchId)
    .eq("requester_id", requesterId)
    .order("created_at", { ascending: false })
    .limit(25);
}

router.post(
  "/",
  asyncHandler(async (req, res) => {
    const missing = requireFields(req.body, [
      "sport",
      "location",
      "scheduledAt",
      "maxPlayers",
    ]);
    if (missing.length > 0) {
      return sendError(res, 400, `Missing fields: ${missing.join(", ")}`);
    }

    const payload = {
      host_user_id: req.user.id,
      venue_id: req.body.venueId ?? null,
      sport: req.body.sport,
      level: req.body.level ?? null,
      location: req.body.location,
      scheduled_at: req.body.scheduledAt,
      max_players: req.body.maxPlayers,
      current_players: 1,
      status: "open",
      title: req.body.title ?? null,
      description: req.body.description ?? null,
    };

    const { data: match, error } = await req.supabase
      .from("matches")
      .insert(payload)
      .select("id, sport")
      .single();

    if (error || !match) {
      return sendError(res, 500, "Failed to create match", error);
    }

    const { error: participantError } = await req.supabase
      .from("match_participants")
      .insert({
        match_id: match.id,
        user_id: req.user.id,
        role: "host",
        status: "accepted",
      });

    if (participantError) {
      return sendError(res, 500, "Failed to add host participant", participantError);
    }

    const { data: room, error: roomError } = await req.supabase
      .from("chat_rooms")
      .insert({
        type: "group",
        name: `${req.body.sport} Match`,
        match_id: match.id,
        created_by: req.user.id,
      })
      .select("id")
      .single();

    if (!roomError && room) {
      await req.supabase.from("chat_room_members").insert({
        room_id: room.id,
        user_id: req.user.id,
      });
    }

    return sendData(res, match, 201);
  })
);

router.get(
  "/upcoming",
  asyncHandler(async (req, res) => {
    const limit = toNumber(req.query.limit, 8);
    const { data, error } = await req.supabase
      .from("matches")
      .select(
        "id, sport, level, location, scheduled_at, max_players, current_players, status, host_user_id, venue_id, profiles:host_user_id(id, full_name, username, avatar_url)"
      )
      .gte("scheduled_at", new Date().toISOString())
      .order("scheduled_at", { ascending: true })
      .limit(limit);

    if (error) {
      return sendError(res, 500, "Failed to fetch upcoming matches", error);
    }

    return sendData(res, data || []);
  })
);

router.get(
  "/:id",
  asyncHandler(async (req, res) => {
    const { data, error } = await getMatchById(req.supabase, req.params.id);
    if (error || !data) {
      return sendError(res, 404, "Match not found", error);
    }

    return sendData(res, data);
  })
);

router.get(
  "/:id/participants",
  asyncHandler(async (req, res) => {
    const { data, error } = await req.supabase
      .from("match_participants")
      .select(
        "id, match_id, user_id, role, status, profiles(id, full_name, avatar_url, rating, skill_level)"
      )
      .eq("match_id", req.params.id)
      .eq("status", "accepted")
      .order("created_at", { ascending: true });

    if (error) {
      return sendError(res, 500, "Failed to fetch participants", error);
    }

    return sendData(res, data || []);
  })
);

router.post(
  "/:id/requests",
  asyncHandler(async (req, res) => {
    const matchId = req.params.id;
    const { data: match, error: matchError } = await getMatchById(
      req.supabase,
      matchId
    );

    if (matchError || !match) {
      return sendError(res, 404, "Match not found", matchError);
    }

    if (!["open", "upcoming"].includes(match.status)) {
      return sendError(res, 400, "This match is not open for joining");
    }

    if (match.host_user_id === req.user.id) {
      return sendError(res, 400, "You are the host of this match");
    }

    if ((match.current_players || 0) >= match.max_players) {
      return sendError(res, 400, "This match is full");
    }

    const { data: existingParticipant } = await req.supabase
      .from("match_participants")
      .select("id")
      .eq("match_id", matchId)
      .eq("user_id", req.user.id)
      .eq("status", "accepted")
      .maybeSingle();

    if (existingParticipant) {
      return sendError(res, 400, "You already joined this match");
    }

    const { data: latestRequest, error: latestRequestError } = await req.supabase
      .from("match_requests")
      .select("*")
      .eq("match_id", matchId)
      .eq("requester_id", req.user.id)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (latestRequestError) {
      return sendError(res, 500, "Failed to check existing join requests", latestRequestError);
    }

    if (latestRequest?.status === "pending") {
      return sendError(res, 400, "Your request is already pending");
    }

    if (latestRequest?.status === "accepted") {
      return sendError(res, 400, "You already joined this match");
    }

    if ((latestRequest?.cancel_count || 0) >= 2) {
      return sendError(res, 400, "You can no longer request this match after multiple cancellations");
    }

    const requestPayload = {
      match_id: matchId,
      requester_id: req.user.id,
      status: "pending",
    };

    const requestQuery = latestRequest
      ? req.supabase
          .from("match_requests")
          .update(requestPayload)
          .eq("id", latestRequest.id)
          .select()
          .single()
      : req.supabase
          .from("match_requests")
          .insert(requestPayload)
          .select()
          .single();

    const { data, error } = await requestQuery;

    if (error) {
      return sendError(res, 500, "Failed to create join request", error);
    }

    return sendData(res, data, 201);
  })
);

router.get(
  "/:id/requests",
  asyncHandler(async (req, res) => {
    const { data, error } = await req.supabase
      .from("match_requests")
      .select("*, profiles(id, full_name, avatar_url, rating, skill_level)")
      .eq("match_id", req.params.id)
      .order("created_at", { ascending: false });

    if (error) {
      return sendError(res, 500, "Failed to fetch join requests", error);
    }

    return sendData(res, data || []);
  })
);

router.post(
  "/:id/requests/cancel",
  asyncHandler(async (req, res) => {
    const matchId = req.params.id;
    const serviceClient = createServiceClient() ?? req.supabase;

    const { data: rpcData, error: rpcError } = await serviceClient.rpc(
      "cancel_match_request_atomic",
      {
        match_id_input: matchId,
        user_id_input: req.user.id,
      }
    );

    if (!rpcError) {
      if (rpcData?.success) {
        return sendData(res, rpcData);
      }
      if (rpcData?.error === "not_active") {
        return sendError(res, 400, "This request is no longer active.");
      }
    }

    const { data: requestRows, error: requestRowsError } = await getUserMatchRequestRows(
      serviceClient,
      matchId,
      req.user.id
    );

    if (requestRowsError) {
      return sendError(res, 500, "Failed to load join request", requestRowsError);
    }

    const rows = requestRows || [];
    const activePending = rows.find((row) => row.status === "pending");
    if (!activePending) {
      return sendError(res, 400, "This request is no longer active");
    }

    const explicitCancelCount = rows.reduce((maxCount, row) => {
      const value = Number(row.cancel_count || 0);
      return Number.isFinite(value) ? Math.max(maxCount, value) : maxCount;
    }, 0);
    const fallbackCancelledCount = rows.filter((row) => row.status === "cancelled").length;
    const nextCancelCount =
      (explicitCancelCount > 0 ? explicitCancelCount : fallbackCancelledCount) + 1;

    const { data, error } = await updateMatchRequestCancellation(
      serviceClient,
      matchId,
      req.user.id,
      nextCancelCount
    );

    if (error) {
      return sendError(res, 500, "Failed to cancel join request", error);
    }

    const { data: latestRows, error: latestRowsError } = await getUserMatchRequestRows(
      serviceClient,
      matchId,
      req.user.id
    );

    if (latestRowsError) {
      return sendError(res, 500, "Failed to verify join request cancellation", latestRowsError);
    }

    const stillPending = (latestRows || []).some((row) => row.status === "pending");
    if (stillPending) {
      return sendError(res, 400, "Could not cancel this request right now. Please try again.");
    }

    return sendData(res, latestRows || []);
  })
);

router.post(
  "/:id/requests/:requestId/respond",
  asyncHandler(async (req, res) => {
    const missing = requireFields(req.body, ["status"]);
    if (missing.length > 0) {
      return sendError(res, 400, "Missing status");
    }

    const status = req.body.status;
    if (status !== "accepted" && status !== "rejected") {
      return sendError(res, 400, "Invalid status");
    }

    const { data: request, error: requestError } = await req.supabase
      .from("match_requests")
      .select("id, requester_id, status")
      .eq("id", req.params.requestId)
      .single();

    if (requestError || !request) {
      return sendError(res, 404, "Request not found", requestError);
    }

    if (request.status !== "pending") {
      return sendError(res, 400, "This request is no longer active");
    }

    if (status === "accepted") {
      const { data: existingParticipant } = await req.supabase
        .from("match_participants")
        .select("id")
        .eq("match_id", req.params.id)
        .eq("user_id", request.requester_id)
        .eq("status", "accepted")
        .maybeSingle();

      if (existingParticipant) {
        return sendError(res, 400, "This player already joined the match");
      }
    }

    if (status === "accepted") {
      const { data: rows, error: joinError } = await req.supabase
        .rpc("join_match_atomic", {
          match_id_input: req.params.id,
          user_id_input: request.requester_id,
        });

      const joinResult = Array.isArray(rows) ? rows[0] ?? null : rows ?? null;

      if (joinError || !joinResult?.success) {
        return sendError(
          res,
          400,
          joinError?.message || joinResult?.message || "Failed to accept join request"
        );
      }
    }

    const { data: updatedRequest, error: updateError } = await req.supabase
      .from("match_requests")
      .update({ status })
      .eq("id", req.params.requestId)
      .eq("status", "pending")
      .select()
      .single();

    if (updateError || !updatedRequest) {
      return sendError(res, 404, "Request not found", updateError);
    }

    return sendData(res, updatedRequest);
  })
);

router.post(
  "/:id/leave",
  asyncHandler(async (req, res) => {
    const matchId = req.params.id;
    const { data: match } = await getMatchById(req.supabase, matchId);

    if (match?.host_user_id === req.user.id) {
      return sendError(res, 400, "Hosts should cancel the match instead of leaving");
    }

    const { error } = await req.supabase
      .from("match_participants")
      .update({ status: "left" })
      .eq("match_id", matchId)
      .eq("user_id", req.user.id);

    if (error) {
      return sendError(res, 500, "Failed to leave match", error);
    }

    if (match) {
      const nextCount = Math.max(1, (match.current_players || 1) - 1);
      await req.supabase
        .from("matches")
        .update({ current_players: nextCount, status: "open" })
        .eq("id", matchId);
    }

    return sendData(res, { left: true });
  })
);

router.patch(
  "/:id/status",
  asyncHandler(async (req, res) => {
    const missing = requireFields(req.body, ["status"]);
    if (missing.length > 0) {
      return sendError(res, 400, "Missing status");
    }

    const status = req.body.status;
    if (status !== "cancelled" && status !== "completed") {
      return sendError(res, 400, "Invalid status");
    }

    const updatePayload = { status };
    if (status === "cancelled") {
      updatePayload.cancelled_by = "host";
      if (req.body.cancelReason) {
        updatePayload.cancel_reason = req.body.cancelReason;
      }
    }

    const { data, error } = await req.supabase
      .from("matches")
      .update(updatePayload)
      .eq("id", req.params.id)
      .select("id, status, cancel_reason, cancelled_by")
      .single();

    if (error) {
      return sendError(res, 500, "Failed to update match", error);
    }

    return sendData(res, data);
  })
);

router.post(
  "/:id/invites",
  asyncHandler(async (req, res) => {
    const missing = requireFields(req.body, ["receiverId"]);
    if (missing.length > 0) {
      return sendError(res, 400, "Missing receiverId");
    }

    const { data, error } = await req.supabase.from("match_invites").insert({
      match_id: req.params.id,
      invited_by: req.user.id,
      invited_user_id: req.body.receiverId,
      status: "pending",
    });

    if (error) {
      return sendError(res, 500, "Failed to create invite", error);
    }

    return sendData(res, data, 201);
  })
);

router.get(
  "/invites",
  asyncHandler(async (req, res) => {
    const { data, error } = await req.supabase
      .from("match_invites")
      .select("*, matches(*), profiles!invited_by(*)")
      .eq("invited_user_id", req.user.id)
      .eq("status", "pending")
      .order("created_at", { ascending: false });

    if (error) {
      return sendError(res, 500, "Failed to fetch invites", error);
    }

    return sendData(res, data || []);
  })
);

router.post(
  "/:id/invites/:inviteId/respond",
  asyncHandler(async (req, res) => {
    const missing = requireFields(req.body, ["status"]);
    if (missing.length > 0) {
      return sendError(res, 400, "Missing status");
    }

    const status = req.body.status;
    if (status !== "accepted" && status !== "rejected") {
      return sendError(res, 400, "Invalid status");
    }

    const dbStatus = status === "rejected" ? "declined" : status;
    const { data: invite, error: inviteError } = await req.supabase
      .from("match_invites")
      .update({ status: dbStatus })
      .eq("id", req.params.inviteId)
      .select()
      .single();

    if (inviteError || !invite) {
      return sendError(res, 404, "Invite not found", inviteError);
    }

    if (status === "accepted") {
      const { data: rows, error: joinError } = await req.supabase
        .rpc("join_match_atomic", {
          match_id_input: req.params.id,
          user_id_input: invite.invited_user_id,
        });

      const joinResult = Array.isArray(rows) ? rows[0] ?? null : rows ?? null;

      if (joinError || !joinResult?.success) {
        return sendError(
          res,
          400,
          joinError?.message || joinResult?.message || "Failed to accept invite"
        );
      }
    }

    return sendData(res, invite);
  })
);

router.get(
  "/stats/dashboard",
  asyncHandler(async (req, res) => {
    const [hosted, joined, upcoming] = await Promise.all([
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
        .select("matches!inner(id,scheduled_at)", { count: "exact", head: true })
        .eq("user_id", req.user.id)
        .eq("status", "accepted")
        .gte("matches.scheduled_at", new Date().toISOString()),
    ]);

    return sendData(res, {
      hosted: hosted.count || 0,
      joined: joined.count || 0,
      upcoming: upcoming.count || 0,
    });
  })
);

export default router;
