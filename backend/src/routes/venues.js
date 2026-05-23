import express from "express";
import {
  asyncHandler,
  requireFields,
  sendData,
  sendError,
  toNumber,
} from "../utils/http.js";

const router = express.Router();

function toRad(degrees) {
  return (degrees * Math.PI) / 180;
}

router.get(
  "/venues",
  asyncHandler(async (req, res) => {
    const { data, error } = await req.supabase
      .from("venues")
      .select("*")
      .order("rating", { ascending: false });

    if (error) {
      return sendError(res, 500, "Failed to fetch venues", error);
    }

    return sendData(res, data || []);
  })
);

router.get(
  "/venues/:id",
  asyncHandler(async (req, res) => {
    const { data, error } = await req.supabase
      .from("venues")
      .select("*")
      .eq("id", req.params.id)
      .single();

    if (error) {
      return sendError(res, 404, "Venue not found", error);
    }

    return sendData(res, data);
  })
);

router.get(
  "/venues/search",
  asyncHandler(async (req, res) => {
    const sport = String(req.query.sport || "").trim();
    const city = String(req.query.city || "").trim();
    const minRating = toNumber(req.query.minRating, null);

    let query = req.supabase.from("venues").select("*");

    if (sport) query = query.contains("sports", [sport]);
    if (city) query = query.eq("city", city);
    if (minRating !== null) query = query.gte("rating", minRating);

    const { data, error } = await query.order("rating", { ascending: false });
    if (error) {
      return sendError(res, 500, "Failed to search venues", error);
    }

    return sendData(res, data || []);
  })
);

router.get(
  "/venues/near",
  asyncHandler(async (req, res) => {
    const latitude = toNumber(req.query.latitude, null);
    const longitude = toNumber(req.query.longitude, null);
    const radiusKm = toNumber(req.query.radiusKm, 10);

    if (latitude === null || longitude === null) {
      return sendError(res, 400, "Missing latitude or longitude");
    }

    const { data, error } = await req.supabase
      .from("venues")
      .select("*")
      .not("latitude", "is", null)
      .not("longitude", "is", null);

    if (error) {
      return sendError(res, 500, "Failed to fetch venues", error);
    }

    const venuesInRadius = (data || []).filter((venue) => {
      if (!venue.latitude || !venue.longitude) return false;
      const R = 6371;
      const dLat = toRad(Number(venue.latitude) - latitude);
      const dLon = toRad(Number(venue.longitude) - longitude);
      const a =
        Math.sin(dLat / 2) * Math.sin(dLat / 2) +
        Math.cos(toRad(latitude)) *
          Math.cos(toRad(Number(venue.latitude))) *
          Math.sin(dLon / 2) *
          Math.sin(dLon / 2);
      const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
      const distance = R * c;
      return distance <= radiusKm;
    });

    venuesInRadius.sort((a, b) => (b.rating || 0) - (a.rating || 0));
    return sendData(res, venuesInRadius);
  })
);

router.get(
  "/venues/popular",
  asyncHandler(async (req, res) => {
    const limit = toNumber(req.query.limit, 10);
    const { data, error } = await req.supabase
      .from("venues")
      .select("*")
      .order("rating", { ascending: false })
      .limit(limit);

    if (error) {
      return sendError(res, 500, "Failed to fetch popular venues", error);
    }

    return sendData(res, data || []);
  })
);

router.get(
  "/venues/sports",
  asyncHandler(async (req, res) => {
    const { data, error } = await req.supabase
      .from("venues")
      .select("sports");

    if (error) {
      return sendError(res, 500, "Failed to fetch sports", error);
    }

    const sportsSet = new Set();
    (data || []).forEach((venue) => {
      if (Array.isArray(venue.sports)) {
        venue.sports.forEach((sport) => sportsSet.add(sport));
      }
    });

    return sendData(res, Array.from(sportsSet).sort());
  })
);

router.post(
  "/venue-bookings",
  asyncHandler(async (req, res) => {
    const missing = requireFields(req.body, [
      "venueId",
      "startsAt",
      "durationMinutes",
    ]);
    if (missing.length > 0) {
      return sendError(res, 400, `Missing fields: ${missing.join(", ")}`);
    }

    const { data: existing, error: checkError } = await req.supabase
      .from("venue_bookings")
      .select("id")
      .eq("venue_id", req.body.venueId)
      .eq("starts_at", req.body.startsAt)
      .in("status", ["pending", "confirmed"])
      .maybeSingle();

    if (checkError) {
      return sendError(res, 500, "Failed to validate booking", checkError);
    }

    if (existing) {
      return sendError(res, 400, "This venue is already booked at that time");
    }

    const { data, error } = await req.supabase
      .from("venue_bookings")
      .insert({
        venue_id: req.body.venueId,
        user_id: req.user.id,
        match_id: req.body.matchId ?? null,
        starts_at: req.body.startsAt,
        duration_minutes: req.body.durationMinutes,
        status: "confirmed",
      })
      .select("id, status")
      .single();

    if (error) {
      return sendError(res, 500, "Failed to create booking", error);
    }

    return sendData(res, data, 201);
  })
);

router.get(
  "/venue-bookings",
  asyncHandler(async (req, res) => {
    const { data, error } = await req.supabase
      .from("venue_bookings")
      .select("id, venue_id, match_id, slot_id, starts_at, duration_minutes, status, total_price, payment_status, created_at, cancelled_at, cancel_reason, cancelled_by")
      .order("starts_at", { ascending: true });

    if (error) {
      return sendError(res, 500, "Failed to fetch bookings", error);
    }

    return sendData(res, data || []);
  })
);

export default router;
