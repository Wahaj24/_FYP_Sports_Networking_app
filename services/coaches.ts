import { supabase } from "@/utils/supabase";
import { isUserBlocked } from "@/services/safety";
import { createNotification } from "@/services/notifications";
import { Coach, CoachAvailabilitySlot, CoachBooking, CoachVenue } from "@/types/coaches";

export async function getCoaches(filters?: { sport?: string; city?: string; verifiedOnly?: boolean; search?: string }) {
  let query = supabase.from("coaches").select("*, profiles:user_id(full_name, avatar_url), club:clubs(name)");

  query = query.eq("status", "active");

  if (filters?.verifiedOnly) {
    query = query.eq("verified", true);
  }
  if (filters?.sport) {
    query = query.ilike("sport", `%${filters.sport}%`);
  }
  if (filters?.city) {
    query = query.ilike("city", `%${filters.city}%`);
  }
  if (filters?.search) {
    query = query.or(`full_name.ilike.%${filters.search}%,city.ilike.%${filters.search}%,sport.ilike.%${filters.search}%`);
  }

  // Order verified first, then by rating
  const { data, error } = await query
    .order("verified", { ascending: false })
    .order("rating", { ascending: false });
  return { data: (data as Coach[]) || [], error };
}

export async function getCoachById(coachId: string) {
  const { data, error } = await supabase
    .from("coaches")
    .select("*, club:clubs(name), main_venue:venues(*), profiles:user_id(full_name, avatar_url)")
    .eq("id", coachId)
    .single();
  return { data, error };
}

export async function getCoachVenues(coachId: string) {
  const { data, error } = await supabase
    .from("coach_venues")
    .select("*, venue:venues(*)")
    .eq("coach_id", coachId);
  return { data, error };
}

export async function getCoachAvailability(coachId: string, date: string) {
  const { data, error } = await supabase
    .from("coach_availability_slots")
    .select("*")
    .eq("coach_id", coachId)
    .eq("date", date)
    .eq("status", "available")
    .order("start_time", { ascending: true });
  return { data: (data as CoachAvailabilitySlot[]) || [], error };
}

export async function bookCoachSession(payload: { coachId: string; slotId: string; venueId?: string }) {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: new Error("Not authenticated") };

  // 1. Fetch coach and check blocking
  const { data: coach } = await supabase.from("coaches").select("user_id, status").eq("id", payload.coachId).single();
  if (!coach || coach.status !== "active") return { error: new Error("Coach is unavailable") };
  if (coach.user_id) {
    const { data: blocked } = await isUserBlocked(coach.user_id);
    if (blocked) return { error: new Error("Cannot book session with this coach") };
  }

  // 2. Fetch slot and verify available
  const { data: slot } = await supabase.from("coach_availability_slots").select("*").eq("id", payload.slotId).single();
  if (!slot || slot.status !== "available" || slot.coach_id !== payload.coachId) {
    return { error: new Error("Slot is no longer available") };
  }

  // 3. Conflict prevention check: Ensure no overlapping booking exists for this slot ID
  const { data: existingBooking } = await supabase
    .from("coach_bookings")
    .select("id")
    .eq("slot_id", payload.slotId)
    .neq("booking_status", "cancelled")
    .maybeSingle();

  if (existingBooking) {
    return { error: new Error("Slot is already booked") };
  }

  // 4. Create booking
  const { data: booking, error: bookingError } = await supabase
    .from("coach_bookings")
    .insert({
      coach_id: payload.coachId,
      user_id: user.id,
      slot_id: payload.slotId,
      venue_id: payload.venueId || null,
      booking_date: slot.date,
      start_time: slot.start_time,
      end_time: slot.end_time,
      booking_status: "confirmed", // Auto-confirming for MVP, can be pending
      payment_status: "unpaid",
    })
    .select("*")
    .single();

  if (bookingError) return { error: bookingError };

  // 5. Update slot status
  await supabase
    .from("coach_availability_slots")
    .update({ status: "booked" })
    .eq("id", payload.slotId);

  // 6. Notify Coach
  if (coach.user_id) {
    await createNotification({
      userId: coach.user_id,
      type: "match_joined", // Reuse icon
      title: "New Session Booked",
      message: `A new session has been booked for ${slot.date} at ${slot.start_time}.`,
      relatedId: payload.coachId,
    });
  }

  return { data: booking, error: null };
}

export async function cancelCoachBooking(bookingId: string) {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: new Error("Not authenticated") };

  // Fetch booking
  const { data: booking } = await supabase.from("coach_bookings").select("*").eq("id", bookingId).single();
  if (!booking) return { error: new Error("Booking not found") };

  // Authorization check (user who booked or coach themselves)
  let authorized = false;
  if (booking.user_id === user.id) authorized = true;
  else {
    const { data: coach } = await supabase.from("coaches").select("user_id").eq("id", booking.coach_id).single();
    if (coach && coach.user_id === user.id) authorized = true;
  }

  if (!authorized) return { error: new Error("Unauthorized to cancel this booking") };

  // Update booking
  const { error } = await supabase
    .from("coach_bookings")
    .update({ booking_status: "cancelled" })
    .eq("id", bookingId);

  if (error) return { error };

  // Free up the slot
  await supabase
    .from("coach_availability_slots")
    .update({ status: "available" })
    .eq("id", booking.slot_id);

  // Notify the other party
  const { data: coach } = await supabase.from("coaches").select("user_id").eq("id", booking.coach_id).single();
  const notifyUserId = user.id === booking.user_id ? coach?.user_id : booking.user_id;
  
  if (notifyUserId) {
    await createNotification({
      userId: notifyUserId,
      type: "booking_cancelled",
      title: "Session Cancelled",
      message: `The coaching session on ${booking.booking_date} at ${booking.start_time} was cancelled.`,
      relatedId: booking.coach_id,
    });
  }

  return { error: null };
}

export async function getMyCoachBookings(userId: string) {
  const { data, error } = await supabase
    .from("coach_bookings")
    .select("*, coach:coaches(full_name, sport, avatar_url), venue:venues(name)")
    .eq("user_id", userId)
    .order("booking_date", { ascending: false })
    .order("start_time", { ascending: false });
  return { data, error };
}
