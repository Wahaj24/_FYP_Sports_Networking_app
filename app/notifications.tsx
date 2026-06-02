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
import { useTheme } from "@/constants/theme";
import { NotificationSkeleton } from "@/components/ui/LoadingState";

// ─── Types ───────────────────────────────────────────────────────────────────

type Tab = "activity" | "requests";

type RequestItem = {
  id: string;
  match_id: string;
  user_id: string;
  status: string;
  created_at: string;
  updated_at?: string | null;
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
  match_current_players?: number;
  match_max_players?: number;
};

// ─── Screen ──────────────────────────────────────────────────────────────────

export default function NotificationsScreen() {
  const router = useRouter();
  const { theme, isDark } = useTheme();
  const styles = getStyles(theme, isDark);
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
  const requestsChannelRef = useRef<any>(null);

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
        .select("id, sport, location, level, scheduled_at, status, host_user_id, cancel_reason, current_players, max_players")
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
            updated_at: null,
            type: "join_request",
          }));
        }
      }

      // Get invitations sent TO me
      const { data: invites } = await supabase
        .from("match_invites")
        .select("id, match_id, invited_by, status, created_at, matches(id, sport, location, level, scheduled_at, status, host_user_id, cancel_reason, current_players, max_players)")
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
            match_current_players: matchObj?.current_players,
            match_max_players: matchObj?.max_players,
          };
        });
      }

        const allRequests = [...hostRequests, ...playerInvites].sort((a, b) => {
          const aPending = a.status === "pending" || a.status === "invited";
          const bPending = b.status === "pending" || b.status === "invited";
          if (aPending && !bPending) return -1;
          if (!aPending && bPending) return 1;
          return new Date(b.updated_at || b.created_at).getTime() - new Date(a.updated_at || a.created_at).getTime();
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
            updated_at: r.updated_at,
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
            match_current_players: r.match_current_players || matchObj?.current_players,
            match_max_players: r.match_max_players || matchObj?.max_players,
          };
        });

        setRequests(items);
      } else {
        setRequests([]);
      }
    } catch (err) {
      if (__DEV__) {
        console.error("Failed to load requests:", err);
      }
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

  useEffect(() => {
    if (!userId) return;

    const channel = supabase
      .channel(`requests-sync:${userId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "match_requests",
        },
        () => {
          loadRequests();
        }
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "match_invites",
        },
        () => {
          loadRequests();
        }
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "matches",
        },
        () => {
          loadRequests();
        }
      )
      .subscribe();

    requestsChannelRef.current = channel;

    return () => {
      if (requestsChannelRef.current) {
        supabase.removeChannel(requestsChannelRef.current);
        requestsChannelRef.current = null;
      }
    };
  }, [userId, loadRequests]);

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
      if (__DEV__) {
        console.log(
          "[NotificationActionPath] type=",
          item.type,
          "itemId=",
          item.id,
          "relatedId=",
          null,
          "matchId=",
          item.match_id
        );
      }

      if (item.type === "invite") {
        if (__DEV__) {
          if (status === "accepted") {
            console.log("[InviteAcceptPath] using respondToInvite without joinMatchAtomic");
          }
          console.log("[InviteAcceptPath] functionName=", "respondToInvite");
          console.log("[InviteAcceptDebug] notificationType=", item.type);
          console.log("[InviteAcceptDebug] matchId=", item.match_id);
          console.log("[InviteAcceptDebug] inviteId=", item.id);
          console.log("[InviteAcceptDebug] currentUserId=", userId);
        }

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
      const message = err instanceof Error ? err.message : "Please try again.";
      const isExpectedUserError =
        item.type === "invite" &&
        [
          "match is full",
          "match is completed",
          "match is cancelled",
          "no longer open",
          "invite not found",
          "already joined",
          "could not join",
          "not allowed",
          "not active",
          "no longer active",
        ].some((text) => message.toLowerCase().includes(text));

      if (__DEV__) {
        if (isExpectedUserError) {
          console.log("[Notifications] request action expected error:", message);
        } else {
          console.error("[Notifications] request action error:", err);
        }
      }
      Alert.alert(
        "Could not update request",
        message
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
          <Ionicons name="arrow-back" size={22} color={theme.text} />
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
            <View style={[styles.tabBadge, { backgroundColor: theme.warning }]}>
              <Text style={styles.tabBadgeText}>{pendingRequestCount}</Text>
            </View>
          )}
        </TouchableOpacity>
      </View>

      {/* Activity Tab */}
      {tab === "activity" && (
        loadingActivity ? (
          <NotificationSkeleton />
        ) : (
          <FlatList
            data={notifications}
            keyExtractor={(item) => item.id}
            contentContainerStyle={{ paddingBottom: 100, paddingTop: 8 }}
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={() => { setRefreshing(true); loadActivity(); }}
                colors={[theme.primary]}
                tintColor={theme.primary}
              />
            }
            renderItem={({ item }) => (
              <NotificationCard notification={item} onPress={() => onNotificationPress(item)} />
            )}
            ListEmptyComponent={
              <View style={styles.emptyContainer}>
                <Ionicons name="notifications-off-outline" size={48} color={theme.placeholder} />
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
          <NotificationSkeleton />
        ) : (
          <FlatList
            data={requests}
            keyExtractor={(item) => item.id}
            contentContainerStyle={{ paddingBottom: 100, paddingTop: 8 }}
            refreshControl={
              <RefreshControl
                refreshing={false}
                onRefresh={loadRequests}
                colors={[theme.primary]}
                tintColor={theme.primary}
              />
            }
            renderItem={({ item }) => {
              const isMatchDeleted = !item.match_status;
              const isMatchCancelled = !isMatchDeleted && item.match_status === "cancelled";
              const isMatchCompleted = !isMatchDeleted && item.match_status === "completed";
              const isMatchLive = !isMatchDeleted && item.match_status === "live";

              const isMatchFull = !isMatchDeleted && !isMatchCancelled && !isMatchCompleted && !isMatchLive && (
                item.match_status === "full" ||
                (item.match_current_players !== undefined && item.match_max_players !== undefined && item.match_current_players >= item.match_max_players)
              );

              const isMatchExpired = !isMatchDeleted && !isMatchCancelled && !isMatchCompleted && !isMatchLive && 
                item.match_scheduled_at && new Date(item.match_scheduled_at).getTime() < Date.now() && 
                (item.match_status === "open" || item.match_status === "upcoming" || item.match_status === "full");

              const cannotAccept = isMatchDeleted || isMatchCancelled || isMatchCompleted || isMatchLive || isMatchFull || isMatchExpired;
              const isPendingAction = item.status === "pending" || item.status === "invited";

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
                        color={item.type === "invite" ? theme.primary : theme.warning}
                      />
                      <Text style={[
                        styles.typeBadgeText,
                        item.type === "invite" ? { color: theme.primary } : { color: theme.warning }
                      ]}>
                        {item.type === "invite" ? "Match Invite" : "Join Request"}
                      </Text>
                    </View>

                    <View
                      style={[
                        styles.reqStatus,
                        (item.status === "pending" || item.status === "invited") && { backgroundColor: theme.warning + "22" },
                        item.status === "accepted" && { backgroundColor: theme.success + "22" },
                        item.status === "rejected" && { backgroundColor: theme.danger + "22" },
                        item.status === "cancelled" && { backgroundColor: theme.chip },
                      ]}
                    >
                      <Text style={[
                        styles.reqStatusText,
                        (item.status === "pending" || item.status === "invited") && { color: theme.warning },
                        item.status === "accepted" && { color: theme.success },
                        item.status === "rejected" && { color: theme.danger },
                        item.status === "cancelled" && { color: theme.mutedText },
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
                      <Ionicons name="football-outline" size={15} color={theme.primary} />
                      <Text style={styles.reqMatchTitle}>{item.match_sport || "Match"}</Text>
                    </View>
                    <View style={styles.reqDetailRow}>
                      <Ionicons name="location-outline" size={13} color={theme.mutedText} />
                      <Text style={styles.reqMatchText}>{item.match_location || "Location not set"}</Text>
                    </View>
                    <View style={styles.reqDetailRow}>
                      <Ionicons name="calendar-outline" size={13} color={theme.mutedText} />
                      <Text style={styles.reqMatchText}>{formatDateTime(item.match_scheduled_at)}</Text>
                    </View>
                    <View style={styles.reqDetailRow}>
                      <Ionicons name="bar-chart-outline" size={13} color={theme.mutedText} />
                      <Text style={styles.reqMatchText}>
                        Level: {item.match_level || "Open level"} · Host: {item.host_name || "Match host"}
                      </Text>
                    </View>
                  </View>

                  {/* Banners for Cancelled, Completed, Live, Full, Expired, or Deleted matches */}
                  {isMatchDeleted && (
                    <View style={styles.cancelReasonBanner}>
                      <Ionicons name="trash-outline" size={16} color={theme.danger} />
                      <Text style={styles.cancelReasonText}>
                        This match is no longer available.
                      </Text>
                    </View>
                  )}

                  {isMatchCancelled && (
                    <View style={styles.cancelReasonBanner}>
                      <Ionicons name="alert-circle-outline" size={16} color={theme.danger} />
                      <View style={{ flex: 1, marginLeft: 2 }}>
                        <Text style={{ fontSize: 13, fontWeight: "800", color: theme.danger, marginBottom: 2 }}>Status: Match Cancelled</Text>
                        <Text style={{ fontSize: 12, fontWeight: "700", color: theme.danger, marginBottom: 2 }}>
                          Cancelled by: {item.host_name === "You" ? "You / Host" : "Host"}
                        </Text>
                        <Text style={styles.cancelReasonText}>
                          Reason: {item.match_cancel_reason?.trim() || "No reason was provided."}
                        </Text>
                      </View>
                    </View>
                  )}

                  {isMatchCompleted && (
                    <View style={[styles.cancelReasonBanner, { backgroundColor: theme.softGreen, borderColor: theme.primary }]}>
                      <Ionicons name="checkmark-circle-outline" size={16} color={theme.success} />
                      <Text style={[styles.cancelReasonText, { color: theme.success }]}>
                        Match Completed
                      </Text>
                    </View>
                  )}

                  {isMatchLive && (
                    <View style={[styles.cancelReasonBanner, { backgroundColor: theme.softGreen, borderColor: theme.primary }]}>
                      <Ionicons name="play-circle-outline" size={16} color={theme.primary} />
                      <Text style={[styles.cancelReasonText, { color: theme.primary }]}>
                        Match is currently Live
                      </Text>
                    </View>
                  )}

                  {isMatchFull && (
                    <View style={[styles.cancelReasonBanner, { backgroundColor: theme.chip, borderColor: theme.border }]}>
                      <Ionicons name="alert-circle-outline" size={16} color={theme.mutedText} />
                      <Text style={[styles.cancelReasonText, { color: theme.mutedText }]}>
                        Match Full ({item.match_current_players}/{item.match_max_players} players)
                      </Text>
                    </View>
                  )}

                  {isMatchExpired && (
                    <View style={[styles.cancelReasonBanner, { backgroundColor: theme.chip, borderColor: theme.border }]}>
                      <Ionicons name="hourglass-outline" size={16} color={theme.mutedText} />
                      <Text style={[styles.cancelReasonText, { color: theme.mutedText }]}>
                        Match Expired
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
                    <Ionicons name="open-outline" size={15} color={theme.primary} />
                    <Text style={styles.detailsText}>View Match Details</Text>
                  </TouchableOpacity>

                  {/* Resolved final history banner (shown for processed requests OR terminal matches) */}
                  {(item.status === "accepted" || item.status === "rejected" || item.status === "cancelled" || cannotAccept) ? (
                    <>
                      <View style={[
                        styles.resolvedStatusBanner,
                        (item.status === "accepted" || (cannotAccept && !isMatchDeleted && !isMatchCancelled && !isMatchExpired))
                          ? styles.bannerAccepted
                          : (item.status === "rejected" || isMatchDeleted || isMatchCancelled || isMatchExpired)
                          ? styles.bannerRejected
                          : styles.bannerCancelled
                      ]}>
                        <Ionicons
                          name={
                            item.status === "accepted"
                              ? "checkmark-circle"
                              : item.status === "rejected"
                              ? "close-circle"
                              : isMatchDeleted
                              ? "trash"
                              : isMatchCancelled
                              ? "close-circle"
                              : isMatchExpired
                              ? "hourglass"
                              : "alert-circle"
                          }
                          size={16}
                          color={
                            (item.status === "accepted" || isMatchCompleted || isMatchLive)
                              ? theme.success
                              : (item.status === "rejected" || isMatchDeleted || isMatchCancelled || isMatchExpired)
                              ? theme.danger
                              : theme.mutedText
                          }
                        />
                        <Text style={[
                          styles.resolvedStatusText,
                          (item.status === "accepted" || isMatchCompleted || isMatchLive)
                            ? { color: theme.success }
                            : (item.status === "rejected" || isMatchDeleted || isMatchCancelled || isMatchExpired)
                            ? { color: theme.danger }
                            : { color: theme.mutedText }
                        ]}>
                          {item.status === "accepted"
                            ? "Accepted"
                            : item.status === "rejected"
                            ? "Rejected"
                            : item.status === "cancelled"
                            ? item.type === "join_request"
                              ? "Cancelled by User"
                              : "Cancelled"
                            : isMatchDeleted
                            ? "Match No Longer Available"
                            : isMatchCancelled
                            ? "Match Cancelled"
                            : isMatchCompleted
                            ? "Match Completed"
                            : isMatchExpired
                            ? "Match Expired"
                            : isMatchFull
                            ? "Match Full"
                            : isMatchLive
                            ? "Match Live"
                            : "Status Ended"}
                        </Text>
                      </View>

                      {isPendingAction && cannotAccept && (
                        <View style={styles.reqActions}>
                          <TouchableOpacity
                            style={[
                              styles.rejectBtn,
                              actionLoading === `${item.id}:rejected` && styles.loadingBtn
                            ]}
                            onPress={() => onRespondRequest(item, "rejected")}
                            disabled={isItemLoading(item)}
                          >
                            {actionLoading === `${item.id}:rejected` ? (
                              <ActivityIndicator size="small" color={theme.danger} />
                            ) : (
                              <Ionicons name="close" size={16} color={theme.danger} />
                            )}
                            <Text style={styles.rejectText}>
                              {actionLoading === `${item.id}:rejected` ? "Rejecting..." : "Reject"}
                            </Text>
                          </TouchableOpacity>
                        </View>
                      )}
                    </>
                  ) : (
                    /* Render Accept / Reject actions only if match is active and request is pending */
                    <View style={styles.reqActions}>
                      <TouchableOpacity
                        style={[
                          styles.acceptBtn,
                          actionLoading === `${item.id}:accepted` && styles.loadingBtn
                        ]}
                        onPress={() => onRespondRequest(item, "accepted")}
                        disabled={isItemLoading(item)}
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
                          <ActivityIndicator size="small" color={theme.danger} />
                        ) : (
                          <Ionicons name="close" size={16} color={theme.danger} />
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
                <Ionicons name="mail-outline" size={48} color={theme.placeholder} />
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

const getStyles = (theme: any, isDark: boolean) => StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.background },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  loadingText: { marginTop: 10, color: theme.mutedText },

  header: {
    flexDirection: "row", alignItems: "center",
    paddingHorizontal: 16, paddingTop: 14, paddingBottom: 8, gap: 10,
  },
  backBtn: {
    width: 36, height: 36, borderRadius: 18,
    backgroundColor: theme.chip, alignItems: "center", justifyContent: "center",
  },
  headerTitle: { flex: 1, fontSize: 22, fontWeight: "800", color: theme.text },
  markAllBtn: { paddingHorizontal: 10, paddingVertical: 6 },
  markAllText: { fontSize: 12, fontWeight: "700", color: theme.primary },

  // Tabs
  tabs: {
    flexDirection: "row", marginHorizontal: 16, marginBottom: 8,
    backgroundColor: theme.chip, borderRadius: 12, padding: 3,
  },
  tab: {
    flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center",
    paddingVertical: 10, borderRadius: 10, gap: 6,
  },
  tabActive: { backgroundColor: theme.card, elevation: 2, shadowColor: theme.shadow, shadowOpacity: 0.06, shadowRadius: 4 },
  tabText: { fontSize: 14, fontWeight: "600", color: theme.mutedText },
  tabTextActive: { color: theme.text, fontWeight: "800" },
  tabBadge: {
    backgroundColor: theme.primary, borderRadius: 10,
    minWidth: 20, height: 20, alignItems: "center", justifyContent: "center",
    paddingHorizontal: 5,
  },
  tabBadgeText: { color: "#FFFFFF", fontSize: 11, fontWeight: "800" },

  // Request cards
  reqCard: {
    backgroundColor: theme.card, marginHorizontal: 16, marginBottom: 10,
    borderRadius: 14, padding: 14, borderWidth: 1.5, borderColor: theme.border,
  },
  reqPending: { borderColor: theme.warning + "44", backgroundColor: theme.warning + "11" },
  reqAccepted: { borderColor: theme.success + "44", backgroundColor: theme.success + "11" },
  reqRejected: { borderColor: theme.danger + "44", backgroundColor: theme.danger + "11" },
  reqCancelled: { borderColor: theme.border, backgroundColor: theme.background },

  cardHeaderRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 12 },
  typeBadge: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6 },
  typeInviteBadge: { backgroundColor: theme.primary + "15" },
  typeRequestBadge: { backgroundColor: theme.warning + "15" },
  typeBadgeText: { fontSize: 11, fontWeight: "700" },
  disabledBtn: { opacity: 0.5, backgroundColor: theme.chip, borderColor: theme.border },
  loadingBtn: { opacity: 0.7 },
  cancelReasonBanner: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: theme.danger + "11",
    borderRadius: 10,
    padding: 10,
    marginTop: 12,
    gap: 8,
    borderWidth: 1,
    borderColor: theme.danger + "44",
  },
  cancelReasonText: { flex: 1, color: theme.danger, fontSize: 12, fontWeight: "600" },

  reqTop: { flexDirection: "row", alignItems: "center" },
  avatar: { width: 44, height: 44, borderRadius: 22 },
  reqInfo: { flex: 1, marginLeft: 12 },
  reqName: { fontSize: 14, fontWeight: "700", color: theme.text },
  reqMeta: { fontSize: 12, color: theme.mutedText, marginTop: 2 },
  reqTime: { fontSize: 11, color: theme.mutedText, marginTop: 2 },
  reqStatus: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 10 },
  reqStatusText: { fontSize: 11, fontWeight: "700", textTransform: "capitalize", color: theme.text },

  reqMatchInfo: {
    marginTop: 12,
    backgroundColor: theme.background,
    borderRadius: 12,
    padding: 10,
    gap: 6,
  },
  reqMatchHeader: { flexDirection: "row", alignItems: "center", gap: 6, marginBottom: 2 },
  reqMatchTitle: { fontSize: 13, fontWeight: "800", color: theme.text },
  reqDetailRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  reqMatchText: { flex: 1, fontSize: 12, color: theme.mutedText },
  detailsBtn: {
    minHeight: 40,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    marginTop: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: theme.primary + "44",
    backgroundColor: theme.primary + "11",
    gap: 6,
  },
  detailsText: { color: theme.primary, fontSize: 13, fontWeight: "800" },

  reqActions: { flexDirection: "row", marginTop: 12, gap: 10 },
  acceptBtn: {
    flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center",
    backgroundColor: theme.primary, borderRadius: 10, paddingVertical: 10, gap: 4,
  },
  acceptText: { color: "#FFFFFF", fontWeight: "700", fontSize: 13 },
  rejectBtn: {
    flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center",
    backgroundColor: theme.danger + "11", borderRadius: 10, paddingVertical: 10,
    borderWidth: 1, borderColor: theme.danger + "44", gap: 4,
  },
  rejectText: { color: theme.danger, fontWeight: "700", fontSize: 13 },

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
    backgroundColor: theme.success + "11",
    borderColor: theme.success + "44",
  },
  bannerRejected: {
    backgroundColor: theme.danger + "11",
    borderColor: theme.danger + "44",
  },
  bannerCancelled: {
    backgroundColor: theme.chip,
    borderColor: theme.border,
  },
  resolvedStatusText: {
    fontSize: 13,
    fontWeight: "800",
  },

  // Empty
  emptyContainer: { alignItems: "center", paddingTop: 80 },
  emptyTitle: { fontSize: 16, fontWeight: "700", color: theme.text, marginTop: 12 },
  emptySubtitle: { fontSize: 13, color: theme.mutedText, marginTop: 4, textAlign: "center", paddingHorizontal: 40 },
});

