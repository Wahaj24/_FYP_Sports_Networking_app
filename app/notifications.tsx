/**
 * NotificationsScreen — /notifications
 *
 * Shows pending join requests for matches the current user hosts.
 * Host can accept/reject directly from this screen.
 * Also shows recent activity (accepted/rejected requests).
 */

import { getCurrentUser } from "@/services/auth";
import { respondToJoinRequest, respondToInvite } from "@/services/matches";
import { supabase } from "@/utils/supabase";
import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Image,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";

type NotificationItem = {
  id: string; // match_participants.id
  match_id: string;
  user_id: string;
  status: string;
  created_at: string;
  match_sport?: string;
  match_location?: string;
  match_scheduled_at?: string;
  player_name?: string;
  player_avatar?: string;
  player_sport?: string;
  player_skill?: string;
  player_city?: string;
};

export default function NotificationsScreen() {
  const router = useRouter();
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const user = await getCurrentUser();
      if (!user?.id) return;

      // 1. Get host join requests for matches I host
      const { data: myMatches } = await supabase
        .from("matches")
        .select("id, sport, location, scheduled_at")
        .eq("host_user_id", user.id);

      const matchIds = myMatches?.map((m) => m.id) || [];
      const matchMap = new Map(myMatches?.map((m) => [m.id, m]) || []);

      let hostRequests: any[] = [];
      if (matchIds.length > 0) {
        const { data: reqs } = await supabase
          .from("match_requests")
          .select("id, match_id, requester_id, status, created_at")
          .in("match_id", matchIds)
          .order("created_at", { ascending: false })
          .limit(30);
        if (reqs) {
          hostRequests = reqs.map(r => ({ 
            ...r, 
            user_id: r.requester_id, 
            type: 'join_request' 
          }));
        }
      }

      // 2. Get invitations sent TO me
      const { data: invites } = await supabase
        .from("match_invites")
        .select("id, match_id, invited_by, status, created_at, matches(id, sport, location, scheduled_at)")
        .eq("invited_user_id", user.id)
        .order("created_at", { ascending: false })
        .limit(30);

      let playerInvites: any[] = [];
      if (invites) {
        playerInvites = invites.map(i => ({ 
          id: i.id, 
          match_id: i.match_id, 
          user_id: i.invited_by, // The sender
          status: i.status, 
          created_at: i.created_at, 
          type: 'invite',
          matchDetails: i.matches
        }));
      }

      const allRequests = [...hostRequests, ...playerInvites].sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());

      if (allRequests.length === 0) {
        setNotifications([]);
        setLoading(false);
        return;
      }

      // Fetch player profiles
      const userIds = [...new Set(allRequests.map((r) => r.user_id))];
      const { data: profiles } = await supabase
        .from("profiles")
        .select("id, full_name, avatar_url, favorite_sport, skill_level, city")
        .in("id", userIds);

      const profileMap = new Map(profiles?.map((p) => [p.id, p]) || []);

      const items: NotificationItem[] = allRequests.map((r) => {
        const profile = profileMap.get(r.user_id);
        const isInvite = r.type === 'invite';
        
        return {
          id: r.id,
          match_id: r.match_id,
          user_id: r.user_id,
          status: r.status,
          created_at: r.created_at,
          type: r.type, // added type
          match_sport: isInvite ? r.matchDetails?.sport : matchMap.get(r.match_id)?.sport,
          match_location: isInvite ? r.matchDetails?.location : matchMap.get(r.match_id)?.location,
          match_scheduled_at: isInvite ? r.matchDetails?.scheduled_at : matchMap.get(r.match_id)?.scheduled_at,
          player_name: profile?.full_name || "Unknown Player",
          player_avatar: profile?.avatar_url,
          player_sport: profile?.favorite_sport,
          player_skill: profile?.skill_level,
          player_city: profile?.city,
        };
      });

      setNotifications(items);
    } catch (err) {
      console.error("Failed to load notifications:", err);
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  const onRespond = async (item: NotificationItem & { type?: string }, status: "accepted" | "rejected") => {
    setActionLoading(item.id);
    try {
      if (item.type === 'invite') {
        await respondToInvite(item.match_id, item.id, status);
        Alert.alert(
          status === "accepted" ? "✅ Accepted Invite" : "❌ Rejected Invite",
          `You have ${status} the invitation.`
        );
      } else {
        await respondToJoinRequest(item.match_id, item.id, status);
        Alert.alert(
          status === "accepted" ? "✅ Accepted" : "❌ Rejected",
          `${item.player_name} has been ${status}.`
        );
      }
      load();
    } catch (err: any) {
      Alert.alert("Error", err.message);
    } finally {
      setActionLoading(null);
    }
  };

  const timeAgo = (iso: string) => {
    const diff = Date.now() - new Date(iso).getTime();
    const mins = Math.floor(diff / 60000);
    if (mins < 60) return `${mins}m ago`;
    const hours = Math.floor(mins / 60);
    if (hours < 24) return `${hours}h ago`;
    const days = Math.floor(hours / 24);
    return `${days}d ago`;
  };

  const pendingCount = notifications.filter((n) => n.status === "pending" || n.status === "invited").length;

  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={22} color="#0F172A" />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>Notifications</Text>
          <Text style={styles.subtitle}>
            {pendingCount > 0
              ? `${pendingCount} pending request${pendingCount > 1 ? "s" : ""}`
              : "All caught up!"}
          </Text>
        </View>
        {pendingCount > 0 && (
          <View style={styles.badge}>
            <Text style={styles.badgeText}>{pendingCount}</Text>
          </View>
        )}
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color="#16A34A" />
          <Text style={styles.loadingText}>Loading notifications...</Text>
        </View>
      ) : (
        <FlatList
          data={notifications}
          keyExtractor={(item) => item.id}
          contentContainerStyle={{ paddingBottom: 100 }}
          renderItem={({ item }) => (
            <View
              style={[
                styles.card,
                item.status === "pending" && styles.cardPending,
                item.status === "accepted" && styles.cardAccepted,
                item.status === "rejected" && styles.cardRejected,
              ]}
            >
              <View style={styles.cardTop}>
                <Image
                  source={{ uri: item.player_avatar || "https://i.pravatar.cc/150?img=12" }}
                  style={styles.avatar}
                />
                <View style={styles.cardInfo}>
                  <Text style={styles.playerName}>{(item as any).type === 'invite' ? `You were invited to play ${item.match_sport}` : item.player_name}</Text>
                  <Text style={styles.cardMeta}>
                    {item.player_sport || "—"} · {item.player_skill || "—"} · {item.player_city || "—"}
                  </Text>
                  <Text style={styles.cardTime}>{timeAgo(item.created_at)}</Text>
                </View>
                <View
                  style={[
                    styles.statusBadge,
                    item.status === "pending" && styles.statusPending,
                    item.status === "accepted" && styles.statusAccepted,
                    item.status === "rejected" && styles.statusRejected,
                  ]}
                >
                  <Text style={styles.statusText}>{item.status}</Text>
                </View>
              </View>

              {/* Match info */}
              <View style={styles.matchInfo}>
                <Ionicons name="football-outline" size={14} color="#64748B" />
                <Text style={styles.matchInfoText}>
                  {item.match_sport} at {item.match_location}
                </Text>
              </View>

              {/* Actions — only for pending/invited */}
              {(item.status === "pending" || item.status === "invited") && (
                <View style={styles.actionRow}>
                  <TouchableOpacity
                    style={styles.acceptBtn}
                    onPress={() => onRespond(item, "accepted")}
                    disabled={actionLoading === item.id}
                  >
                    <Ionicons name="checkmark" size={16} color="#FFFFFF" />
                    <Text style={styles.acceptText}>
                      {actionLoading === item.id ? "..." : "Accept"}
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.rejectBtn}
                    onPress={() => onRespond(item, "rejected")}
                    disabled={actionLoading === item.id}
                  >
                    <Ionicons name="close" size={16} color="#DC2626" />
                    <Text style={styles.rejectText}>Reject</Text>
                  </TouchableOpacity>
                </View>
              )}
            </View>
          )}
          ListEmptyComponent={
            <View style={styles.emptyContainer}>
              <Ionicons name="notifications-off-outline" size={48} color="#CBD5E1" />
              <Text style={styles.emptyTitle}>No notifications</Text>
              <Text style={styles.emptySubtitle}>
                When players request to join your matches, they&apos;ll appear here
              </Text>
            </View>
          }
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#F8FAFC" },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  loadingText: { marginTop: 10, color: "#64748B" },

  // Header
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 12,
    gap: 10,
  },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "#F1F5F9",
    alignItems: "center",
    justifyContent: "center",
  },
  title: { fontSize: 22, fontWeight: "800", color: "#0F172A" },
  subtitle: { fontSize: 12, color: "#64748B", marginTop: 2 },
  badge: {
    backgroundColor: "#DC2626",
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  badgeText: { color: "#FFFFFF", fontWeight: "800", fontSize: 13 },

  // Card
  card: {
    backgroundColor: "#FFFFFF",
    marginHorizontal: 16,
    marginBottom: 10,
    borderRadius: 16,
    padding: 14,
    borderWidth: 1.5,
    borderColor: "#E5E7EB",
  },
  cardPending: { borderColor: "#FDE68A", backgroundColor: "#FFFDF7" },
  cardAccepted: { borderColor: "#BBF7D0", backgroundColor: "#F0FFF4" },
  cardRejected: { borderColor: "#FECACA", backgroundColor: "#FFF5F5" },

  cardTop: { flexDirection: "row", alignItems: "center" },
  avatar: { width: 46, height: 46, borderRadius: 23 },
  cardInfo: { flex: 1, marginLeft: 12 },
  playerName: { fontSize: 15, fontWeight: "700", color: "#0F172A" },
  cardMeta: { fontSize: 12, color: "#64748B", marginTop: 2 },
  cardTime: { fontSize: 11, color: "#94A3B8", marginTop: 2 },

  // Status badge
  statusBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 10,
  },
  statusPending: { backgroundColor: "#FEF3C7" },
  statusAccepted: { backgroundColor: "#DCFCE7" },
  statusRejected: { backgroundColor: "#FEE2E2" },
  statusText: { fontSize: 11, fontWeight: "700", textTransform: "capitalize", color: "#334155" },

  // Match info
  matchInfo: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 10,
    gap: 6,
  },
  matchInfoText: { fontSize: 12, color: "#64748B" },

  // Actions
  actionRow: { flexDirection: "row", marginTop: 12, gap: 10 },
  acceptBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#16A34A",
    borderRadius: 10,
    paddingVertical: 10,
    gap: 4,
  },
  acceptText: { color: "#FFFFFF", fontWeight: "700", fontSize: 13 },
  rejectBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#FEF2F2",
    borderRadius: 10,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: "#FECACA",
    gap: 4,
  },
  rejectText: { color: "#DC2626", fontWeight: "700", fontSize: 13 },

  // Empty
  emptyContainer: { alignItems: "center", paddingTop: 80 },
  emptyTitle: { fontSize: 16, fontWeight: "700", color: "#94A3B8", marginTop: 12 },
  emptySubtitle: { fontSize: 13, color: "#CBD5E1", marginTop: 4, textAlign: "center", paddingHorizontal: 40 },
});
