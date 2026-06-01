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

async function attachVenueImages(supabase, rows) {
  if (!Array.isArray(rows) || rows.length === 0) {
    return [];
  }

  const venueIds = rows
    .map((row) => row?.id)
    .filter((id) => typeof id === "string" && id.length > 0);

  if (venueIds.length === 0) {
    return rows;
  }

  const { data: images, error } = await supabase
    .from("venue_images")
    .select("*")
    .in("venue_id", venueIds);

  if (error) {
    const code = String(error.code || "").toUpperCase();
    const message = String(error.message || "").toLowerCase();
    const missingTable =
      code === "PGRST205" ||
      message.includes("could not find the table 'public.venue_images'") ||
      (message.includes("venue_images") && message.includes("schema cache"));

    if (!missingTable) {
      console.error("[venues API] Failed to fetch venue images:", error);
    }

    return rows.map((row) => ({
      ...row,
      photos: Array.isArray(row.photos)
        ? row.photos.filter(Boolean)
        : row.image_url
        ? [row.image_url]
        : [],
    }));
  }

  const groupedImages = (images || []).reduce((acc, image) => {
    const venueId = String(image.venue_id || "");
    if (!venueId) return acc;
    if (!acc[venueId]) acc[venueId] = [];
    acc[venueId].push(image);
    return acc;
  }, {});

  return rows.map((row) => {
    const venueImages = (groupedImages[row.id] || [])
      .filter((image) => image?.image_url)
      .sort((a, b) => {
        if (a.is_cover && !b.is_cover) return -1;
        if (!a.is_cover && b.is_cover) return 1;
        const orderA = Number(a.display_order ?? 0);
        const orderB = Number(b.display_order ?? 0);
        if (orderA !== orderB) return orderA - orderB;
        return new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
      })
      .map((image) => image.image_url);

    const legacyPhotos = Array.isArray(row.photos)
      ? row.photos.filter(Boolean)
      : row.image_url
      ? [row.image_url]
      : [];

    return {
      ...row,
      photos: venueImages.length > 0 ? venueImages : legacyPhotos,
    };
  });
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

    return sendData(res, await attachVenueImages(req.supabase, data || []));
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

    const [venue] = await attachVenueImages(req.supabase, data ? [data] : []);
    return sendData(res, venue || null);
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

    return sendData(res, await attachVenueImages(req.supabase, data || []));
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
    return sendData(res, await attachVenueImages(req.supabase, venuesInRadius));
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

    return sendData(res, await attachVenueImages(req.supabase, data || []));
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

    const startsAt = new Date(req.body.startsAt);
    if (Number.isNaN(startsAt.getTime())) {
      return sendError(res, 400, "Invalid startsAt timestamp");
    }

    const slotDate = startsAt.toISOString().slice(0, 10);
    const slotTime = startsAt.toTimeString().slice(0, 8);

    const { data: slot, error: slotError } = await req.supabase
      .from("venue_slots")
      .select("*")
      .eq("venue_id", req.body.venueId)
      .eq("date", slotDate)
      .eq("start_time", slotTime)
      .maybeSingle();

    if (slotError) {
      return sendError(res, 500, "Failed to validate slot", slotError);
    }

    let resolvedSlot = slot;
    if (!resolvedSlot) {
      const { error: ensureError } = await req.supabase.rpc("ensure_venue_slots_for_date", {
        p_venue_id: req.body.venueId,
        p_date: slotDate,
      });

      if (ensureError) {
        return sendError(res, 500, "Failed to generate venue slots", ensureError);
      }

      const { data: createdSlot, error: createdSlotError } = await req.supabase
        .from("venue_slots")
        .select("*")
        .eq("venue_id", req.body.venueId)
        .eq("date", slotDate)
        .eq("start_time", slotTime)
        .maybeSingle();

      if (createdSlotError) {
        return sendError(res, 500, "Failed to validate slot", createdSlotError);
      }

      if (!createdSlot) {
        return sendError(res, 404, "Slot not available for booking");
      }

      resolvedSlot = createdSlot;
    }

    const { data, error } = await req.supabase.rpc("book_venue_slot_atomic", {
      slot_id_input: resolvedSlot.id,
      user_id_input: req.user.id,
    });

    if (error) {
      return sendError(res, 500, "Failed to create booking", error);
    }

    if (!data?.success) {
      return sendError(res, 400, data?.error || "Slot is unavailable or already booked");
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
