/**
 * MatchDetail — /match/[id]
 *
 * Shows match details, participants, and actions:
 * - Non-participants see "Request to Join" (pending flow)
 * - Host sees pending join requests with Accept/Reject buttons
 * - Participants can leave; host can complete/cancel
 */

import { getCurrentUser } from "@/services/auth";
import { 
  getMatchById, 
  getMatchParticipants, 
  leaveMatch, 
  updateMatchStatus, 
  type MatchRow,
  requestToJoinMatch,
  getMatchRequests,
  respondToJoinRequest,
  invitePlayer
} from "@/services/matches";
import { getRecommendedPlayers, type RecommendedPlayer } from "@/services/matchmakingService";
import { createReview } from "@/services/reviews";
import { supabase } from "@/utils/supabase";
import { Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { Alert, FlatList, Image, Modal, StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

type Participant = {
  user_id: string;
  role: string;
  status: string;
  profiles?: { full_name?: string; rating?: number; skill_level?: string; avatar_url?: string } | { full_name?: string; rating?: number; skill_level?: string; avatar_url?: string }[];
};

export default function MatchDetail() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [match, setMatch] = useState<MatchRow | null>(null);
  const [participants, setParticipants] = useState<Participant[]>([]);
  const [pendingRequests, setPendingRequests] = useState<any[]>([]);
  const [myUserId, setMyUserId] = useState("");
  const [myRequestStatus, setMyRequestStatus] = useState<string | null>(null);
  const [rating, setRating] = useState("5");
  const [feedback, setFeedback] = useState("");
  const [actionLoading, setActionLoading] = useState(false);
  const [showInviteModal, setShowInviteModal] = useState(false);
  const [recommendedPlayers, setRecommendedPlayers] = useState<RecommendedPlayer[]>([]);
  const [invitingUserId, setInvitingUserId] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!id) return;
    const [user, matchResult, participantsResult] = await Promise.all([
      getCurrentUser(),
      getMatchById(id),
      getMatchParticipants(id),
    ]);
    setMyUserId(user?.id ?? "");
    setMatch((matchResult.data as MatchRow) ?? null);
    setParticipants((participantsResult.data as Participant[]) ?? []);

    // Check if current user has a pending/rejected request
    if (user?.id) {
      const { data: myParticipation } = await supabase
        .from("match_participants")
        .select("status")
        .eq("match_id", id)
        .eq("user_id", user.id)
        .maybeSingle();

      setMyRequestStatus(myParticipation?.status ?? null);
    }

    // If host, load pending requests
    const matchData = matchResult.data as MatchRow | null;
    if (matchData && user?.id === matchData.host_user_id) {
      try {
        const { data: requests } = await getMatchRequests(id);
        setPendingRequests(requests || []);
      } catch {
        // Non-critical error — host might not have requests yet
      }
    }
  }, [id]);

  // Single effect — depends on stable load reference which depends on id
  useEffect(() => { load(); }, [load]);

  const isHost = match?.host_user_id === myUserId;
  const amAcceptedParticipant = participants.some((p) => p.user_id === myUserId);
  const hasPendingRequest = myRequestStatus === "pending";

  // ─── Actions ────────────────────────────────────────────────────────────

  const onOpenInviteModal = async () => {
    if (!match) return;
    setShowInviteModal(true);
    try {
      const { recommendations } = await getRecommendedPlayers({ sport: match.sport });
      // Filter out current participants and pending requests
      const participantIds = participants.map(p => p.user_id);
      const requestIds = pendingRequests.map(r => r.user_id);
      const filtered = recommendations.filter(r => !participantIds.includes(r.id) && !requestIds.includes(r.id));
      setRecommendedPlayers(filtered);
    } catch (err) {
      console.error(err);
    }
  };

  const onInvitePlayer = async (userId: string) => {
    if (!id) return;
    setInvitingUserId(userId);
    try {
      await invitePlayer(id, userId);
      Alert.alert("Invited", "Invitation sent to player.");
      setRecommendedPlayers(prev => prev.filter(p => p.id !== userId));
    } catch (err: any) {
      Alert.alert("Error", err.message);
    } finally {
      setInvitingUserId(null);
    }
  };



  const onRequestJoin = async () => {
    if (!id) return;
    setActionLoading(true);
    try {
      await requestToJoinMatch(id);
      Alert.alert("Request Sent", "Your join request has been sent to the match host.");
      load();
    } catch (err: any) {
      Alert.alert("Could not join", err.message);
    } finally {
      setActionLoading(false);
    }
  };

  const onLeave = async () => {
    if (!id) return;
    const { error } = await leaveMatch(id);
    if (error) {
      Alert.alert("Could not leave", error.message);
      return;
    }
    load();
  };

  const onStatus = async (status: "cancelled" | "completed") => {
    if (!id) return;
    const { error } = await updateMatchStatus(id, status);
    if (error) {
      Alert.alert("Update failed", error.message);
      return;
    }
    load();
  };

  const onRespondToRequest = async (requestId: string, status: "accepted" | "rejected") => {
    if (!id) return;
    setActionLoading(true);
    try {
      await respondToJoinRequest(id, requestId, status);
      Alert.alert(
        status === "accepted" ? "Accepted" : "Rejected",
        status === "accepted" ? "Player has been added to the match." : "Join request has been rejected."
      );
      load();
    } catch (err: any) {
      Alert.alert("Error", err.message);
    } finally {
      setActionLoading(false);
    }
  };

  const openGroupChat = async () => {
    if (!id) return;
    const { data } = await supabase.from("chat_rooms").select("id, name").eq("match_id", id).eq("type", "group").maybeSingle();
    if (data?.id) {
      router.push({ pathname: "/chat/room/[id]", params: { id: data.id, name: data.name || "Match Chat" } });
      return;
    }
    Alert.alert("Chat not ready", "This match does not have a group chat yet.");
  };

  const submitReview = async (reviewedUserId: string) => {
    if (!id) return;
    const parsedRating = Math.max(1, Math.min(5, parseInt(rating, 10) || 5));
    const { error } = await createReview({ matchId: id, reviewedUserId, rating: parsedRating, feedback });
    if (error) {
      Alert.alert("Review failed", error.message);
      return;
    }
    setFeedback("");
    Alert.alert("Review saved", "Player feedback has been recorded.");
  };

  const insets = useSafeAreaInsets();

  if (!match) {
    return <View style={styles.center}><Text>Loading match...</Text></View>;
  }

  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()}>
          <Ionicons name="arrow-back" size={24} color="#FFFFFF" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>{match.sport} Match</Text>
      </View>

      {/* Match info card */}
      <View style={styles.card}>
        <Text style={styles.title}>{match.sport} at {match.location}</Text>
        <Text style={styles.meta}>{match.level || "Open level"} | {new Date(match.scheduled_at).toLocaleString()}</Text>
        <Text style={styles.meta}>{match.current_players}/{match.max_players} players | {match.status}</Text>

        {/* User's request status */}
        {hasPendingRequest && !amAcceptedParticipant && (
          <View style={styles.pendingBanner}>
            <Ionicons name="time-outline" size={16} color="#D97706" />
            <Text style={styles.pendingBannerText}>Your join request is pending approval</Text>
          </View>
        )}
        {myRequestStatus === "rejected" && !amAcceptedParticipant && (
          <View style={styles.rejectedBanner}>
            <Ionicons name="close-circle-outline" size={16} color="#DC2626" />
            <Text style={styles.rejectedBannerText}>Your join request was declined</Text>
          </View>
        )}

        <View style={styles.actionRow}>
          {/* Request to Join (pending flow) */}
          {!amAcceptedParticipant && !isHost && match.status === "open" && !hasPendingRequest ? (
            <TouchableOpacity style={styles.primaryBtn} onPress={onRequestJoin} disabled={actionLoading}>
              <Text style={styles.primaryText}>{actionLoading ? "Sending..." : "Request to Join"}</Text>
            </TouchableOpacity>
          ) : !isHost && amAcceptedParticipant ? (
            <TouchableOpacity style={styles.secondaryBtn} onPress={onLeave}>
              <Text style={styles.secondaryText}>Leave</Text>
            </TouchableOpacity>
          ) : null}
          <TouchableOpacity style={styles.secondaryBtn} onPress={openGroupChat}>
            <Text style={styles.secondaryText}>Group Chat</Text>
          </TouchableOpacity>
        </View>

        {isHost && (
          <>
            <View style={styles.actionRow}>
              <TouchableOpacity style={styles.primaryBtn} onPress={onOpenInviteModal}>
                <Text style={styles.primaryText}>Invite Players</Text>
              </TouchableOpacity>
            </View>
            <View style={styles.actionRow}>
              <TouchableOpacity style={styles.warningBtn} onPress={() => onStatus("completed")}>
                <Text style={styles.primaryText}>Complete</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.dangerBtn} onPress={() => onStatus("cancelled")}>
                <Text style={styles.primaryText}>Cancel</Text>
              </TouchableOpacity>
            </View>
          </>
        )}
      </View>

      {/* Pending Requests — Host only */}
      {isHost && pendingRequests.length > 0 && (
        <View>
          <Text style={styles.sectionTitle}>
            Pending Requests ({pendingRequests.length})
          </Text>
          {pendingRequests.map((req) => {
            const profile = Array.isArray(req.profiles) ? req.profiles[0] : req.profiles;
            return (
              <View key={req.id} style={styles.requestCard}>
                <Image
                  source={{ uri: (profile as any)?.avatar_url || "https://i.pravatar.cc/150?img=12" }}
                  style={styles.requestAvatar}
                />
                <View style={{ flex: 1 }}>
                  <Text style={styles.requestName}>
                    {(profile as any)?.full_name || "Unknown Player"}
                  </Text>
                  <Text style={styles.requestMeta}>
                    {(profile as any)?.favorite_sport || "—"} · {(profile as any)?.skill_level || "—"} · {(profile as any)?.city || "—"}
                  </Text>
                </View>
                <TouchableOpacity
                  style={styles.acceptBtn}
                  onPress={() => onRespondToRequest(req.id, "accepted")}
                  disabled={actionLoading}
                >
                  <Ionicons name="checkmark" size={18} color="#FFFFFF" />
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.rejectBtn}
                  onPress={() => onRespondToRequest(req.id, "rejected")}
                  disabled={actionLoading}
                >
                  <Ionicons name="close" size={18} color="#FFFFFF" />
                </TouchableOpacity>
              </View>
            );
          })}
        </View>
      )}

      {/* Participants */}
      <Text style={styles.sectionTitle}>Participants</Text>
      <FlatList
        data={participants}
        keyExtractor={(item) => item.user_id}
        contentContainerStyle={{ paddingBottom: 120 }}
        renderItem={({ item }) => {
          const profile = Array.isArray(item.profiles) ? item.profiles[0] : item.profiles;
          return (
            <View style={styles.participant}>
              <View style={{ flex: 1 }}>
                <Text style={styles.participantName}>{profile?.full_name || "Player"} {item.role === "host" ? "(Host)" : ""}</Text>
                <Text style={styles.meta}>{profile?.skill_level || "Intermediate"} | {(profile?.rating ?? 4.5).toFixed(1)} rating</Text>
              </View>
              {match.status === "completed" && item.user_id !== myUserId ? (
                <TouchableOpacity style={styles.rateBtn} onPress={() => submitReview(item.user_id)}>
                  <Text style={styles.rateText}>Rate</Text>
                </TouchableOpacity>
              ) : null}
            </View>
          );
        }}
        ListFooterComponent={
          match.status === "completed" ? (
            <View style={styles.reviewBox}>
              <Text style={styles.sectionTitle}>Feedback</Text>
              <TextInput style={styles.input} value={rating} onChangeText={setRating} keyboardType="number-pad" placeholder="Rating 1-5" />
              <TextInput style={[styles.input, styles.feedback]} value={feedback} onChangeText={setFeedback} placeholder="Optional feedback" multiline />
              <Text style={styles.hint}>Tap Rate beside a participant to submit this feedback.</Text>
            </View>
          ) : null
        }
      />

      {/* Invite Modal */}
      <Modal visible={showInviteModal} animationType="slide" transparent={true}>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { paddingBottom: Math.max(insets.bottom, 20) }]}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Recommend Players</Text>
              <TouchableOpacity onPress={() => setShowInviteModal(false)}>
                <Ionicons name="close" size={24} color="#0F172A" />
              </TouchableOpacity>
            </View>
            
            <FlatList
              data={recommendedPlayers}
              keyExtractor={item => item.id}
              renderItem={({ item }) => (
                <View style={styles.inviteCard}>
                  <Image source={{ uri: item.avatar_url || "https://i.pravatar.cc/150?img=12" }} style={styles.inviteAvatar} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.inviteName}>{item.full_name || "Unknown"}</Text>
                    <Text style={styles.inviteMeta}>{item.skill_level} · Match: {item.match_score}%</Text>
                  </View>
                  <TouchableOpacity 
                    style={[styles.inviteBtn, invitingUserId === item.id && styles.inviteBtnDisabled]}
                    onPress={() => onInvitePlayer(item.id)}
                    disabled={invitingUserId === item.id}
                  >
                    <Text style={styles.inviteBtnText}>{invitingUserId === item.id ? "..." : "Invite"}</Text>
                  </TouchableOpacity>
                </View>
              )}
              ListEmptyComponent={<Text style={{ textAlign: "center", color: "#64748B", marginTop: 20 }}>No recommendations found.</Text>}
            />
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#F8FAFC" },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  header: { backgroundColor: "#16A34A", padding: 16, flexDirection: "row", alignItems: "center" },
  headerTitle: { color: "#FFFFFF", marginLeft: 12, fontSize: 20, fontWeight: "800" },
  card: { backgroundColor: "#FFFFFF", margin: 16, padding: 16, borderRadius: 16, borderWidth: 1, borderColor: "#E5E7EB" },
  title: { fontSize: 18, fontWeight: "800", color: "#0F172A" },
  meta: { color: "#64748B", marginTop: 5, fontSize: 13 },
  actionRow: { flexDirection: "row", gap: 10, marginTop: 14 },
  primaryBtn: { flex: 1, backgroundColor: "#16A34A", padding: 12, borderRadius: 12, alignItems: "center" },
  secondaryBtn: { flex: 1, backgroundColor: "#DCFCE7", padding: 12, borderRadius: 12, alignItems: "center" },
  warningBtn: { flex: 1, backgroundColor: "#2563EB", padding: 12, borderRadius: 12, alignItems: "center" },
  dangerBtn: { flex: 1, backgroundColor: "#DC2626", padding: 12, borderRadius: 12, alignItems: "center" },
  primaryText: { color: "#FFFFFF", fontWeight: "800" },
  secondaryText: { color: "#166534", fontWeight: "800" },

  // Pending / Rejected banners
  pendingBanner: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FEF3C7",
    borderRadius: 10,
    padding: 10,
    marginTop: 12,
    gap: 8,
  },
  pendingBannerText: { fontSize: 13, fontWeight: "600", color: "#92400E" },
  rejectedBanner: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FEF2F2",
    borderRadius: 10,
    padding: 10,
    marginTop: 12,
    gap: 8,
  },
  rejectedBannerText: { fontSize: 13, fontWeight: "600", color: "#DC2626" },

  // Pending requests
  requestCard: {
    marginHorizontal: 16,
    marginBottom: 8,
    padding: 12,
    borderRadius: 14,
    backgroundColor: "#FFFBEB",
    borderWidth: 1,
    borderColor: "#FDE68A",
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  requestAvatar: { width: 40, height: 40, borderRadius: 20 },
  requestName: { fontWeight: "700", color: "#0F172A", fontSize: 14 },
  requestMeta: { fontSize: 12, color: "#64748B", marginTop: 2 },
  acceptBtn: {
    backgroundColor: "#16A34A",
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
  },
  rejectBtn: {
    backgroundColor: "#DC2626",
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
  },

  // Participants
  sectionTitle: { marginHorizontal: 16, marginTop: 10, marginBottom: 8, fontSize: 16, fontWeight: "800", color: "#0F172A" },
  participant: { marginHorizontal: 16, marginBottom: 10, padding: 14, borderRadius: 14, backgroundColor: "#FFFFFF", borderWidth: 1, borderColor: "#E5E7EB", flexDirection: "row", alignItems: "center" },
  participantName: { fontWeight: "800", color: "#0F172A" },
  rateBtn: { backgroundColor: "#FEF3C7", borderRadius: 10, paddingHorizontal: 12, paddingVertical: 8 },
  rateText: { color: "#92400E", fontWeight: "800" },
  reviewBox: { paddingTop: 8 },
  input: { marginHorizontal: 16, marginBottom: 10, backgroundColor: "#FFFFFF", borderRadius: 12, padding: 12, borderWidth: 1, borderColor: "#E5E7EB" },
  feedback: { minHeight: 72, textAlignVertical: "top" },
  hint: { marginHorizontal: 16, color: "#64748B", fontSize: 12 },
  
  // Modal
  modalOverlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.5)", justifyContent: "flex-end" },
  modalContent: { backgroundColor: "#FFFFFF", borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 20, minHeight: "60%" },
  modalHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 16 },
  modalTitle: { fontSize: 18, fontWeight: "800", color: "#0F172A" },
  inviteCard: { flexDirection: "row", alignItems: "center", marginBottom: 12, padding: 12, backgroundColor: "#F8FAFC", borderRadius: 12 },
  inviteAvatar: { width: 40, height: 40, borderRadius: 20, marginRight: 12 },
  inviteName: { fontSize: 14, fontWeight: "700", color: "#0F172A" },
  inviteMeta: { fontSize: 12, color: "#64748B" },
  inviteBtn: { backgroundColor: "#16A34A", paddingHorizontal: 16, paddingVertical: 8, borderRadius: 20 },
  inviteBtnDisabled: { backgroundColor: "#94A3B8" },
  inviteBtnText: { color: "#FFFFFF", fontWeight: "700", fontSize: 12 },
});
