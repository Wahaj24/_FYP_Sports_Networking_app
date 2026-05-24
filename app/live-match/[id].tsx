/**
 * LiveMatchScreen — /live-match/[id]
 *
 * Real-time live score tracking for a match.
 * - Host: can start match, update scores (+1/-1), and end match.
 * - Participants: can view live score in real-time.
 * - Non-participants: shown access denied.
 * - Completed: shows match summary.
 */

import {
  getLiveMatch,
  checkUserCanManageMatch,
  startMatch,
  updateScore,
  endMatch,
  subscribeToLiveMatch,
  type LiveMatchData,
  type LiveMatchParticipant,
} from "@/services/liveMatch";
import { Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator, Alert, Image, ScrollView, StyleSheet,
  Text, TouchableOpacity, View,
} from "react-native";
import { useTheme } from "@/constants/theme";

export default function LiveMatchScreen() {
  const { theme, isDark } = useTheme();
  const s = getStyles(theme, isDark);
  const router = useRouter();
  const { id: matchId } = useLocalSearchParams<{ id: string }>();

  const [match, setMatch] = useState<LiveMatchData | null>(null);
  const [participants, setParticipants] = useState<LiveMatchParticipant[]>([]);
  const [isHost, setIsHost] = useState(false);
  const [isParticipant, setIsParticipant] = useState(false);
  const [loading, setLoading] = useState(true);
  const [startLoading, setStartLoading] = useState(false);
  const [scoreLoading, setScoreLoading] = useState(false);
  const [endLoading, setEndLoading] = useState(false);
  const [elapsed, setElapsed] = useState("00:00");

  const unsubRef = useRef<(() => void) | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // ─── Load Match ──────────────────────────────────────────────────────
  const load = useCallback(async () => {
    if (!matchId) return;
    setLoading(true);

    const [matchResult, accessResult] = await Promise.all([
      getLiveMatch(matchId),
      checkUserCanManageMatch(matchId),
    ]);

    if (matchResult.match) setMatch(matchResult.match);
    setParticipants(matchResult.participants);
    setIsHost(accessResult.isHost);
    setIsParticipant(accessResult.isParticipant);
    setLoading(false);
  }, [matchId]);

  const refreshMatch = useCallback(async () => {
    if (!matchId) return;
    const matchResult = await getLiveMatch(matchId);
    if (matchResult.match) setMatch(matchResult.match);
    setParticipants(matchResult.participants);
  }, [matchId]);

  useEffect(() => { load(); }, [load]);

  // ─── Realtime Subscription ───────────────────────────────────────────
  useEffect(() => {
    if (!matchId) return;

    unsubRef.current = subscribeToLiveMatch(matchId, (updated) => {
      setMatch(updated);
    });

    return () => {
      unsubRef.current?.();
    };
  }, [matchId]);

  // ─── Match Timer ─────────────────────────────────────────────────────
  useEffect(() => {
    if (match?.status === "live" && match.started_at) {
      const startTime = new Date(match.started_at).getTime();

      const updateTimer = () => {
        const diff = Date.now() - startTime;
        const mins = Math.floor(diff / 60000);
        const secs = Math.floor((diff % 60000) / 1000);
        setElapsed(`${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`);
      };

      updateTimer();
      timerRef.current = setInterval(updateTimer, 1000);
      return () => { if (timerRef.current) clearInterval(timerRef.current); };
    } else if (match?.status === "completed" && match.started_at && match.ended_at) {
      // Show final duration
      const diff = new Date(match.ended_at).getTime() - new Date(match.started_at).getTime();
      const mins = Math.floor(diff / 60000);
      const secs = Math.floor((diff % 60000) / 1000);
      setElapsed(`${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`);
    } else {
      setElapsed("00:00");
    }
  }, [match?.status, match?.started_at, match?.ended_at]);

  useEffect(() => {
    if (match?.status !== "live") return;

    pollRef.current = setInterval(refreshMatch, 2500);
    return () => {
      if (pollRef.current) clearInterval(pollRef.current);
      pollRef.current = null;
    };
  }, [match?.status, refreshMatch]);

  // ─── Actions ─────────────────────────────────────────────────────────
  const handleStart = async () => {
    if (!matchId) return;
    Alert.alert("Start Match", "Are you sure you want to start this match?", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Start",
        style: "default",
        onPress: async () => {
          setStartLoading(true);
          const { success, error } = await startMatch(matchId);
          setStartLoading(false);
          if (!success) {
            // Match is already live in the DB but local state is stale
            // (Realtime update hasn't arrived yet, or user tapped Start twice).
            // Silently resync from DB — this will update isLive=true and hide the button.
            if (error === "Match is already live") {
              load();
              return;
            }
            // Only log truly unexpected errors (not handled cases like above)
            if (__DEV__) console.error('[LiveMatch] startMatch error:', error);
            Alert.alert(
              "Could not start match",
              error === 'not_authenticated'
                ? "Please log in and try again."
                : error?.includes('migration') || error?.includes('contact')
                  ? "Live scoring is not available yet. You can still use your match normally."
                  : error || "Something went wrong. Please try again."
            );
          } else {
            load();
          }
        },
      },
    ]);
  };

  const handleScore = async (team: "home" | "away", action: "increment" | "decrement") => {
    if (!matchId) return;
    setScoreLoading(true);
    const { success, error, homeScore, awayScore } = await updateScore(matchId, team, action);
    setScoreLoading(false);
    if (!success) {
      if (error === "Match is not live") {
        load();
        return;
      }
      if (__DEV__) console.error('[LiveMatch] updateScore error:', error);
      Alert.alert("Could not update score", "Something went wrong. Please try again.");
      return;
    }

    setMatch((prev) => prev
      ? {
          ...prev,
          home_score: homeScore ?? prev.home_score,
          away_score: awayScore ?? prev.away_score,
        }
      : prev
    );
  };

  const handleEnd = async () => {
    if (!matchId) return;
    Alert.alert("End Match", "Are you sure you want to end this match? The final score will be saved.", [
      { text: "Cancel", style: "cancel" },
      {
        text: "End Match",
        style: "destructive",
        onPress: async () => {
          setEndLoading(true);
          const { success, error } = await endMatch(matchId);
          setEndLoading(false);
          if (!success) {
            if (__DEV__) console.error('[LiveMatch] endMatch error:', error);
            Alert.alert("Could not end match", "Something went wrong. Please try again.");
          } else {
            load();
          }
        },
      },
    ]);
  };

  // ─── Loading State ───────────────────────────────────────────────────
  if (loading) {
    return (
      <View style={s.center}>
        <ActivityIndicator size="large" color={theme.primary} />
        <Text style={s.loadingText}>Loading match...</Text>
      </View>
    );
  }

  // ─── Match Not Found ─────────────────────────────────────────────────
  if (!match) {
    return (
      <View style={s.container}>
        <Header onBack={() => router.back()} />
        <View style={s.center}>
          <Ionicons name="alert-circle-outline" size={48} color={theme.danger} />
          <Text style={s.denyTitle}>Match not found</Text>
          <TouchableOpacity style={s.goBackBtn} onPress={() => router.back()}>
            <Text style={s.goBackText}>Go Back</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  // ─── Access Denied ───────────────────────────────────────────────────
  if (!isParticipant) {
    return (
      <View style={s.container}>
        <Header onBack={() => router.back()} />
        <View style={s.center}>
          <Ionicons name="lock-closed-outline" size={48} color={theme.warning} />
          <Text style={s.denyTitle}>Access Denied</Text>
          <Text style={s.denySub}>Only match participants can view live tracking.</Text>
          <TouchableOpacity style={s.goBackBtn} onPress={() => router.back()}>
            <Text style={s.goBackText}>Go Back</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  const isLive = match.status === "live";
  const isCompleted = match.status === "completed";
  const canStart = isHost && !isLive && !isCompleted && match.status !== "cancelled";

  return (
    <View style={s.container}>
      <Header onBack={() => router.back()} />

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 100 }}>
        {/* Status badge */}
        <View style={s.statusRow}>
          <View style={[s.statusBadge, statusStyle(match.status, theme)]}>
            {isLive && <View style={s.liveDot} />}
            <Text style={[s.statusText, statusTextStyle(match.status, theme)]}>
              {statusLabel(match.status)}
            </Text>
          </View>
          {isLive && <Text style={s.timer}>⏱ {elapsed}</Text>}
          {isCompleted && <Text style={s.timer}>Duration: {elapsed}</Text>}
        </View>

        {/* Match info */}
        <View style={s.infoCard}>
          <Text style={s.sportTitle}>{match.sport}</Text>
          <View style={s.infoRow}>
            <Ionicons name="location-outline" size={14} color={theme.mutedText} />
            <Text style={s.infoText}>{match.location}</Text>
          </View>
          <View style={s.infoRow}>
            <Ionicons name="calendar-outline" size={14} color={theme.mutedText} />
            <Text style={s.infoText}>
              {new Date(match.scheduled_at).toLocaleDateString("en-US", {
                weekday: "short", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit",
              })}
            </Text>
          </View>
          <View style={s.infoRow}>
            <Ionicons name="people-outline" size={14} color={theme.mutedText} />
            <Text style={s.infoText}>{match.current_players}/{match.max_players} players</Text>
          </View>
        </View>

        {/* ── Scoreboard — only show when live or completed ─────── */}
        {(isLive || isCompleted) && (
          <View style={s.scoreboard}>
            <View style={s.teamCol}>
              <Text style={s.teamLabel}>TEAM A</Text>
              <Text style={[s.score, isLive && s.scoreLive]}>{match.home_score ?? 0}</Text>
              {isHost && isLive && (
                <View style={s.scoreControls}>
                  <TouchableOpacity
                    style={s.scoreBtn}
                    onPress={() => handleScore("home", "increment")}
                    disabled={scoreLoading}
                  >
                    <Ionicons name="add" size={22} color={isDark ? theme.background : "#FFFFFF"} />
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={s.scoreBtnMinus}
                    onPress={() => handleScore("home", "decrement")}
                    disabled={scoreLoading || (match.home_score ?? 0) <= 0}
                  >
                    <Ionicons name="remove" size={22} color={theme.text} />
                  </TouchableOpacity>
                </View>
              )}
            </View>

            <View style={s.vsCol}>
              <Text style={s.vsText}>VS</Text>
              {isCompleted && match.winner_team && (
                <View style={s.winnerBadge}>
                  <Ionicons name="trophy" size={14} color={theme.warning} />
                  <Text style={s.winnerText}>
                    {match.winner_team === "draw" ? "Draw" : match.winner_team === "home" ? "TEAM A wins" : "TEAM B wins"}
                  </Text>
                </View>
              )}
            </View>

            <View style={s.teamCol}>
              <Text style={s.teamLabel}>TEAM B</Text>
              <Text style={[s.score, isLive && s.scoreLive]}>{match.away_score ?? 0}</Text>
              {isHost && isLive && (
                <View style={s.scoreControls}>
                  <TouchableOpacity
                    style={s.scoreBtn}
                    onPress={() => handleScore("away", "increment")}
                    disabled={scoreLoading}
                  >
                    <Ionicons name="add" size={22} color={isDark ? theme.background : "#FFFFFF"} />
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={s.scoreBtnMinus}
                    onPress={() => handleScore("away", "decrement")}
                    disabled={scoreLoading || (match.away_score ?? 0) <= 0}
                  >
                    <Ionicons name="remove" size={22} color={theme.text} />
                  </TouchableOpacity>
                </View>
              )}
            </View>
          </View>
        )}

        {/* Pre-match info panel — shown when match hasn't started yet */}
        {!isLive && !isCompleted && match.status !== 'cancelled' && (
          <View style={s.preMatchCard}>
            <Ionicons name="time-outline" size={28} color={theme.success} />
            <Text style={s.preMatchTitle}>Match Not Started</Text>
            <Text style={s.preMatchSub}>
              {isHost
                ? 'Tap "Start Match" below to begin tracking this match.'
                : 'Waiting for the host to start the match.'}
            </Text>
          </View>
        )}

        {/* ── Host Controls ──────────────────────────────────────── */}
        {isHost && canStart && (
          <TouchableOpacity
            style={s.startBtn}
            onPress={handleStart}
            disabled={startLoading}
          >
            <Ionicons name="play-circle" size={20} color={isDark ? theme.background : "#FFFFFF"} />
            <Text style={s.startBtnText}>
              {startLoading ? "Starting..." : "Start Match"}
            </Text>
          </TouchableOpacity>
        )}

        {isHost && isLive && (
          <TouchableOpacity
            style={s.endBtn}
            onPress={handleEnd}
            disabled={endLoading}
          >
            <Ionicons name="flag" size={18} color={isDark ? theme.background : "#FFFFFF"} />
            <Text style={s.endBtnText}>
              {endLoading ? "Ending..." : "End Match"}
            </Text>
          </TouchableOpacity>
        )}

        {/* ── Completed Summary ──────────────────────────────────── */}
        {isCompleted && (
          <View style={s.summaryCard}>
            <Text style={s.summaryTitle}>Match Summary</Text>
            <View style={s.summaryRow}>
              <Text style={s.summaryLabel}>Final Score</Text>
              <Text style={s.summaryValue}>{match.home_score} - {match.away_score}</Text>
            </View>
            <View style={s.summaryRow}>
              <Text style={s.summaryLabel}>Result</Text>
              <Text style={s.summaryValue}>
                {match.winner_team === "draw" ? "🤝 Draw" :
                  match.winner_team === "home" ? "🏆 Team A Wins" : "🏆 Team B Wins"}
              </Text>
            </View>
            <View style={s.summaryRow}>
              <Text style={s.summaryLabel}>Duration</Text>
              <Text style={s.summaryValue}>{elapsed}</Text>
            </View>
            <View style={s.summaryRow}>
              <Text style={s.summaryLabel}>Sport</Text>
              <Text style={s.summaryValue}>{match.sport}</Text>
            </View>
            <View style={s.summaryRow}>
              <Text style={s.summaryLabel}>Venue</Text>
              <Text style={s.summaryValue}>{match.location}</Text>
            </View>

            <TouchableOpacity
              style={s.rateBtn}
              onPress={() => router.push(`/rate-match/${matchId}` as any)}
            >
              <Ionicons name="star" size={16} color={isDark ? theme.background : "#FFFFFF"} />
              <Text style={s.rateBtnText}>⭐ Rate Players</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* ── Players ────────────────────────────────────────────── */}
        <Text style={s.sectionTitle}>Players ({participants.length})</Text>
        {participants.map((p) => (
          <View key={p.user_id} style={s.playerRow}>
            <Image
              source={{ uri: p.avatar_url || "https://i.pravatar.cc/150?img=12" }}
              style={s.playerAvatar}
            />
            <View style={{ flex: 1 }}>
              <Text style={s.playerName}>{p.full_name || "Unknown"}</Text>
              <Text style={s.playerMeta}>{p.skill_level || "—"}</Text>
            </View>
            {p.role === "host" && (
              <View style={s.hostBadge}>
                <Text style={s.hostBadgeText}>Host</Text>
              </View>
            )}
          </View>
        ))}

        {/* Viewer notice */}
        {!isHost && isLive && (
          <View style={s.viewerNotice}>
            <Ionicons name="eye-outline" size={16} color={theme.success} />
            <Text style={s.viewerText}>You are watching this match live</Text>
          </View>
        )}
      </ScrollView>
    </View>
  );
}

// ─── Header Component ────────────────────────────────────────────────────────
function Header({ onBack }: { onBack: () => void }) {
  const { theme, isDark } = useTheme();
  const s = getStyles(theme, isDark);
  return (
    <View style={s.header}>
      <TouchableOpacity onPress={onBack} style={s.backBtn}>
        <Ionicons name="arrow-back" size={22} color={theme.text} />
      </TouchableOpacity>
      <Text style={s.title}>Live Match</Text>
    </View>
  );
}

// ─── Status Helpers ──────────────────────────────────────────────────────────
function statusLabel(status: string): string {
  if (status === "live") return "🔴 LIVE";
  if (status === "completed") return "Completed";
  if (status === "cancelled") return "Cancelled";
  if (status === "open" || status === "upcoming") return "Upcoming";
  if (status === "full") return "Full";
  return status;
}

function statusStyle(status: string, theme: any) {
  if (status === "live") return { backgroundColor: theme.danger + "22" };
  if (status === "completed") return { backgroundColor: theme.softGreen };
  if (status === "cancelled") return { backgroundColor: theme.danger + "22" };
  return { backgroundColor: theme.chip };
}

function statusTextStyle(status: string, theme: any) {
  if (status === "live") return { color: theme.danger };
  if (status === "completed") return { color: theme.primary };
  if (status === "cancelled") return { color: theme.danger };
  return { color: theme.mutedText };
}

// ─── Styles ──────────────────────────────────────────────────────────────────
const getStyles = (theme: any, isDark: boolean) => StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.background },
  center: { flex: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: 40, backgroundColor: theme.background },
  loadingText: { marginTop: 12, color: theme.mutedText },

  header: { flexDirection: "row", alignItems: "center", paddingHorizontal: 16, paddingTop: 14, paddingBottom: 10, gap: 10, backgroundColor: theme.surface, borderBottomWidth: 1, borderBottomColor: theme.border },
  backBtn: { width: 36, height: 36, borderRadius: 18, backgroundColor: theme.chip, alignItems: "center", justifyContent: "center" },
  title: { fontSize: 22, fontWeight: "800", color: theme.text },

  denyTitle: { fontSize: 16, fontWeight: "700", color: theme.text, marginTop: 12, textAlign: "center" },
  denySub: { fontSize: 13, color: theme.mutedText, marginTop: 4, textAlign: "center" },
  goBackBtn: { marginTop: 20, backgroundColor: theme.primary, paddingHorizontal: 24, paddingVertical: 12, borderRadius: 12 },
  goBackText: { color: isDark ? theme.background : "#FFFFFF", fontWeight: "700" },

  // Status
  statusRow: { flexDirection: "row", alignItems: "center", justifyContent: "center", paddingVertical: 8, gap: 12 },
  statusBadge: { flexDirection: "row", alignItems: "center", paddingHorizontal: 14, paddingVertical: 6, borderRadius: 16, gap: 6 },
  liveDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: theme.danger },
  statusText: { fontSize: 13, fontWeight: "800" },
  timer: { fontSize: 20, fontWeight: "800", color: theme.text, fontVariant: ["tabular-nums"] },

  // Info
  infoCard: { backgroundColor: theme.card, marginHorizontal: 16, borderRadius: 14, padding: 14, borderWidth: 1, borderColor: theme.border, marginBottom: 12 },
  sportTitle: { fontSize: 18, fontWeight: "800", color: theme.text, marginBottom: 8 },
  infoRow: { flexDirection: "row", alignItems: "center", gap: 6, marginBottom: 4 },
  infoText: { fontSize: 13, color: theme.mutedText },

  // Scoreboard
  scoreboard: {
    flexDirection: "row", alignItems: "center", justifyContent: "space-between",
    backgroundColor: theme.card, marginHorizontal: 16, borderRadius: 20,
    padding: 20, borderWidth: 2, borderColor: theme.border, marginBottom: 16,
    elevation: 3, shadowColor: theme.shadow, shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08, shadowRadius: 8,
  },
  teamCol: { flex: 1, alignItems: "center" },
  teamLabel: { fontSize: 12, fontWeight: "800", color: theme.mutedText, letterSpacing: 2 },
  score: { fontSize: 56, fontWeight: "900", color: theme.text, marginVertical: 8, fontVariant: ["tabular-nums"] },
  scoreLive: { color: theme.success },
  vsCol: { alignItems: "center", paddingHorizontal: 10 },
  vsText: { fontSize: 16, fontWeight: "800", color: theme.border },
  winnerBadge: { flexDirection: "row", alignItems: "center", backgroundColor: theme.warning + "22", paddingHorizontal: 10, paddingVertical: 4, borderRadius: 10, marginTop: 8, gap: 4 },
  winnerText: { fontSize: 11, fontWeight: "700", color: theme.warning },

  scoreControls: { flexDirection: "row", gap: 8, marginTop: 8 },
  scoreBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: theme.primary, alignItems: "center", justifyContent: "center" },
  scoreBtnMinus: { width: 40, height: 40, borderRadius: 20, backgroundColor: theme.chip, borderWidth: 1, borderColor: theme.border, alignItems: "center", justifyContent: "center" },

  // Buttons
  startBtn: {
    flexDirection: "row", alignItems: "center", justifyContent: "center",
    backgroundColor: theme.success, marginHorizontal: 16, borderRadius: 14,
    paddingVertical: 14, gap: 8, marginBottom: 12,
  },
  startBtnText: { color: isDark ? theme.background : "#FFFFFF", fontSize: 16, fontWeight: "800" },
  endBtn: {
    flexDirection: "row", alignItems: "center", justifyContent: "center",
    backgroundColor: theme.danger, marginHorizontal: 16, borderRadius: 14,
    paddingVertical: 14, gap: 8, marginBottom: 12,
  },
  endBtnText: { color: "#FFFFFF", fontSize: 14, fontWeight: "700" },

  // Summary
  summaryCard: {
    backgroundColor: theme.card, marginHorizontal: 16, borderRadius: 16,
    padding: 16, borderWidth: 1, borderColor: theme.border, marginBottom: 16,
  },
  summaryTitle: { fontSize: 16, fontWeight: "800", color: theme.text, marginBottom: 12 },
  summaryRow: { flexDirection: "row", justifyContent: "space-between", paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: theme.border },
  summaryLabel: { fontSize: 13, color: theme.mutedText },
  summaryValue: { fontSize: 13, fontWeight: "700", color: theme.text },
  rateBtn: {
    flexDirection: "row", alignItems: "center", justifyContent: "center",
    backgroundColor: theme.warning, borderRadius: 12, paddingVertical: 12,
    marginTop: 14, gap: 6,
  },
  rateBtnText: { color: isDark ? theme.background : "#FFFFFF", fontSize: 14, fontWeight: "700" },

  // Players
  sectionTitle: { fontSize: 14, fontWeight: "800", color: theme.text, marginHorizontal: 16, marginBottom: 8 },
  playerRow: {
    flexDirection: "row", alignItems: "center", backgroundColor: theme.card,
    marginHorizontal: 16, marginBottom: 6, borderRadius: 12,
    padding: 10, gap: 10, borderWidth: 1, borderColor: theme.border,
  },
  playerAvatar: { width: 36, height: 36, borderRadius: 18 },
  playerName: { fontSize: 14, fontWeight: "600", color: theme.text },
  playerMeta: { fontSize: 11, color: theme.mutedText },
  hostBadge: { backgroundColor: theme.softGreen, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8 },
  hostBadgeText: { fontSize: 10, fontWeight: "700", color: theme.success },

  viewerNotice: {
    flexDirection: "row", alignItems: "center", justifyContent: "center",
    marginHorizontal: 16, marginTop: 8, paddingVertical: 10, gap: 6,
    backgroundColor: theme.softGreen, borderRadius: 12,
  },
  viewerText: { fontSize: 13, fontWeight: "600", color: theme.success },

  // Pre-match info panel (shown when match is open/upcoming, not live)
  preMatchCard: {
    alignItems: "center",
    marginHorizontal: 16,
    marginBottom: 16,
    paddingVertical: 28,
    paddingHorizontal: 20,
    backgroundColor: theme.softGreen,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: theme.border,
    gap: 10,
  },
  preMatchTitle: { fontSize: 17, fontWeight: "800", color: theme.success },
  preMatchSub: { fontSize: 13, color: theme.mutedText, textAlign: "center", lineHeight: 20 },
});
