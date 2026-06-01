/**
 * MatchActivityScreen — /match-activity
 *
 * Shows the current user's match history:
 * - Matches they're hosting (with pending request count)
 * - Matches they've joined (with status)
 * - Completed matches
 * - Overall stats summary
 */

import { getCurrentUser } from "@/services/auth";
import { getPendingRatingsForUser } from "@/services/ratings";
import PendingRatingBanner from "@/components/PendingRatingBanner";
import { supabase } from "@/utils/supabase";
import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { useTheme } from "@/constants/theme";

type MatchActivity = {
  id: string;
  sport: string;
  location: string;
  scheduled_at: string;
  max_players: number;
  current_players: number;
  status: string;
  cancel_reason?: string | null;
  role: string; // "host" or "player"
  my_status: string; // "accepted", "pending", etc
  pending_count?: number; // only for hosts
};

type Stats = {
  hosted: number;
  joined: number;
  completed: number;
  pending: number;
};

export default function MatchActivityScreen() {
  const router = useRouter();
  const { theme, isDark } = useTheme();
  const styles = getStyles(theme, isDark);
  const [activities, setActivities] = useState<MatchActivity[]>([]);
  const [stats, setStats] = useState<Stats>({ hosted: 0, joined: 0, completed: 0, pending: 0 });
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<"all" | "hosting" | "joined" | "completed">("all");
  const [pendingRatingCount, setPendingRatingCount] = useState(0);
  const [firstPendingMatchId, setFirstPendingMatchId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const user = await getCurrentUser();
      if (!user?.id) return;

      // Get all match participations for current user
      const { data: participations } = await supabase
        .from("match_participants")
        .select("match_id, role, status")
        .eq("user_id", user.id);

      if (!participations?.length) {
        setActivities([]);
        setStats({ hosted: 0, joined: 0, completed: 0, pending: 0 });
        setLoading(false);
        return;
      }

      const matchIds = participations.map((p) => p.match_id);
      const participationMap = new Map(participations.map((p) => [p.match_id, p]));

      // Fetch match details
      const { data: matches } = await supabase
        .from("matches")
        .select("id, sport, location, scheduled_at, max_players, current_players, status, cancel_reason")
        .in("id", matchIds)
        .order("scheduled_at", { ascending: false });

      if (!matches?.length) {
        setActivities([]);
        setLoading(false);
        return;
      }

      // For hosted matches, count pending requests
      const hostedIds = participations
        .filter((p) => p.role === "host")
        .map((p) => p.match_id);

      let pendingMap = new Map<string, number>();
      if (hostedIds.length > 0) {
        const { data: pendingRequests } = await supabase
          .from("match_participants")
          .select("match_id")
          .in("match_id", hostedIds)
          .eq("status", "pending");

        if (pendingRequests) {
          pendingRequests.forEach((r) => {
            pendingMap.set(r.match_id, (pendingMap.get(r.match_id) || 0) + 1);
          });
        }
      }

      const items: MatchActivity[] = [];
      matches.forEach((m) => {
        const p = participationMap.get(m.id)!;
        const scheduledAt = new Date(m.scheduled_at);
        const now = new Date();
        const expired = scheduledAt < now && (m.status === "open" || m.status === "upcoming" || m.status === "full");

        const isHost = p.role === "host";
        const isAccepted = p.status === "accepted";
        const isFuturePending = !expired && p.status === "pending";

        if (isHost || isAccepted || isFuturePending) {
          items.push({
            ...m,
            role: p.role,
            my_status: p.status,
            pending_count: pendingMap.get(m.id) || 0,
          });
        }
      });

      setActivities(items);
      setStats({
        hosted: items.filter((i) => i.role === "host").length,
        joined: items.filter((i) => i.role === "player" && i.my_status === "accepted").length,
        completed: items.filter((i) => i.status === "completed").length,
        pending: items.filter((i) => i.my_status === "pending").length,
      });

      // Load pending ratings
      const { pendingMatches } = await getPendingRatingsForUser();
      setPendingRatingCount(pendingMatches.length);
      setFirstPendingMatchId(pendingMatches.length > 0 ? pendingMatches[0].matchId : null);
    } catch (err) {
      if (__DEV__) {
        console.error("Failed to load activity:", err);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  const filtered = activities.filter((item) => {
    if (filter === "hosting") return item.role === "host";
    if (filter === "joined") return item.role === "player";
    if (filter === "completed") return item.status === "completed";
    return true;
  });

  const getStatusColor = (status: string) => {
    if (status === "expired") return theme.warning;
    if (status === "open" || status === "upcoming") return theme.success;
    if (status === "full") return theme.warning;
    if (status === "live") return theme.danger;
    if (status === "completed") return theme.primary;
    if (status === "cancelled") return theme.danger;
    return theme.mutedText;
  };

  const formatDate = (iso: string) => {
    const d = new Date(iso);
    return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
  };

  return (
    <ScrollView style={styles.container} showsVerticalScrollIndicator={false}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={22} color={theme.text} />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>Match Activity</Text>
          <Text style={styles.subtitle}>Your match history & stats</Text>
        </View>
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={theme.primary} />
        </View>
      ) : (
        <>
          {/* Pending ratings banner */}
          <PendingRatingBanner
            pendingCount={pendingRatingCount}
            onPress={() => firstPendingMatchId && router.push(`/rate-match/${firstPendingMatchId}` as any)}
          />

          {/* Stats cards */}
          <View style={styles.statsRow}>
            <View style={[styles.statCard, styles.hostedBg]}>
              <Ionicons name="ribbon-outline" size={20} color={theme.primary} />
              <Text style={styles.statNumber}>{stats.hosted}</Text>
              <Text style={styles.statLabel}>Hosted</Text>
            </View>
            <View style={[styles.statCard, styles.joinedBg]}>
              <Ionicons name="people-outline" size={20} color="#4F46E5" />
              <Text style={styles.statNumber}>{stats.joined}</Text>
              <Text style={styles.statLabel}>Joined</Text>
            </View>
            <View style={[styles.statCard, styles.pendingBg]}>
              <Ionicons name="time-outline" size={20} color={theme.warning} />
              <Text style={styles.statNumber}>{stats.pending}</Text>
              <Text style={styles.statLabel}>Pending</Text>
            </View>
            <View style={[styles.statCard, styles.completedBg]}>
              <Ionicons name="checkmark-circle-outline" size={20} color="#2563EB" />
              <Text style={styles.statNumber}>{stats.completed}</Text>
              <Text style={styles.statLabel}>Done</Text>
            </View>
          </View>

          {/* Filter tabs */}
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRow}>
            {(["all", "hosting", "joined", "completed"] as const).map((f) => {
              const active = filter === f;
              const labels = { all: "All", hosting: "Hosting", joined: "Joined", completed: "Completed" };
              return (
                <TouchableOpacity
                  key={f}
                  style={[styles.filterChip, active && styles.filterChipActive]}
                  onPress={() => setFilter(f)}
                >
                  <Text style={[styles.filterText, active && styles.filterTextActive]}>
                    {labels[f]}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>

          {/* Match list */}
          {filtered.length === 0 ? (
            <View style={styles.emptyContainer}>
              <Ionicons name="calendar-outline" size={48} color={theme.border} />
              <Text style={styles.emptyTitle}>No matches yet</Text>
              <Text style={styles.emptySubtitle}>Create or join a match to get started</Text>
            </View>
          ) : (
            filtered.map((item) => (
              <TouchableOpacity
                key={item.id}
                style={styles.card}
                activeOpacity={0.7}
                onPress={() => router.push(`/match/${item.id}` as any)}
              >
                <View style={styles.cardTop}>
                  <View style={styles.sportIcon}>
                    <Ionicons
                      name={item.role === "host" ? "ribbon" : "people"}
                      size={20}
                      color={item.role === "host" ? theme.primary : "#4F46E5"}
                    />
                  </View>
                  <View style={styles.cardInfo}>
                    <Text style={styles.matchTitle}>{item.sport} Match</Text>
                    <View style={styles.metaRow}>
                      <Ionicons name="location-outline" size={13} color={theme.mutedText} />
                      <Text style={styles.metaText}>{item.location}</Text>
                    </View>
                    <View style={styles.metaRow}>
                      <Ionicons name="calendar-outline" size={13} color={theme.mutedText} />
                      <Text style={styles.metaText}>{formatDate(item.scheduled_at)}</Text>
                    </View>
                  </View>
                  <View style={{ alignItems: "flex-end" }}>
                    {(() => {
                      const scheduledAt = new Date(item.scheduled_at);
                      const now = new Date();
                      const isExpired = scheduledAt < now && (item.status === "open" || item.status === "upcoming" || item.status === "full");
                      const displayStatus = isExpired ? "expired" : item.status;
                      const statusColor = getStatusColor(displayStatus);
                      return (
                        <View style={[styles.statusPill, { backgroundColor: statusColor + "22" }]}>
                          <Text style={[styles.statusText, { color: statusColor }]}>
                            {displayStatus}
                          </Text>
                        </View>
                      );
                    })()}
                    <Text style={styles.playerCount}>
                      {item.current_players}/{item.max_players}
                    </Text>
                  </View>
                </View>

                {item.status === "cancelled" && (
                  <View style={styles.cancelReasonBox}>
                    <Ionicons name="information-circle-outline" size={14} color={theme.danger} style={{ marginTop: 2 }} />
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontSize: 13, fontWeight: "800", color: theme.danger, marginBottom: 2 }}>Status: Cancelled</Text>
                      <Text style={{ fontSize: 12, fontWeight: "700", color: theme.danger, marginBottom: 2 }}>
                        Cancelled by: {item.role === "host" ? "You / Host" : "Host"}
                      </Text>
                      <Text style={styles.cancelReasonText}>
                        Reason: {item.cancel_reason?.trim() || "No reason was provided."}
                      </Text>
                    </View>
                  </View>
                )}

                {/* Role + pending count for hosts */}
                <View style={styles.tagRow}>
                  <View style={[styles.roleTag, item.role === "host" ? styles.hostTag : styles.playerTag]}>
                    <Text style={[styles.roleText, { color: theme.text }]}>
                      {item.role === "host" ? "🏆 Hosting" : "👤 Joined"}
                    </Text>
                  </View>
                  {item.role === "host" && (item.pending_count ?? 0) > 0 && (
                    <View style={styles.pendingTag}>
                      <Ionicons name="time" size={12} color={isDark ? theme.warning : "#92400E"} />
                      <Text style={styles.pendingText}>
                        {item.pending_count} pending request{(item.pending_count ?? 0) > 1 ? "s" : ""}
                      </Text>
                    </View>
                  )}
                  {item.my_status === "pending" && item.role === "player" && (
                    <View style={styles.pendingTag}>
                      <Ionicons name="time" size={12} color={isDark ? theme.warning : "#92400E"} />
                      <Text style={styles.pendingText}>Awaiting approval</Text>
                    </View>
                  )}
                  {item.status === "live" && (
                    <TouchableOpacity
                      style={[styles.pendingTag, { backgroundColor: theme.danger + "22" }]}
                      onPress={() => router.push(`/live-match/${item.id}` as any)}
                    >
                      <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: theme.danger }} />
                      <Text style={[styles.pendingText, { color: theme.danger }]}>Watch Live</Text>
                    </TouchableOpacity>
                  )}
                  {item.status === "completed" && (
                    <TouchableOpacity
                      style={[styles.pendingTag, { backgroundColor: isDark ? "rgba(37, 99, 235, 0.15)" : "#DBEAFE" }]}
                      onPress={() => router.push(`/live-match/${item.id}` as any)}
                    >
                      <Ionicons name="stats-chart" size={12} color="#2563EB" />
                      <Text style={[styles.pendingText, { color: "#2563EB" }]}>Summary</Text>
                    </TouchableOpacity>
                  )}
                </View>
              </TouchableOpacity>
            ))
          )}
          <View style={{ height: 100 }} />
        </>
      )}
    </ScrollView>
  );
}

