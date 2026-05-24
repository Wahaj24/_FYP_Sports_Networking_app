/**
 * services/liveMatch.ts — Live Match Tracking Service
 *
 * Handles starting, scoring, ending, and real-time subscription for live matches.
 *
 * SUPABASE SETUP REQUIRED:
 * ─────────────────────────
 * 1. Run migration: 20260515_live_match_tracking.sql
 *    Adds: home_score, away_score, winner_team, started_at, ended_at to matches
 *
 * 2. Enable Realtime on matches table:
 *    Dashboard → Database → Replication → toggle matches ON
 *    Or run: ALTER PUBLICATION supabase_realtime ADD TABLE public.matches;
 *
 * 3. Update RLS if needed — matches update policy should allow host to update
 *    score/status columns.
 */

import { supabase } from "@/utils/supabase";
import { createNotification } from "@/services/notifications";

// ─── Types ───────────────────────────────────────────────────────────────────

export type MatchStatus = "open" | "full" | "upcoming" | "live" | "completed" | "cancelled";

export interface LiveMatchData {
  id: string;
  sport: string;
  location: string;
  scheduled_at: string;
  max_players: number;
  current_players: number;
  status: MatchStatus;
  host_user_id: string;
  home_score: number;
  away_score: number;
  winner_team: string | null;
  started_at: string | null;
  ended_at: string | null;
  level: string | null;
  title: string | null;
}

export interface LiveMatchParticipant {
  user_id: string;
  role: string;
  status: string;
  full_name: string | null;
  avatar_url: string | null;
  skill_level: string | null;
}

// ─── Get Live Match ──────────────────────────────────────────────────────────

/**
 * Fetch the current match data including live score fields.
 */
export async function getLiveMatch(matchId: string): Promise<{
  match: LiveMatchData | null;
  participants: LiveMatchParticipant[];
  error: string | null;
}> {
  try {
    const { data: match, error: matchError } = await supabase
      .from("matches")
      .select(
        `id, sport, location, scheduled_at, max_players, current_players,
         status, host_user_id, home_score, away_score, winner_team,
         started_at, ended_at, level, title`
      )
      .eq("id", matchId)
      .single();

    if (matchError || !match) {
      return { match: null, participants: [], error: matchError?.message || "Match not found" };
    }

    // Fetch participants
    const { data: parts } = await supabase
      .from("match_participants")
      .select("user_id, role, status, profiles(full_name, avatar_url, skill_level)")
      .eq("match_id", matchId)
      .eq("status", "accepted");

    const participants: LiveMatchParticipant[] = (parts ?? []).map((p) => {
      const profile = Array.isArray(p.profiles) ? p.profiles[0] : p.profiles;
      return {
        user_id: p.user_id,
        role: p.role,
        status: p.status,
        full_name: (profile as any)?.full_name ?? null,
        avatar_url: (profile as any)?.avatar_url ?? null,
        skill_level: (profile as any)?.skill_level ?? null,
      };
    });

    return { match: match as LiveMatchData, participants, error: null };
  } catch (err: any) {
    return { match: null, participants: [], error: err?.message || "Failed to load match" };
  }
}

// ─── Check User Can Manage ───────────────────────────────────────────────────

/**
 * Check if the current user is the host of the match (can manage scores).
 */
export async function checkUserCanManageMatch(matchId: string): Promise<{
  isHost: boolean;
  isParticipant: boolean;
  userId: string | null;
}> {
  try {
    const { data: { session } } = await supabase.auth.getSession();
    const user = session?.user;
    if (!user) return { isHost: false, isParticipant: false, userId: null };

    const { data: match } = await supabase
      .from("matches")
      .select("host_user_id")
      .eq("id", matchId)
      .single();

    const isHost = match?.host_user_id === user.id;

    const { data: participation } = await supabase
      .from("match_participants")
      .select("id")
      .eq("match_id", matchId)
      .eq("user_id", user.id)
      .eq("status", "accepted")
      .maybeSingle();

    return {
      isHost,
      isParticipant: isHost || !!participation,
      userId: user.id,
    };
  } catch {
    return { isHost: false, isParticipant: false, userId: null };
  }
}

// ─── Start Match ─────────────────────────────────────────────────────────────

/**
 * Start a match — sets status to 'live' and records started_at.
 * Only the host can start a match.
 */
