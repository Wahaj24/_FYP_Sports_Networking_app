import { supabase } from "@/utils/supabase";
import { isUserBlocked } from "@/services/safety";
import { createNotification } from "@/services/notifications";
import { Club, ClubEvent, ClubEventParticipant, ClubMember, ClubVenue } from "@/types/clubs";

export async function getClubs(filters?: { sport?: string; city?: string; activeOnly?: boolean; search?: string }) {
  let query = supabase.from("clubs").select("*");

  if (filters?.activeOnly !== false) {
    query = query.eq("status", "active");
  }
  if (filters?.sport) {
    query = query.ilike("sport", `%${filters.sport}%`);
  }
  if (filters?.city) {
    query = query.ilike("city", `%${filters.city}%`);
  }
  if (filters?.search) {
    query = query.or(`name.ilike.%${filters.search}%,city.ilike.%${filters.search}%,sport.ilike.%${filters.search}%`);
  }

  const { data, error } = await query.order("created_at", { ascending: false });
  return { data: (data as Club[]) || [], error };
}

export async function getClubById(clubId: string) {
  const { data, error } = await supabase
    .from("clubs")
    .select("*, main_venue:venues(*)")
    .eq("id", clubId)
    .single();
  return { data, error };
}

export async function getClubVenues(clubId: string) {
  const { data, error } = await supabase
    .from("club_venues")
    .select("*, venue:venues(*)")
    .eq("club_id", clubId);
  return { data, error };
}

export async function requestJoinClub(clubId: string) {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: new Error("Not authenticated") };

  // Check if club is active and under capacity
  const { data: club } = await supabase.from("clubs").select("status, max_members, current_members, created_by").eq("id", clubId).single();
  if (!club || club.status !== "active") return { error: new Error("Club is unavailable") };
  if (club.max_members && club.current_members >= club.max_members) {
    return { error: new Error("Club is full") };
  }

  // Check blocking relationship with club creator
  const { data: isBlocked } = await isUserBlocked(club.created_by);
  if (isBlocked) {
    return { error: new Error("Cannot join this club") };
  }

  const { data, error } = await supabase
    .from("club_members")
    .insert({
      club_id: clubId,
      user_id: user.id,
      status: "pending",
      role: "member",
    })
    .select("*")
    .single();

  if (!error && data) {
    // Notify admin
    await createNotification({
      userId: club.created_by,
      type: "match_invite", // using existing types as proxy, or we can use a new type
      title: "New Club Join Request",
      message: "Someone has requested to join your club.",
      relatedId: clubId,
    });
  }

  return { data, error };
}

export async function cancelJoinRequest(clubId: string) {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: new Error("Not authenticated") };

  const { error } = await supabase
    .from("club_members")
    .delete()
    .eq("club_id", clubId)
    .eq("user_id", user.id)
    .eq("status", "pending");

  return { error };
}

export async function getMyClubs(userId: string) {
  const { data, error } = await supabase
    .from("club_members")
    .select("*, club:clubs(*)")
    .eq("user_id", userId)
    .neq("status", "removed");
  return { data, error };
}

export async function getClubMembers(clubId: string) {
  const { data, error } = await supabase
    .from("club_members")
    .select("*, profile:profiles(id, full_name, avatar_url, city, sport:favorite_sport)")
    .eq("club_id", clubId);
  return { data, error };
}

export async function getClubEvents(clubId: string) {
  const { data, error } = await supabase
    .from("club_events")
    .select("*, venue:venues(*)")
    .eq("club_id", clubId)
    .neq("status", "cancelled")
    .order("event_date", { ascending: true })
    .order("start_time", { ascending: true });
  return { data: (data as ClubEvent[]) || [], error };
}

export async function joinClubEvent(eventId: string) {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: new Error("Not authenticated") };

  // Check event capacity
  const { data: event } = await supabase.from("club_events").select("max_participants, current_participants, status, club_id").eq("id", eventId).single();
  if (!event || event.status !== "upcoming") return { error: new Error("Event is unavailable") };
  if (event.current_participants >= event.max_participants) {
    return { error: new Error("Event is full") };
  }

  // Ensure user is in the club
  const { data: member } = await supabase.from("club_members").select("status").eq("club_id", event.club_id).eq("user_id", user.id).single();
  if (!member || member.status !== "approved") {
    return { error: new Error("You must be an approved club member to join events") };
  }

  const { data, error } = await supabase
    .from("club_event_participants")
    .insert({
      event_id: eventId,
      user_id: user.id,
      status: "joined",
    })
    .select("*")
    .single();

  if (!error) {
    // Notify user
    await createNotification({
      userId: user.id,
      type: "match_joined",
      title: "Event Joined",
      message: "You have successfully joined the club event.",
      relatedId: event.club_id,
    });
  }

  return { data, error };
}

export async function leaveClubEvent(eventId: string) {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: new Error("Not authenticated") };

  const { error } = await supabase
    .from("club_event_participants")
    .delete()
    .eq("event_id", eventId)
    .eq("user_id", user.id);

  return { error };
}

export async function approveClubMember(clubId: string, userId: string) {
  const { data: { user: currentUser } } = await supabase.auth.getUser();
  if (!currentUser) return { error: new Error("Not authenticated") };

  // Only admins can approve
  const { data: adminCheck } = await supabase.from("club_members").select("role").eq("club_id", clubId).eq("user_id", currentUser.id).single();
  if (!adminCheck || adminCheck.role !== "admin") return { error: new Error("Unauthorized") };

  // Capacity check
  const { data: club } = await supabase.from("clubs").select("max_members, current_members").eq("id", clubId).single();
  if (club && club.max_members && club.current_members >= club.max_members) {
    return { error: new Error("Club has reached maximum capacity") };
  }

  const { data, error } = await supabase
    .from("club_members")
    .update({ status: "approved", joined_at: new Date().toISOString() })
    .eq("club_id", clubId)
    .eq("user_id", userId)
    .select("*")
    .single();

  if (!error) {
    await createNotification({
      userId,
      type: "invite_accepted",
      title: "Club Application Approved",
      message: "You are now a member of the club!",
      relatedId: clubId,
    });
  }

  return { data, error };
}

export async function rejectClubMember(clubId: string, userId: string) {
  const { data: { user: currentUser } } = await supabase.auth.getUser();
  if (!currentUser) return { error: new Error("Not authenticated") };

  // Only admins can reject
  const { data: adminCheck } = await supabase.from("club_members").select("role").eq("club_id", clubId).eq("user_id", currentUser.id).single();
  if (!adminCheck || adminCheck.role !== "admin") return { error: new Error("Unauthorized") };

  const { data, error } = await supabase
    .from("club_members")
    .update({ status: "rejected" })
    .eq("club_id", clubId)
    .eq("user_id", userId)
    .select("*")
    .single();

  if (!error) {
    await createNotification({
      userId,
      type: "invite_rejected",
      title: "Club Application Rejected",
      message: "Your request to join the club was declined.",
      relatedId: clubId,
    });
  }

  return { data, error };
}