const getStyles = (theme: any, isDark: boolean) => StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.background },
  center: { flex: 1, alignItems: "center", justifyContent: "center", paddingTop: 60, backgroundColor: theme.background },

  // Header
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 10,
    gap: 10,
  },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: theme.chip,
    alignItems: "center",
    justifyContent: "center",
  },
  title: { fontSize: 22, fontWeight: "800", color: theme.text },
  subtitle: { fontSize: 12, color: theme.mutedText, marginTop: 2 },

  // Stats
  statsRow: {
    flexDirection: "row",
    paddingHorizontal: 16,
    gap: 8,
    marginBottom: 12,
  },
  statCard: {
    flex: 1,
    borderRadius: 14,
    padding: 12,
    alignItems: "center",
  },
  hostedBg: {
    backgroundColor: isDark ? 'rgba(22, 163, 74, 0.15)' : '#ECFDF5',
  },
  joinedBg: {
    backgroundColor: isDark ? 'rgba(79, 70, 229, 0.15)' : '#EEF2FF',
  },
  pendingBg: {
    backgroundColor: isDark ? 'rgba(217, 119, 6, 0.15)' : '#FEF3C7',
  },
  completedBg: {
    backgroundColor: isDark ? 'rgba(37, 99, 235, 0.15)' : '#F0F9FF',
  },
  statNumber: { fontSize: 20, fontWeight: "800", color: theme.text, marginTop: 4 },
  statLabel: { fontSize: 11, color: theme.mutedText, marginTop: 2 },

  // Filters
  filterRow: { paddingHorizontal: 16, paddingBottom: 12, gap: 8 },
  filterChip: {
    paddingHorizontal: 16,
    height: 34,
    borderRadius: 17,
    backgroundColor: theme.chip,
    alignItems: "center",
    justifyContent: "center",
  },
  filterChipActive: { backgroundColor: theme.primary },
  filterText: { fontSize: 13, fontWeight: "600", color: theme.mutedText },
  filterTextActive: { color: isDark ? theme.background : "#FFFFFF" },

  // Card
  card: {
    backgroundColor: theme.card,
    marginHorizontal: 16,
    marginBottom: 10,
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: theme.border,
  },
  cardTop: { flexDirection: "row", alignItems: "center" },
  sportIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: theme.background,
    alignItems: "center",
    justifyContent: "center",
  },
  cardInfo: { flex: 1, marginLeft: 12 },
  matchTitle: { fontSize: 15, fontWeight: "700", color: theme.text },
  metaRow: { flexDirection: "row", alignItems: "center", marginTop: 3, gap: 4 },
  metaText: { fontSize: 12, color: theme.mutedText },
  cancelReasonBox: {
    flexDirection: "row",
    alignItems: "flex-start",
    backgroundColor: theme.danger + "22",
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    marginTop: 10,
    gap: 6,
  },
  cancelReasonText: { flex: 1, color: theme.danger, fontSize: 12, lineHeight: 17, fontWeight: "600" },

  // Status
  statusPill: {
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 10,
  },
  statusText: { fontSize: 11, fontWeight: "700", textTransform: "capitalize" },
  playerCount: { fontSize: 12, color: theme.mutedText, marginTop: 4 },

  // Tags
  tagRow: { flexDirection: "row", marginTop: 10, gap: 8, flexWrap: "wrap" },
  roleTag: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 10 },
  hostTag: { backgroundColor: isDark ? 'rgba(22, 163, 74, 0.15)' : '#ECFDF5' },
  playerTag: { backgroundColor: isDark ? 'rgba(79, 70, 229, 0.15)' : '#EEF2FF' },
  roleText: { fontSize: 11, fontWeight: "700" },
  pendingTag: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: isDark ? 'rgba(217, 119, 6, 0.15)' : '#FEF3C7',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 10,
    gap: 4,
  },
  pendingText: { fontSize: 11, fontWeight: "600", color: isDark ? theme.warning : '#92400E' },

  // Empty
  emptyContainer: { alignItems: "center", paddingTop: 60, backgroundColor: theme.background },
  emptyTitle: { fontSize: 16, fontWeight: "700", color: theme.mutedText, marginTop: 12 },
  emptySubtitle: { fontSize: 13, color: theme.mutedText, marginTop: 4, textAlign: "center", paddingHorizontal: 40 },
});
