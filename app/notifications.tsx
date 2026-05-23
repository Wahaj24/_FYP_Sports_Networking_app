/**
 * NotificationsScreen — /notifications
 *
 * Two-tab notification center:
 * 1. "Activity" — general in-app notifications (match events, bookings, reminders)
 * 2. "Requests" — pending join requests (for hosts) and invitations (for players)
 *
 * Features:
 * - Real-time updates via Supabase subscription
 * - Pull to refresh
 * - Tap to mark as read + navigate
 * - Mark all as read
 * - Unread count badge per tab
 */

import { getCurrentUser } from "@/services/auth";
import {
  getUserNotifications,
  markNotificationAsRead,
  markAllNotificationsAsRead,
  getNotificationRoute,
  subscribeToNotifications,
  type AppNotification,
} from "@/services/notifications";
import { respondToJoinRequest, respondToInvite } from "@/services/matches";
import NotificationCard from "@/components/NotificationCard";
import { supabase } from "@/utils/supabase";
import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Image,
  RefreshControl,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";

// ─── Types ───────────────────────────────────────────────────────────────────

type Tab = "activity" | "requests";

type RequestItem = {
  id: string;
  match_id: string;
  user_id: string;
  status: string;
  created_at: string;
  type: "join_request" | "invite";
  match_sport?: string;
  match_location?: string;
  match_level?: string | null;
  match_scheduled_at?: string | null;
  match_status?: string | null;
  match_cancel_reason?: string | null;
  host_name?: string | null;
  player_name?: string;
  player_avatar?: string;
  player_sport?: string;
  player_skill?: string;
  player_city?: string;
};

// ─── Screen ──────────────────────────────────────────────────────────────────

