import { supabase } from "@/utils/supabase";
import { createNotification } from "@/services/notifications";

// ─── Types ───────────────────────────────────────────────────────────────────

export interface Challenge {
  id: string;
  title: string;
  description: string;
  sport: string;
  difficulty: "easy" | "medium" | "hard";
  start_date: string;
  end_date: string;
  reward_points: number;
  status: "active" | "completed" | "cancelled";
  created_at: string;
}

export interface ChallengeParticipant {
  id: string;
  challenge_id: string;
  user_id: string;
  progress: string | null;
  result: string | null;
  feedback: string | null;
  status: "joined" | "submitted" | "completed";
  joined_at: string;
  completed_at: string | null;
  profiles?: {
    full_name: string;
    avatar_url: string;
  };
}

// ─── API Functions ───────────────────────────────────────────────────────────

export async function getActiveChallenges(): Promise<Challenge[]> {
  const { data, error } = await supabase
    .from("challenges")
    .select("*")
    .eq("status", "active")
    .order("created_at", { ascending: false });

  if (error) {
    console.error("Error fetching challenges:", error);
    return [];
  }
  return data || [];
}

export async function getChallengeById(id: string): Promise<Challenge | null> {
  const { data, error } = await supabase
    .from("challenges")
    .select("*")
    .eq("id", id)
    .single();

  if (error) {
    console.error("Error fetching challenge:", error);
    return null;
  }
  return data;
}

export async function getChallengeParticipants(challengeId: string): Promise<ChallengeParticipant[]> {
  let query = supabase
    .from("challenge_participants")
    .select(`
      *,
      profiles:user_id (
        full_name,
        avatar_url
      )
    `)
    .eq("challenge_id", challengeId)
    .order("joined_at", { ascending: true });

  const { data: { user } } = await supabase.auth.getUser();

  if (user) {
    // Fetch blocked users to exclude from leaderboard
    const { data: blockedData } = await supabase
      .from("blocked_users")
      .select("blocker_id, blocked_id")
      .or(`blocker_id.eq.${user.id},blocked_id.eq.${user.id}`);

    if (blockedData && blockedData.length > 0) {
      const blockedIds = blockedData.map((b) => (b.blocker_id === user.id ? b.blocked_id : b.blocker_id));
      query = query.not("user_id", "in", `(${blockedIds.join(",")})`);
    }
  }

  const { data, error } = await query;

  if (error) {
    console.error("Error fetching participants:", error);
    return [];
  }
  return data as unknown as ChallengeParticipant[];
}

export async function getMyParticipations(): Promise<(ChallengeParticipant & { challenges: Challenge })[]> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return [];

  const { data, error } = await supabase
    .from("challenge_participants")
    .select(`
      *,
      challenges (*)
    `)
    .eq("user_id", user.id)
    .order("joined_at", { ascending: false });

  if (error) {
    console.error("Error fetching my participations:", error);
    return [];
  }
  return data as unknown as (ChallengeParticipant & { challenges: Challenge })[];
}

export async function joinChallenge(challengeId: string, challengeTitle: string): Promise<{ success: boolean; error: string | null }> {
  try {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return { success: false, error: "Not authenticated" };

    const { error } = await supabase
      .from("challenge_participants")
      .insert({
        challenge_id: challengeId,
        user_id: user.id,
        status: "joined",
      });

    if (error) {
      // Handle unique constraint violation (already joined)
      if (error.code === '23505') {
        return { success: false, error: "You have already joined this challenge." };
      }
      return { success: false, error: error.message };
    }

    // Send notification
    await createNotification({
      userId: user.id,
      type: "match_joined", // Reusing an appropriate icon/type
      title: "Challenge Joined",
      message: `You have successfully joined the "${challengeTitle}" challenge! Good luck!`,
      relatedId: challengeId,
    });

    return { success: true, error: null };
  } catch (err: any) {
    return { success: false, error: err.message };
  }
}

export async function submitChallengeResult(
  participantId: string,
  challengeId: string,
  challengeTitle: string,
  progress: string,
  result: string,
  feedback: string
): Promise<{ success: boolean; error: string | null }> {
  try {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return { success: false, error: "Not authenticated" };

    const { error } = await supabase
      .from("challenge_participants")
      .update({
        progress,
        result,
        feedback,
        status: "submitted",
      })
      .eq("id", participantId)
      .eq("user_id", user.id);

    if (error) return { success: false, error: error.message };

    // Send notification
    await createNotification({
      userId: user.id,
      type: "rating_pending", // Reusing an appropriate icon/type
      title: "Result Submitted",
      message: `Your result for "${challengeTitle}" has been submitted for review.`,
      relatedId: challengeId,
    });

    return { success: true, error: null };
  } catch (err: any) {
    return { success: false, error: err.message };
  }
}

export async function completeChallenge(
  participantId: string,
  challengeId: string,
  challengeTitle: string,
): Promise<{ success: boolean; error: string | null }> {
   try {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return { success: false, error: "Not authenticated" };

    const { error } = await supabase
      .from("challenge_participants")
      .update({
        status: "completed",
        completed_at: new Date().toISOString(),
      })
      .eq("id", participantId)
      .eq("user_id", user.id);

    if (error) return { success: false, error: error.message };

    // Send notification
    await createNotification({
      userId: user.id,
      type: "match_completed", // Reusing an appropriate icon/type
      title: "Challenge Completed!",
      message: `Congratulations! You have completed the "${challengeTitle}" challenge!`,
      relatedId: challengeId,
    });

    return { success: true, error: null };
  } catch (err: any) {
    return { success: false, error: err.message };
  }
}