export async function startMatch(matchId: string): Promise<{
  success: boolean;
  error: string | null;
}> {
  try {
    const { data: { session } } = await supabase.auth.getSession();
    const user = session?.user;
    if (!user) return { success: false, error: 'not_authenticated' };

    // Verify host and fetch fresh match state before starting.
    const { data: match } = await supabase
      .from("matches")
      .select("host_user_id, status, scheduled_at")
      .eq("id", matchId)
      .single();

    if (!match) return { success: false, error: "Match not found" };
    if (match.host_user_id !== user.id) return { success: false, error: "Only the host can start the match" };
    if (match.status === "live") return { success: false, error: "Match is already live" };
    if (match.status === "completed") return { success: false, error: "Match is already completed" };
    if (match.status === "cancelled") return { success: false, error: "Match was cancelled" };

    const scheduledAt = new Date(match.scheduled_at).getTime();
    if (!Number.isNaN(scheduledAt) && scheduledAt < Date.now()) {
      return { success: false, error: "This match time has passed and the match was not started." };
    }

    const { data: acceptedParticipants, error: participantsError } = await supabase
      .from("match_participants")
      .select("user_id")
      .eq("match_id", matchId)
      .eq("status", "accepted");

    if (participantsError) {
      if (__DEV__) console.error('[startMatch] accepted participants error:', participantsError);
      return { success: false, error: 'Could not verify player count. Please try again.' };
    }

    const acceptedPlayerCount = acceptedParticipants?.length ?? 0;
    const hostIsAccepted = acceptedParticipants?.some(
      (participant) => participant.user_id === match.host_user_id
    );

    if (acceptedPlayerCount < 2 || !hostIsAccepted) {
      return { success: false, error: "At least 2 players are required to start the match." };
    }

    const { error } = await supabase
      .from("matches")
      .update({
        status: "live",
        started_at: new Date().toISOString(),
        home_score: 0,
        away_score: 0,
      })
      .eq("id", matchId);

    if (error) {
      if (__DEV__) console.error('[startMatch] DB update error:', error);
      // Check if the error is a schema/column missing error (migration not yet applied)
      const msg = error.message ?? '';
      if (
        msg.includes('column') ||
        msg.includes('schema') ||
        msg.includes('does not exist') ||
        error.code === '42703' ||
        error.code === '23514' // Check constraint violation (e.g. status='live' not in old constraint)
      ) {
        return { success: false, error: 'The live match feature requires a database migration. Please contact support.' };
      }
      return { success: false, error: 'Could not start the match. Please try again.' };
    }
    return { success: true, error: null };
  } catch (err: any) {
    if (__DEV__) console.error('[startMatch] error:', err);
    return { success: false, error: 'Could not start the match. Please try again.' };
  }
}

// ─── Update Score ────────────────────────────────────────────────────────────

/**
 * Update the score for a team. Action is 'increment' or 'decrement'.
 * Only the host can update scores. Scores cannot go below 0.
 */
export async function updateScore(
  matchId: string,
  team: "home" | "away",
  action: "increment" | "decrement"
): Promise<{
  success: boolean;
  error: string | null;
  homeScore?: number;
  awayScore?: number;
}> {
  try {
    const { data: { session } } = await supabase.auth.getSession();
    const user = session?.user;
    if (!user) return { success: false, error: 'not_authenticated' };

    // Fetch current match state
    const { data: match } = await supabase
      .from("matches")
      .select("host_user_id, status, home_score, away_score")
      .eq("id", matchId)
      .single();

    if (!match) return { success: false, error: "Match not found" };
    if (match.host_user_id !== user.id) return { success: false, error: "Only the host can update scores" };
    if (match.status !== "live") return { success: false, error: "Match is not live" };

    const column = team === "home" ? "home_score" : "away_score";
    const currentScore = team === "home" ? (match.home_score ?? 0) : (match.away_score ?? 0);
    const newScore = action === "increment" ? currentScore + 1 : Math.max(0, currentScore - 1);

    const nextHomeScore = team === "home" ? newScore : (match.home_score ?? 0);
    const nextAwayScore = team === "away" ? newScore : (match.away_score ?? 0);

    const { error } = await supabase
      .from("matches")
      .update({ [column]: newScore })
      .eq("id", matchId);

    if (error) {
      if (__DEV__) console.error('[updateScore] DB error:', error);
      return { success: false, error: 'Could not update score. Please try again.' };
    }
    return { success: true, error: null, homeScore: nextHomeScore, awayScore: nextAwayScore };
  } catch (err: any) {
    if (__DEV__) console.error('[updateScore] error:', err);
    return { success: false, error: 'Could not update score. Please try again.' };
  }
}