export default function NotificationsScreen() {
  const router = useRouter();
  const [tab, setTab] = useState<Tab>("activity");
  const [userId, setUserId] = useState<string | null>(null);

  // Activity tab
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [loadingActivity, setLoadingActivity] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Requests tab
  const [requests, setRequests] = useState<RequestItem[]>([]);
  const [loadingRequests, setLoadingRequests] = useState(true);
  const [actionLoading, setActionLoading] = useState<string | null>(null);

  const unsubRef = useRef<(() => void) | null>(null);

  // ─── Load Activity Notifications ────────────────────────────────────
  const loadActivity = useCallback(async () => {
    const { notifications: data } = await getUserNotifications();
    setNotifications(data);
    setLoadingActivity(false);
    setRefreshing(false);
  }, []);

  // ─── Load Requests (join requests + invites) ────────────────────────
  const loadRequests = useCallback(async () => {
    setLoadingRequests(true);
    try {
      const user = await getCurrentUser();
      if (!user?.id) return;
      setUserId(user.id);

      // Get matches I host
      const { data: myMatches } = await supabase
        .from("matches")
        .select("id, sport, location, level, scheduled_at, status, host_user_id, cancel_reason")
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
          hostRequests = reqs.map((r) => ({
            ...r,
            user_id: r.requester_id,
            type: "join_request",
          }));
        }
      }

      // Get invitations sent TO me
      const { data: invites } = await supabase
        .from("match_invites")
        .select("id, match_id, invited_by, status, created_at, matches(id, sport, location, level, scheduled_at, status, host_user_id, cancel_reason)")
        .eq("invited_user_id", user.id)
        .order("created_at", { ascending: false })
        .limit(30);

      let playerInvites: any[] = [];
      if (invites) {
        playerInvites = invites.map((i) => {
          const matchObj = Array.isArray(i.matches) ? i.matches[0] : i.matches;
          return {
            id: i.id,
            match_id: i.match_id,
            user_id: i.invited_by,
            status: i.status,
            created_at: i.created_at,
            type: "invite",
            match_sport: matchObj?.sport,
            match_location: matchObj?.location,
            match_level: matchObj?.level,
            match_scheduled_at: matchObj?.scheduled_at,
            match_status: matchObj?.status,
            match_cancel_reason: matchObj?.cancel_reason,
          };
        });
      }

      const allRequests = [...hostRequests, ...playerInvites].sort((a, b) => {
        const aPending = a.status === "pending" || a.status === "invited";
        const bPending = b.status === "pending" || b.status === "invited";
        if (aPending && !bPending) return -1;
        if (!aPending && bPending) return 1;
        return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
      });

      // Fetch profiles
      const userIds = [...new Set(allRequests.map((r) => r.user_id))];
      if (userIds.length > 0) {
        const { data: profiles } = await supabase
          .from("profiles")
          .select("id, full_name, avatar_url, favorite_sport, skill_level, city")
          .in("id", userIds);

        const profileMap = new Map(profiles?.map((p) => [p.id, p]) || []);

        const items: RequestItem[] = allRequests.map((r) => {
          const profile = profileMap.get(r.user_id);
          const matchObj = matchMap.get(r.match_id);
          return {
            id: r.id,
            match_id: r.match_id,
            user_id: r.user_id,
            status: r.status,
            created_at: r.created_at,
            type: r.type,
            match_sport: r.match_sport || matchObj?.sport,
            match_location: r.match_location || matchObj?.location,
            match_level: r.match_level || matchObj?.level,
            match_scheduled_at: r.match_scheduled_at || matchObj?.scheduled_at,
            match_status: r.match_status || matchObj?.status,
            match_cancel_reason: r.match_cancel_reason || matchObj?.cancel_reason,
            host_name: r.type === "invite" ? profile?.full_name || "Match host" : "You",
            player_name: profile?.full_name || "Unknown Player",
            player_avatar: profile?.avatar_url,
            player_sport: profile?.favorite_sport,
            player_skill: profile?.skill_level,
            player_city: profile?.city,
          };
        });

        setRequests(items);
      } else {
        setRequests([]);
      }
    } catch (err) {
      console.error("Failed to load requests:", err);
    } finally {
      setLoadingRequests(false);
    }
  }, []);

  // ─── Initial load ───────────────────────────────────────────────────
  useFocusEffect(
    useCallback(() => {
      loadActivity();
      loadRequests();
    }, [loadActivity, loadRequests])
  );

  // ─── Realtime ───────────────────────────────────────────────────────
  useEffect(() => {
    if (!userId) return;

    unsubRef.current = subscribeToNotifications(userId, (newNotification) => {
      setNotifications((prev) => [newNotification, ...prev]);
    });

    return () => {
      unsubRef.current?.();
    };
  }, [userId]);

  // ─── Actions ────────────────────────────────────────────────────────
  const onNotificationPress = async (notification: AppNotification) => {
    // Mark as read
    if (!notification.is_read) {
      await markNotificationAsRead(notification.id);
      setNotifications((prev) =>
        prev.map((n) => (n.id === notification.id ? { ...n, is_read: true } : n))
      );
    }

    // Navigate
    const route = getNotificationRoute(notification.type, notification.related_id);
    if (route) router.push(route as any);
  };

  const onMarkAllRead = async () => {
    await markAllNotificationsAsRead();
    setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
  };

  const onRespondRequest = async (item: RequestItem, status: "accepted" | "rejected") => {
    setActionLoading(`${item.id}:${status}`);
    try {
      if (item.type === "invite") {
        const { error } = await respondToInvite(item.match_id, item.id, status);
        if (error) throw error;
        Alert.alert(
          status === "accepted" ? "✅ Accepted" : "❌ Rejected",
          `You have ${status} the invitation.`
        );
      } else {
        const { error } = await respondToJoinRequest(item.match_id, item.id, status);
        if (error) throw error;
        Alert.alert(
          status === "accepted" ? "✅ Accepted" : "❌ Rejected",
          `${item.player_name} has been ${status}.`
        );
      }
      
      // Update local state immediately to update the processed request card's status
      setRequests((prev) =>
        prev.map((r) => (r.id === item.id ? { ...r, status } : r))
      );
      
      loadRequests();
    } catch (err: any) {
      if (__DEV__) console.error("[Notifications] request action error:", err);
      Alert.alert(
        "Could not update request",
        err instanceof Error ? err.message : "Please try again."
      );
    } finally {
      setActionLoading(null);
    }
  };

  const isItemLoading = (item: RequestItem) => actionLoading?.startsWith(`${item.id}:`) ?? false;

  const formatDateTime = (iso?: string | null) => {
    if (!iso) return "Date not set";
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return "Date not set";
    return `${date.toLocaleDateString([], { month: "short", day: "numeric" })}, ${date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`;
  };

  const timeAgo = (iso: string) => {
    const diff = Date.now() - new Date(iso).getTime();
    const mins = Math.floor(diff / 60000);
    if (mins < 1) return "Just now";
    if (mins < 60) return `${mins}m ago`;
    const hours = Math.floor(mins / 60);
    if (hours < 24) return `${hours}h ago`;
    return `${Math.floor(hours / 24)}d ago`;
  };

  // ─── Counts ─────────────────────────────────────────────────────────
  const unreadCount = notifications.filter((n) => !n.is_read).length;
  const pendingRequestCount = requests.filter(
    (r) => r.status === "pending" || r.status === "invited"
  ).length;

  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={22} color="#0F172A" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Notifications</Text>
        {unreadCount > 0 && tab === "activity" && (
          <TouchableOpacity onPress={onMarkAllRead} style={styles.markAllBtn}>
            <Text style={styles.markAllText}>Mark all read</Text>
          </TouchableOpacity>
        )}
      </View>

      {/* Tabs */}
      <View style={styles.tabs}>
        <TouchableOpacity
          style={[styles.tab, tab === "activity" && styles.tabActive]}
          onPress={() => setTab("activity")}
        >
          <Text style={[styles.tabText, tab === "activity" && styles.tabTextActive]}>Activity</Text>
          {unreadCount > 0 && (
            <View style={styles.tabBadge}>
              <Text style={styles.tabBadgeText}>{unreadCount > 99 ? "99+" : unreadCount}</Text>
            </View>
          )}
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.tab, tab === "requests" && styles.tabActive]}
          onPress={() => setTab("requests")}
        >
          <Text style={[styles.tabText, tab === "requests" && styles.tabTextActive]}>Requests</Text>
          {pendingRequestCount > 0 && (
            <View style={[styles.tabBadge, { backgroundColor: "#F59E0B" }]}>
              <Text style={styles.tabBadgeText}>{pendingRequestCount}</Text>
            </View>
          )}
        </TouchableOpacity>
      </View>

      {/* Activity Tab */}
      {tab === "activity" && (
        loadingActivity ? (
          <View style={styles.center}>
            <ActivityIndicator size="large" color="#16A34A" />
            <Text style={styles.loadingText}>Loading notifications...</Text>
          </View>
        ) : (
          <FlatList
            data={notifications}
            keyExtractor={(item) => item.id}
            contentContainerStyle={{ paddingBottom: 100, paddingTop: 8 }}
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={() => { setRefreshing(true); loadActivity(); }}
                colors={["#16A34A"]}
                tintColor="#16A34A"
              />
            }
            renderItem={({ item }) => (
              <NotificationCard notification={item} onPress={() => onNotificationPress(item)} />
            )}
            ListEmptyComponent={
              <View style={styles.emptyContainer}>
                <Ionicons name="notifications-off-outline" size={48} color="#CBD5E1" />
                <Text style={styles.emptyTitle}>No notifications yet</Text>
                <Text style={styles.emptySubtitle}>
                  You will be notified about match invites, bookings, and more.
                </Text>
              </View>
            }
          />
        )
      )}

      {/* Requests Tab */}
      {tab === "requests" && (
        loadingRequests ? (
          <View style={styles.center}>
            <ActivityIndicator size="large" color="#16A34A" />
            <Text style={styles.loadingText}>Loading requests...</Text>
          </View>
        ) : (
          <FlatList
            data={requests}
            keyExtractor={(item) => item.id}
            contentContainerStyle={{ paddingBottom: 100, paddingTop: 8 }}
            refreshControl={
              <RefreshControl
                refreshing={false}
                onRefresh={loadRequests}
                colors={["#16A34A"]}
                tintColor="#16A34A"
              />
            }
            renderItem={({ item }) => {
              const isMatchCancelled = item.match_status === "cancelled";
              const isMatchDeleted = !item.match_status;

              return (
                <TouchableOpacity
                  activeOpacity={0.85}
                  onPress={() => {
                    if (isMatchDeleted) {
                      Alert.alert("Match Not Available", "This match has been deleted and cannot be viewed.");
                    } else {
                      router.push(`/match/${item.match_id}` as any);
                    }
                  }}
                  style={[
                    styles.reqCard,
                    item.status === "pending" && styles.reqPending,
                    item.status === "invited" && styles.reqPending,
                    item.status === "accepted" && styles.reqAccepted,
                    item.status === "rejected" && styles.reqRejected,
                    item.status === "cancelled" && styles.reqCancelled,
                  ]}
                >
                  {/* Card Header: Type Badge & Status Badge */}
                  <View style={styles.cardHeaderRow}>
                    <View style={[
                      styles.typeBadge,
                      item.type === "invite" ? styles.typeInviteBadge : styles.typeRequestBadge
                    ]}>
                      <Ionicons 
                        name={item.type === "invite" ? "mail-outline" : "person-add-outline"} 
                        size={12} 
                        color={item.type === "invite" ? "#0284C7" : "#7C3AED"} 
                      />
                      <Text style={[
                        styles.typeBadgeText,
                        item.type === "invite" ? { color: "#0284C7" } : { color: "#7C3AED" }
                      ]}>
                        {item.type === "invite" ? "Match Invite" : "Join Request"}
                      </Text>
                    </View>

                    <View
                      style={[
                        styles.reqStatus,
                        (item.status === "pending" || item.status === "invited") && { backgroundColor: "#FEF3C7" },
                        item.status === "accepted" && { backgroundColor: "#DCFCE7" },
                        item.status === "rejected" && { backgroundColor: "#FEE2E2" },
                        item.status === "cancelled" && { backgroundColor: "#E2E8F0" },
                      ]}
                    >
                      <Text style={[
                        styles.reqStatusText,
                        (item.status === "pending" || item.status === "invited") && { color: "#B45309" },
                        item.status === "accepted" && { color: "#15803D" },
                        item.status === "rejected" && { color: "#B91C1C" },
                        item.status === "cancelled" && { color: "#475569" },
                      ]}>
                        {item.status === "cancelled" ? "withdrawn" : item.status}
                      </Text>
                    </View>
                  </View>

                  {/* Requester / Host info */}
                  <View style={styles.reqTop}>
                    <Image
                      source={{ uri: item.player_avatar || "https://i.pravatar.cc/150?img=12" }}
                      style={styles.avatar}
                    />
                    <View style={styles.reqInfo}>
                      <Text style={styles.reqName}>
                        {item.type === "invite"
                          ? `${item.host_name || "Match host"} invited you`
                          : `${item.player_name} wants to join`}
                      </Text>
                      <Text style={styles.reqMeta}>
                        {item.player_sport || "Sport not set"} · Skill: {item.player_skill || "Open level"} · {item.player_city || "Any city"}
                      </Text>
                      <Text style={styles.reqTime}>{timeAgo(item.created_at)}</Text>
                    </View>
                  </View>

                  {/* Match Info Box */}
                  <View style={styles.reqMatchInfo}>
                    <View style={styles.reqMatchHeader}>
                      <Ionicons name="football-outline" size={15} color="#16A34A" />
                      <Text style={styles.reqMatchTitle}>{item.match_sport || "Match"}</Text>
                    </View>
                    <View style={styles.reqDetailRow}>
                      <Ionicons name="location-outline" size={13} color="#64748B" />
                      <Text style={styles.reqMatchText}>{item.match_location || "Location not set"}</Text>
                    </View>
                    <View style={styles.reqDetailRow}>
                      <Ionicons name="calendar-outline" size={13} color="#64748B" />
                      <Text style={styles.reqMatchText}>{formatDateTime(item.match_scheduled_at)}</Text>
                    </View>
                    <View style={styles.reqDetailRow}>
                      <Ionicons name="bar-chart-outline" size={13} color="#64748B" />
                      <Text style={styles.reqMatchText}>
                        Level: {item.match_level || "Open level"} · Host: {item.host_name || "Match host"}
                      </Text>
                    </View>
                  </View>

                  {/* Banners for Cancelled or Deleted matches */}
                  {isMatchCancelled && (
                    <View style={styles.cancelReasonBanner}>
                      <Ionicons name="alert-circle-outline" size={16} color="#DC2626" />
                      <View style={{ flex: 1, marginLeft: 2 }}>
                        <Text style={{ fontSize: 13, fontWeight: "800", color: "#991B1B", marginBottom: 2 }}>Status: Cancelled</Text>
                        <Text style={{ fontSize: 12, fontWeight: "700", color: "#991B1B", marginBottom: 2 }}>
                          Cancelled by: {item.host_name === "You" ? "You / Host" : "Host"}
                        </Text>
                        <Text style={styles.cancelReasonText}>
                          Reason: {item.match_cancel_reason?.trim() || "No reason was provided."}
                        </Text>
                      </View>
                    </View>
                  )}

                  {isMatchDeleted && (
                    <View style={styles.cancelReasonBanner}>
                      <Ionicons name="trash-outline" size={16} color="#DC2626" />
                      <Text style={styles.cancelReasonText}>
                        This match is no longer available (deleted).
                      </Text>
                    </View>
                  )}

                  {/* View Details Button always visible */}
                  <TouchableOpacity
                    style={styles.detailsBtn}
                    onPress={() => {
                      if (isMatchDeleted) {
                        Alert.alert("Match Not Available", "This match has been deleted and cannot be viewed.");
                      } else {
                        router.push(`/match/${item.match_id}` as any);
                      }
                    }}
                    disabled={isItemLoading(item)}
                  >
                    <Ionicons name="open-outline" size={15} color="#16A34A" />
                    <Text style={styles.detailsText}>View Match Details</Text>
                  </TouchableOpacity>

                  {/* Resolved status message shown for accepted / rejected / cancelled status */}
                  {(item.status === "accepted" || item.status === "rejected" || item.status === "cancelled") && (
                    <View style={[
                      styles.resolvedStatusBanner,
                      item.status === "accepted"
                        ? styles.bannerAccepted
                        : item.status === "rejected"
                        ? styles.bannerRejected
                        : styles.bannerCancelled
                    ]}>
                      <Ionicons
                        name={
                          item.status === "accepted"
                            ? "checkmark-circle"
                            : item.status === "rejected"
                            ? "close-circle"
                            : "ban-outline"
                        }
                        size={16}
                        color={
                          item.status === "accepted"
                            ? "#16A34A"
                            : item.status === "rejected"
                            ? "#DC2626"
                            : "#64748B"
                        }
                      />
                      <Text style={[
                        styles.resolvedStatusText,
                        item.status === "accepted"
                          ? { color: "#15803D" }
                          : item.status === "rejected"
                          ? { color: "#B91C1C" }
                          : { color: "#475569" }
                      ]}>
                        {item.status === "accepted"
                          ? "Accepted"
                          : item.status === "rejected"
                          ? "Rejected"
                          : "Withdrawn"}
                      </Text>
                    </View>
                  )}

                  {/* Accept / Reject actions shown only for pending / invited status */}
                  {(item.status === "pending" || item.status === "invited") && (
                    <View style={styles.reqActions}>
                      <TouchableOpacity
                        style={[
                          styles.acceptBtn,
                          (isMatchCancelled || isMatchDeleted) && styles.disabledBtn,
                          actionLoading === `${item.id}:accepted` && styles.loadingBtn
                        ]}
                        onPress={() => onRespondRequest(item, "accepted")}
                        disabled={isItemLoading(item) || isMatchCancelled || isMatchDeleted}
                      >
                        {actionLoading === `${item.id}:accepted` ? (
                          <ActivityIndicator size="small" color="#FFFFFF" />
                        ) : (
                          <Ionicons name="checkmark" size={16} color="#FFFFFF" />
                        )}
                        <Text style={styles.acceptText}>
                          {actionLoading === `${item.id}:accepted` ? "Accepting..." : "Accept"}
                        </Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={[
                          styles.rejectBtn,
                          actionLoading === `${item.id}:rejected` && styles.loadingBtn
                        ]}
                        onPress={() => onRespondRequest(item, "rejected")}
                        disabled={isItemLoading(item)}
                      >
                        {actionLoading === `${item.id}:rejected` ? (
                          <ActivityIndicator size="small" color="#DC2626" />
                        ) : (
                          <Ionicons name="close" size={16} color="#DC2626" />
                        )}
                        <Text style={styles.rejectText}>
                          {actionLoading === `${item.id}:rejected` ? "Rejecting..." : "Reject"}
                        </Text>
                      </TouchableOpacity>
                    </View>
                  )}
                </TouchableOpacity>
              );
            }}
            ListEmptyComponent={
              <View style={styles.emptyContainer}>
                <Ionicons name="mail-outline" size={48} color="#CBD5E1" />
                <Text style={styles.emptyTitle}>No requests</Text>
                <Text style={styles.emptySubtitle}>
                  Join requests and invitations will appear here.
                </Text>
              </View>
            }
          />
        )
      )}
    </View>
  );
}

// ─── Styles ──────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#F8FAFC" },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  loadingText: { marginTop: 10, color: "#64748B" },

  header: {
    flexDirection: "row", alignItems: "center",
    paddingHorizontal: 16, paddingTop: 14, paddingBottom: 8, gap: 10,
  },
  backBtn: {
    width: 36, height: 36, borderRadius: 18,
    backgroundColor: "#F1F5F9", alignItems: "center", justifyContent: "center",
  },
  headerTitle: { flex: 1, fontSize: 22, fontWeight: "800", color: "#0F172A" },
  markAllBtn: { paddingHorizontal: 10, paddingVertical: 6 },
  markAllText: { fontSize: 12, fontWeight: "700", color: "#16A34A" },

  // Tabs
  tabs: {
    flexDirection: "row", marginHorizontal: 16, marginBottom: 8,
    backgroundColor: "#F1F5F9", borderRadius: 12, padding: 3,
  },
  tab: {
    flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center",
    paddingVertical: 10, borderRadius: 10, gap: 6,
  },
  tabActive: { backgroundColor: "#FFFFFF", elevation: 2, shadowColor: "#000", shadowOpacity: 0.06, shadowRadius: 4 },
  tabText: { fontSize: 14, fontWeight: "600", color: "#94A3B8" },
  tabTextActive: { color: "#0F172A", fontWeight: "800" },
  tabBadge: {
    backgroundColor: "#16A34A", borderRadius: 10,
    minWidth: 20, height: 20, alignItems: "center", justifyContent: "center",
    paddingHorizontal: 5,
  },
  tabBadgeText: { color: "#FFFFFF", fontSize: 11, fontWeight: "800" },

  // Request cards
  reqCard: {
    backgroundColor: "#FFFFFF", marginHorizontal: 16, marginBottom: 10,
    borderRadius: 14, padding: 14, borderWidth: 1.5, borderColor: "#E5E7EB",
  },
  reqPending: { borderColor: "#FDE68A", backgroundColor: "#FFFDF7" },
  reqAccepted: { borderColor: "#BBF7D0", backgroundColor: "#F0FFF4" },
  reqRejected: { borderColor: "#FECACA", backgroundColor: "#FFF5F5" },
  reqCancelled: { borderColor: "#CBD5E1", backgroundColor: "#F8FAFC" },

  cardHeaderRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 12 },
  typeBadge: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6 },
  typeInviteBadge: { backgroundColor: "#E0F2FE" },
  typeRequestBadge: { backgroundColor: "#F3E8FF" },
  typeBadgeText: { fontSize: 11, fontWeight: "700" },
  disabledBtn: { opacity: 0.5, backgroundColor: "#CBD5E1", borderColor: "#94A3B8" },
  loadingBtn: { opacity: 0.7 },
  cancelReasonBanner: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FEF2F2",
    borderRadius: 10,
    padding: 10,
    marginTop: 12,
    gap: 8,
    borderWidth: 1,
    borderColor: "#FCA5A5",
  },
  cancelReasonText: { flex: 1, color: "#991B1B", fontSize: 12, fontWeight: "600" },

  reqTop: { flexDirection: "row", alignItems: "center" },
  avatar: { width: 44, height: 44, borderRadius: 22 },
  reqInfo: { flex: 1, marginLeft: 12 },
  reqName: { fontSize: 14, fontWeight: "700", color: "#0F172A" },
  reqMeta: { fontSize: 12, color: "#64748B", marginTop: 2 },
  reqTime: { fontSize: 11, color: "#94A3B8", marginTop: 2 },
  reqStatus: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 10 },
  reqStatusText: { fontSize: 11, fontWeight: "700", textTransform: "capitalize", color: "#334155" },

  reqMatchInfo: {
    marginTop: 12,
    backgroundColor: "#F8FAFC",
    borderRadius: 12,
    padding: 10,
    gap: 6,
  },
  reqMatchHeader: { flexDirection: "row", alignItems: "center", gap: 6, marginBottom: 2 },
  reqMatchTitle: { fontSize: 13, fontWeight: "800", color: "#0F172A" },
  reqDetailRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  reqMatchText: { flex: 1, fontSize: 12, color: "#64748B" },
  detailsBtn: {
    minHeight: 40,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    marginTop: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#BBF7D0",
    backgroundColor: "#F0FDF4",
    gap: 6,
  },
  detailsText: { color: "#16A34A", fontSize: 13, fontWeight: "800" },

  reqActions: { flexDirection: "row", marginTop: 12, gap: 10 },
  acceptBtn: {
    flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center",
    backgroundColor: "#16A34A", borderRadius: 10, paddingVertical: 10, gap: 4,
  },
  acceptText: { color: "#FFFFFF", fontWeight: "700", fontSize: 13 },
  rejectBtn: {
    flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center",
    backgroundColor: "#FEF2F2", borderRadius: 10, paddingVertical: 10,
    borderWidth: 1, borderColor: "#FECACA", gap: 4,
  },
  rejectText: { color: "#DC2626", fontWeight: "700", fontSize: 13 },

  resolvedStatusBanner: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    marginTop: 12,
    borderRadius: 10,
    paddingVertical: 10,
    gap: 6,
    borderWidth: 1,
  },
  bannerAccepted: {
    backgroundColor: "#DCFCE7",
    borderColor: "#BBF7D0",
  },
  bannerRejected: {
    backgroundColor: "#FEE2E2",
    borderColor: "#FECACA",
  },
  bannerCancelled: {
    backgroundColor: "#F1F5F9",
    borderColor: "#CBD5E1",
  },
  resolvedStatusText: {
    fontSize: 13,
    fontWeight: "800",
  },

  // Empty
  emptyContainer: { alignItems: "center", paddingTop: 80 },
  emptyTitle: { fontSize: 16, fontWeight: "700", color: "#94A3B8", marginTop: 12 },
  emptySubtitle: { fontSize: 13, color: "#CBD5E1", marginTop: 4, textAlign: "center", paddingHorizontal: 40 },
});