// ─── End Match ───────────────────────────────────────────────────────────────

/**
 * End a live match — sets status to 'completed', records ended_at,
 * and determines the winner.
 */
export async function endMatch(matchId: string): Promise<{
  success: boolean;
  error: string | null;
}> {
  try {
    const { data: { session } } = await supabase.auth.getSession();
    const user = session?.user;
    if (!user) return { success: false, error: 'not_authenticated' };

    const { data: match } = await supabase
      .from("matches")
      .select("host_user_id, status, home_score, away_score")
      .eq("id", matchId)
      .single();

    if (!match) return { success: false, error: "Match not found" };
    if (match.host_user_id !== user.id) return { success: false, error: "Only the host can end the match" };
    if (match.status !== "live") return { success: false, error: "Match is not live" };

    const homeScore = match.home_score ?? 0;
    const awayScore = match.away_score ?? 0;
    let winner_team: string;
    if (homeScore > awayScore) winner_team = "home";
    else if (awayScore > homeScore) winner_team = "away";
    else winner_team = "draw";

    const { error } = await supabase
      .from("matches")
      .update({
        status: "completed",
        ended_at: new Date().toISOString(),
        winner_team,
      })
      .eq("id", matchId);

    if (error) {
      if (__DEV__) console.error('[endMatch] DB error:', error);
      const msg = error.message ?? '';
      if (
        msg.includes('column') ||
        msg.includes('schema') ||
        msg.includes('does not exist') ||
        error.code === '42703' ||
        error.code === '23514' // Check constraint violation
      ) {
        return { success: false, error: 'The live match feature requires a database migration. Please contact support.' };
      }
      return { success: false, error: 'Could not end the match. Please try again.' };
    }

    // Send match_completed + rating_pending notifications to all participants
    try {
      const { data: parts } = await supabase
        .from("match_participants")
        .select("user_id")
        .eq("match_id", matchId)
        .eq("status", "accepted");

      const resultText = winner_team === "draw" ? "Draw" :
        `${winner_team.charAt(0).toUpperCase() + winner_team.slice(1)} wins (${homeScore}-${awayScore})`;

      for (const p of parts ?? []) {
        // Match completed notification
        await createNotification({
          userId: p.user_id,
          type: "match_completed",
          title: "Match Completed 🏆",
          message: `Final score: ${homeScore} - ${awayScore}. ${resultText}`,
          relatedId: matchId,
        });

        // Rating reminder (skip host sending to themselves is fine — they can rate too)
        await createNotification({
          userId: p.user_id,
          type: "rating_pending",
          title: "Rate Your Teammates ⭐",
          message: "Share your feedback on skill, sportsmanship, and teamwork",
          relatedId: matchId,
        });
      }
    } catch {
      // Non-critical — don't fail the match end if notifications fail
    }

    return { success: true, error: null };
  } catch (err: any) {
    return { success: false, error: err?.message || "Failed to end match" };
  }
}

// ─── Realtime Subscription ───────────────────────────────────────────────────

/**
 * Subscribe to realtime changes on a specific match.
 * Returns an unsubscribe function.
 *
 * Requires Realtime to be enabled on the matches table:
 * Dashboard → Database → Replication → toggle matches ON
 */
export function subscribeToLiveMatch(
  matchId: string,
  callback: (match: LiveMatchData) => void
): () => void {
  // Use a unique channel name per subscription instance.
  // Supabase Realtime reuses channels that share the same topic string, so
  // calling .on() on an already-subscribed channel throws:
  //   "cannot add `postgres_changes` callbacks after subscribe()"
  // This happens when two screens (match/[id] + live-match/[id]) both
  // subscribe to the same matchId, or when React remounts in dev mode
  // before the previous cleanup has fired. A unique suffix guarantees a
  // fresh channel every time; removeChannel() disposes it on cleanup.
  const uniqueId = Math.random().toString(36).slice(2, 9);
  const channel = supabase
    .channel(`live-match-${matchId}-${uniqueId}`)
    .on(
      "postgres_changes" as any,
      {
        event: "UPDATE",
        schema: "public",
        table: "matches",
        filter: `id=eq.${matchId}`,
      },
      (payload: any) => {
        if (payload.new) {
          callback(payload.new as LiveMatchData);
        }
      }
    )
    .subscribe();

  // Return cleanup function
  return () => {
    supabase.removeChannel(channel);
  };
}
