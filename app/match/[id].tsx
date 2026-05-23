/**
 * MatchDetail — /match/[id]
 *
 * Shows full match details, participants list, host profile, status alerts,
 * and handles participant request flows (with optimistic UI updates)
 * and host live score flow redirects.
 */

import { getCurrentUser } from "@/services/auth";
import { 
  getMatchById, 
  getMatchParticipants, 
  leaveMatch, 
  updateMatchStatus, 
  type MatchRow,
  requestToJoinMatch,
  respondToJoinRequest,
  cancelJoinRequest
} from "@/services/matches";
import { createReview } from "@/services/reviews";
import { supabase } from "@/utils/supabase";
import { Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { Alert, FlatList, Image, StyleSheet, Text, TextInput, TouchableOpacity, View, ActivityIndicator, Modal } from "react-native";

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
  const [myUserId, setMyUserId] = useState("");
  const [myRequestStatus, setMyRequestStatus] = useState<string | null>(null);
  const [rating, setRating] = useState("5");
  const [feedback, setFeedback] = useState("");
  const [actionLoading, setActionLoading] = useState(false);
  const [showCancelModal, setShowCancelModal] = useState(false);
  const [cancelReasonText, setCancelReasonText] = useState("");
  const [cancelLoading, setCancelLoading] = useState(false);
  const [pageLoading, setPageLoading] = useState(true);

  const load = useCallback(async () => {
    if (!id) return;
    try {
      const [user, matchResult, participantsResult] = await Promise.all([
        getCurrentUser(),
        getMatchById(id),
        getMatchParticipants(id),
      ]);
      setMyUserId(user?.id ?? "");
      setMatch((matchResult.data as MatchRow) ?? null);
      setParticipants((participantsResult.data as Participant[]) ?? []);

      // Check if current user has a pending/rejected/cancelled request/invite
      if (user?.id) {
        const [participationResult, requestResult, inviteResult] = await Promise.all([
          supabase
            .from("match_participants")
            .select("status")
            .eq("match_id", id)
            .eq("user_id", user.id)
            .maybeSingle(),
          supabase
            .from("match_requests")
            .select("status, created_at")
            .eq("match_id", id)
            .eq("requester_id", user.id)
            .order("created_at", { ascending: false })
            .limit(1)
            .maybeSingle(),
          supabase
            .from("match_invites")
            .select("status, created_at")
            .eq("match_id", id)
            .eq("invited_user_id", user.id)
            .order("created_at", { ascending: false })
            .limit(1)
            .maybeSingle(),
        ]);

        const myParticipation = participationResult.data;
        const latestRequest = requestResult.data;
        const latestInvite = inviteResult.data;

        const isAccepted = myParticipation?.status === "accepted";

        let latestActive: { status: string; created_at: string; type: "request" | "invite" } | null = null;
        if (latestRequest && latestInvite) {
          const reqTime = new Date(latestRequest.created_at).getTime();
          const invTime = new Date(latestInvite.created_at).getTime();
          if (reqTime >= invTime) {
            latestActive = { status: latestRequest.status, created_at: latestRequest.created_at, type: "request" };
          } else {
            latestActive = { status: latestInvite.status, created_at: latestInvite.created_at, type: "invite" };
          }
        } else if (latestRequest) {
          latestActive = { status: latestRequest.status, created_at: latestRequest.created_at, type: "request" };
        } else if (latestInvite) {
          latestActive = { status: latestInvite.status, created_at: latestInvite.created_at, type: "invite" };
        }

        if (isAccepted) {
          setMyRequestStatus("accepted");
        } else if (myParticipation?.status === "left") {
          // If they left, they can request again
          setMyRequestStatus("left");
        } else if (latestActive) {
          setMyRequestStatus(latestActive.status);
        } else {
          setMyRequestStatus(null);
        }
      } else {
        setMyRequestStatus(null);
      }
    } catch (err) {
      console.error("Failed to load match details", err);
    } finally {
      setPageLoading(false);
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (!id) return;

    // Subscribe to public postgres changes to handle realtime updates
    const channel = supabase
      .channel(`match-details:${id}:${Math.random().toString(36).slice(2, 9)}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "match_participants",
          filter: `match_id=eq.${id}`,
        },
        () => {
          // Silent refresh of participants and state
          load();
        }
      )
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "matches",
          filter: `id=eq.${id}`,
        },
        (payload) => {
          const updatedMatch = payload.new as MatchRow;
          setMatch((current) => (current ? { ...current, ...updatedMatch } : updatedMatch));
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [id, load]);

  const isHost = match?.host_user_id === myUserId;
  const amAcceptedParticipant = participants.some((p) => p.user_id === myUserId);
  const hasPendingRequest = myRequestStatus === "pending";

  // ─── Actions ────────────────────────────────────────────────────────────

  const onRequestJoin = async () => {
    if (!id) return;
    const prevStatus = myRequestStatus;
    // Optimistic UI update
    setMyRequestStatus("pending");
    setActionLoading(true);
    try {
      await requestToJoinMatch(id);
      load();
    } catch (err: any) {
      setMyRequestStatus(prevStatus);
      Alert.alert("Could not join", err.message || "Failed to submit request.");
    } finally {
      setActionLoading(false);
    }
  };

  const onCancelRequest = async () => {
    if (!id) return;
    const prevStatus = myRequestStatus;
    // Optimistic UI update
    setMyRequestStatus("cancelled");
    setActionLoading(true);
    try {
      const { error } = await cancelJoinRequest(id);
      if (error) throw error;
      load();
    } catch (err: any) {
      setMyRequestStatus(prevStatus);
      Alert.alert("Could not cancel request", err.message || "Failed to withdraw request.");
    } finally {
      setActionLoading(false);
    }
  };

  const onLeave = async () => {
    if (!id || !match) return;

    // 1. Guard: Check if match is in a state that allows leaving
    if (match.status === "live" || match.status === "completed" || match.status === "cancelled") {
      Alert.alert(
        "Cannot Leave Match",
        "You can only leave a match before it has started, completed, or been cancelled."
      );
      return;
    }

    // 2. Show confirmation before leaving
    Alert.alert(
      "Leave Match",
      "Are you sure you want to leave this match?",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Leave Match",
          style: "destructive",
          onPress: async () => {
            // 3. Optimistic UI update
            const prevParticipants = [...participants];
            const prevMatchState = { ...match };
            const prevRequestStatus = myRequestStatus;

            // Remove current user from participants list
            setParticipants((current) => current.filter((p) => p.user_id !== myUserId));
            // Decrease count and reset status to open if it was full
            setMatch((current) =>
              current
                ? {
                    ...current,
                    current_players: Math.max(1, current.current_players - 1),
                    status: current.status === "full" ? "open" : current.status,
                  }
                : null
            );
            setMyRequestStatus(null);
            setActionLoading(true);

            try {
              // 4. Background service call
              const { error } = await leaveMatch(id);
              if (error) throw error;

              // 5. Silent refresh in background
              load();
            } catch (err: any) {
              // 6. Revert UI on failure
              setParticipants(prevParticipants);
              setMatch(prevMatchState);
              setMyRequestStatus(prevRequestStatus);
              Alert.alert(
                "Could not leave match",
                err.message || "Failed to leave match. Please try again."
              );
            } finally {
              setActionLoading(false);
            }
          },
        },
      ]
    );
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

  if (!match || pageLoading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color="#16A34A" />
        <Text style={{ marginTop: 12, color: "#64748B", fontWeight: "600" }}>Loading match details...</Text>
      </View>
    );
  }

  const hostParticipant = participants.find(p => p.role === "host");
  const hostProfile = hostParticipant 
    ? (Array.isArray(hostParticipant.profiles) ? hostParticipant.profiles[0] : hostParticipant.profiles)
    : null;

  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={22} color="#0F172A" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>{match.sport} Match</Text>
      </View>

      <FlatList
        data={participants}
        keyExtractor={(item) => item.user_id}
        contentContainerStyle={{ paddingBottom: 120 }}
        ListHeaderComponent={
          <View>
            {/* Match info card */}
            <View style={styles.card}>
              <View style={styles.matchHeaderRow}>
                <View style={styles.sportBadge}>
                  <Ionicons name="football-outline" size={14} color="#16A34A" />
                  <Text style={styles.sportBadgeText}>{match.sport}</Text>
                </View>
                <View style={[styles.statusBadge, getStatusStyle(match.status)]}>
                  <Text style={[styles.statusBadgeText, getStatusTextStyle(match.status)]}>
                    {match.status}
                  </Text>
                </View>
              </View>

              <Text style={styles.title}>{match.title || `${match.sport} Match`}</Text>
              {match.description && <Text style={styles.descriptionText}>{match.description}</Text>}

              <View style={styles.divider} />

              <View style={styles.detailRow}>
                <Ionicons name="location-outline" size={16} color="#64748B" style={styles.detailIcon} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.detailLabel}>Venue & Address</Text>
                  <Text style={styles.detailValue}>{match.location}</Text>
                </View>
              </View>

              <View style={styles.detailRow}>
                <Ionicons name="calendar-outline" size={16} color="#64748B" style={styles.detailIcon} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.detailLabel}>Date & Time</Text>
                  <Text style={styles.detailValue}>
                    {new Date(match.scheduled_at).toLocaleDateString("en-US", {
                      weekday: "long",
                      month: "short",
                      day: "numeric",
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </Text>
                </View>
              </View>

              <View style={styles.statsRow}>
                <View style={styles.statCol}>
                  <Ionicons name="bar-chart-outline" size={16} color="#64748B" style={{ marginBottom: 2 }} />
                  <Text style={styles.statLabel}>Skill Level</Text>
                  <Text style={styles.statValue}>{match.level || "Open Level"}</Text>
                </View>
                <View style={styles.statCol}>
                  <Ionicons name="people-outline" size={16} color="#64748B" style={{ marginBottom: 2 }} />
                  <Text style={styles.statLabel}>Players</Text>
                  <Text style={styles.statValue}>{match.current_players} / {match.max_players}</Text>
                </View>
              </View>

              {match.status === "cancelled" && (
                <View style={styles.cancellationBanner}>
                  <Ionicons name="alert-circle-outline" size={18} color="#DC2626" style={{ marginTop: 2 }} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.cancellationTitle}>Match Cancelled</Text>
                    <Text style={styles.cancellationMeta}>Cancelled by: {isHost ? "You / Host" : "Host"}</Text>
                    <Text style={styles.cancellationReason}>Reason: {match.cancel_reason || "No reason was provided."}</Text>
                  </View>
                </View>
              )}

              {/* Host Profile */}
              <Text style={styles.subSectionTitle}>Hosted By</Text>
              {hostProfile ? (
                <TouchableOpacity 
                  style={styles.hostProfileContainer} 
                  onPress={() => router.push(`/player/${hostParticipant?.user_id}` as any)}
                >
                  <Image 
                    source={{ uri: hostProfile.avatar_url || "https://i.pravatar.cc/150?img=12" }} 
                    style={styles.hostAvatar} 
                  />
                  <View style={{ flex: 1, marginLeft: 10 }}>
                    <Text style={styles.hostName}>{hostProfile.full_name || "Match Host"}</Text>
                    <Text style={styles.hostMeta}>
                      {hostProfile.skill_level || "Intermediate"} · ⭐ {(hostProfile.rating ?? 4.5).toFixed(1)}
                    </Text>
                  </View>
                  <Ionicons name="chevron-forward" size={18} color="#94A3B8" />
                </TouchableOpacity>
              ) : (
                <Text style={styles.noHostText}>Loading host profile...</Text>
              )}

              {/* User's request status */}
              {match.status !== "cancelled" && (
                <>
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
                  {myRequestStatus === "cancelled" && !amAcceptedParticipant && (
                    <View style={[styles.rejectedBanner, { backgroundColor: "#F1F5F9", borderColor: "#CBD5E1" }]}>
                      <Ionicons name="close-circle-outline" size={16} color="#64748B" />
                      <Text style={[styles.rejectedBannerText, { color: "#64748B" }]}>Your join request was withdrawn</Text>
                    </View>
                  )}
                  {myRequestStatus === "left" && !amAcceptedParticipant && (
                    <View style={[styles.rejectedBanner, { backgroundColor: "#F1F5F9", borderColor: "#CBD5E1" }]}>
                      <Ionicons name="exit-outline" size={16} color="#64748B" />
                      <Text style={[styles.rejectedBannerText, { color: "#64748B" }]}>You left this match</Text>
                    </View>
                  )}
                </>
              )}

              {/* Normal Participant Actions */}
              {match.status !== "cancelled" && (
                <View style={styles.actionRow}>
                  {!amAcceptedParticipant && !isHost && (
                    <>
                      {myRequestStatus === null && match.status === "open" && (
                        <TouchableOpacity style={styles.primaryBtn} onPress={onRequestJoin} disabled={actionLoading}>
                          <Text style={styles.primaryText}>{actionLoading ? "Sending..." : "Request to Join"}</Text>
                        </TouchableOpacity>
                      )}
                      {myRequestStatus === "pending" && (
                        <TouchableOpacity style={[styles.primaryBtn, { backgroundColor: "#DC2626" }]} onPress={onCancelRequest} disabled={actionLoading}>
                          <Text style={styles.primaryText}>{actionLoading ? "Withdrawing..." : "Cancel Request"}</Text>
                        </TouchableOpacity>
                      )}
                      {(myRequestStatus === "rejected" || myRequestStatus === "cancelled") && match.status === "open" && (
                        <TouchableOpacity style={styles.primaryBtn} onPress={onRequestJoin} disabled={actionLoading}>
                          <Text style={styles.primaryText}>{actionLoading ? "Sending..." : "Request Again"}</Text>
                        </TouchableOpacity>
                      )}
                      {myRequestStatus === "left" && (
                        <View style={[styles.primaryBtn, { backgroundColor: "#94A3B8" }]}>
                          <Text style={styles.primaryText}>You left this match</Text>
                        </View>
                      )}
                    </>
                  )}

                  {!isHost && amAcceptedParticipant && (
                    <>
                      {match.status === "live" ? (
                        <TouchableOpacity style={[styles.primaryBtn, { backgroundColor: "#DC2626" }]} onPress={() => router.push(`/live-match/${id}` as any)} disabled={actionLoading}>
                          <Text style={styles.primaryText}>🔴 Watch Live</Text>
                        </TouchableOpacity>
                      ) : (
                        <View style={[styles.primaryBtn, { backgroundColor: "#94A3B8" }]}>
                          <Text style={styles.primaryText}>⏳ Waiting for Host</Text>
                        </View>
                      )}
                      {(match.status === "open" || match.status === "upcoming" || match.status === "full") && (
                        <TouchableOpacity style={styles.secondaryBtn} onPress={onLeave} disabled={actionLoading}>
                          <Text style={styles.secondaryText}>Leave Match</Text>
                        </TouchableOpacity>
                      )}
                    </>
                  )}
                </View>
              )}

              {/* Host actions */}
              {isHost && match.status !== "cancelled" && (
                <View style={{ marginTop: 8 }}>
                  {/* Invite Players button */}
                  {match.status !== "completed" && (
                    <View style={styles.actionRow}>
                      <TouchableOpacity 
                        style={styles.primaryBtn} 
                        onPress={() => router.push({ pathname: "/matchmaking/find-players", params: { match_id: id } })}
                      >
                        <Ionicons name="person-add-outline" size={18} color="#FFFFFF" style={{ marginRight: 6 }} />
                        <Text style={styles.primaryText}>Invite Players</Text>
                      </TouchableOpacity>
                    </View>
                  )}
                  
                  {/* Live lifecycle action buttons */}
                  <View style={styles.actionRow}>
                    {match.status === "open" || match.status === "upcoming" || match.status === "full" ? (
                      <TouchableOpacity 
                        style={[styles.primaryBtn, { backgroundColor: "#16A34A" }]} 
                        onPress={() => router.push(`/live-match/${id}` as any)}
                      >
                        <Ionicons name="play" size={18} color="#FFFFFF" style={{ marginRight: 6 }} />
                        <Text style={styles.primaryText}>Start Match</Text>
                      </TouchableOpacity>
                    ) : match.status === "live" ? (
                      <TouchableOpacity 
                        style={[styles.primaryBtn, { backgroundColor: "#DC2626" }]} 
                        onPress={() => router.push(`/live-match/${id}` as any)}
                      >
                        <Ionicons name="logo-youtube" size={18} color="#FFFFFF" style={{ marginRight: 6 }} />
                        <Text style={styles.primaryText}>Watch Live</Text>
                      </TouchableOpacity>
                    ) : match.status === "completed" ? (
                      <TouchableOpacity 
                        style={[styles.primaryBtn, { backgroundColor: "#2563EB" }]} 
                        onPress={() => router.push(`/live-match/${id}` as any)}
                      >
                        <Ionicons name="trophy-outline" size={18} color="#FFFFFF" style={{ marginRight: 6 }} />
                        <Text style={styles.primaryText}>View Summary</Text>
                      </TouchableOpacity>
                    ) : null}
                  </View>

                  {/* Cancel Match Option if upcoming */}
                  {(match.status === "open" || match.status === "upcoming" || match.status === "full") && (
                    <View style={styles.actionRow}>
                      <TouchableOpacity 
                        style={styles.dangerBtn} 
                        onPress={() => setShowCancelModal(true)}
                        disabled={cancelLoading}
                      >
                        <Text style={styles.primaryText}>Cancel Match</Text>
                      </TouchableOpacity>
                    </View>
                  )}
                </View>
              )}
            </View>

            {/* Participants Title */}
            <Text style={styles.sectionTitle}>Participants ({participants.length})</Text>
          </View>
        }
        renderItem={({ item }) => {
          const profile = Array.isArray(item.profiles) ? item.profiles[0] : item.profiles;
          return (
            <TouchableOpacity 
              style={styles.participant} 
              onPress={() => router.push(`/player/${item.user_id}` as any)}
            >
              <Image
                source={{ uri: (profile as any)?.avatar_url || "https://i.pravatar.cc/150?img=12" }}
                style={styles.participantAvatar}
              />
              <View style={{ flex: 1, marginLeft: 10 }}>
                <Text style={styles.participantName}>
                  {profile?.full_name || "Player"} {item.role === "host" ? "👑 (Host)" : ""}
                </Text>
                <Text style={styles.meta}>
                  {profile?.skill_level || "Intermediate"} · Rating: {(profile?.rating ?? 4.5).toFixed(1)}
                </Text>
              </View>
              {match.status === "completed" && item.user_id !== myUserId ? (
                <TouchableOpacity 
                  style={styles.rateBtn} 
                  onPress={(e) => {
                    e.stopPropagation();
                    submitReview(item.user_id);
                  }}
                >
                  <Text style={styles.rateText}>Rate</Text>
                </TouchableOpacity>
              ) : null}
            </TouchableOpacity>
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

      {/* Cancellation Reason Modal */}
      <Modal visible={showCancelModal} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>Cancel Match</Text>
            <Text style={styles.modalDescription}>
              Are you sure you want to cancel this match? This action is permanent and all participants will be notified.
            </Text>
            
            <TextInput
              style={styles.textInput}
              placeholder="Enter reason for cancellation (required)..."
              placeholderTextColor="#94A3B8"
              value={cancelReasonText}
              onChangeText={setCancelReasonText}
              multiline
              numberOfLines={4}
              editable={!cancelLoading}
            />
            
            <View style={styles.modalActions}>
              <TouchableOpacity 
                style={styles.modalCancelBtn} 
                onPress={() => {
                  setShowCancelModal(false);
                  setCancelReasonText("");
                }}
                disabled={cancelLoading}
              >
                <Text style={styles.modalCancelText}>Go Back</Text>
              </TouchableOpacity>
              <TouchableOpacity 
                style={[
                  styles.modalSubmitBtn, 
                  (!cancelReasonText.trim() || cancelLoading) && styles.modalSubmitBtnDisabled
                ]} 
                onPress={async () => {
                  if (!cancelReasonText.trim() || !id || !match) return;
                  
                  const prevMatchState = { ...match };
                  const reason = cancelReasonText.trim();
                  
                  // 1. Optimistic UI update: instantly set to cancelled status
                  setMatch({
                    ...match,
                    status: "cancelled",
                    cancel_reason: reason,
                    cancelled_by: "host",
                  });
                  
                  // 2. Instantly close modal and clear inputs to prevent stuck feel
                  setShowCancelModal(false);
                  setCancelReasonText("");
                  setCancelLoading(true);
                  
                  try {
                    // 3. Sync update with server in background
                    const { error } = await updateMatchStatus(id, "cancelled", reason);
                    if (error) throw error;
                    
                    // 4. Silent refresh in background
                    load();
                  } catch (err: any) {
                    // 5. Revert on error
                    setMatch(prevMatchState);
                    Alert.alert("Cancellation failed", err.message || "Failed to cancel match.");
                  } finally {
                    setCancelLoading(false);
                  }
                }}
                disabled={!cancelReasonText.trim() || cancelLoading}
              >
                <Text style={styles.modalSubmitText}>
                  {cancelLoading ? "Cancelling..." : "Cancel Match"}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

// ─── Status Styles Helpers ───────────────────────────────────────────────────
const getStatusStyle = (status: string) => {
  if (status === "live") return { backgroundColor: "#FEE2E2" };
  if (status === "completed") return { backgroundColor: "#DBEAFE" };
  if (status === "cancelled") return { backgroundColor: "#FEE2E2" };
  if (status === "open" || status === "upcoming") return { backgroundColor: "#ECFDF5" };
  return { backgroundColor: "#F1F5F9" };
};

const getStatusTextStyle = (status: string) => {
  if (status === "live") return { color: "#DC2626" };
  if (status === "completed") return { color: "#2563EB" };
  if (status === "cancelled") return { color: "#DC2626" };
  if (status === "open" || status === "upcoming") return { color: "#16A34A" };
  return { color: "#64748B" };
};

// ─── Styles ──────────────────────────────────────────────────────────────────
const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#F8FAFC" },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 10,
    backgroundColor: "#FFFFFF",
    borderBottomWidth: 1,
    borderBottomColor: "#E2E8F0",
    gap: 12,
  },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "#F1F5F9",
    alignItems: "center",
    justifyContent: "center",
  },
  headerTitle: { color: "#0F172A", fontSize: 20, fontWeight: "800" },
  card: { backgroundColor: "#FFFFFF", margin: 16, padding: 16, borderRadius: 16, borderWidth: 1, borderColor: "#E2E8F0" },
  
  matchHeaderRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 12 },
  sportBadge: { flexDirection: "row", alignItems: "center", backgroundColor: "#ECFDF5", paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8, gap: 4 },
  sportBadgeText: { fontSize: 12, fontWeight: "700", color: "#15803D" },
  statusBadge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8 },
  statusBadgeText: { fontSize: 11, fontWeight: "800", textTransform: "uppercase" },

  title: { fontSize: 20, fontWeight: "800", color: "#0F172A" },
  descriptionText: { fontSize: 14, color: "#475569", marginTop: 6, lineHeight: 20 },
  divider: { height: 1, backgroundColor: "#E2E8F0", marginVertical: 14 },
  
  detailRow: { flexDirection: "row", alignItems: "flex-start", marginBottom: 12, gap: 10 },
  detailIcon: { marginTop: 2 },
  detailLabel: { fontSize: 11, fontWeight: "800", color: "#94A3B8", textTransform: "uppercase", letterSpacing: 0.5 },
  detailValue: { fontSize: 14, fontWeight: "600", color: "#334155", marginTop: 2 },
  
  statsRow: { flexDirection: "row", borderTopWidth: 1, borderTopColor: "#F1F5F9", paddingTop: 14, marginTop: 8 },
  statCol: { flex: 1, alignItems: "center", gap: 4 },
  statLabel: { fontSize: 11, fontWeight: "800", color: "#94A3B8", textTransform: "uppercase" },
  statValue: { fontSize: 14, fontWeight: "700", color: "#0F172A" },

  subSectionTitle: { fontSize: 11, fontWeight: "800", color: "#94A3B8", textTransform: "uppercase", letterSpacing: 1, marginTop: 16, marginBottom: 8 },
  hostProfileContainer: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F8FAFC",
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    marginBottom: 8,
  },
  hostAvatar: { width: 40, height: 40, borderRadius: 20 },
  hostName: { fontSize: 14, fontWeight: "800", color: "#0F172A" },
  hostMeta: { fontSize: 12, color: "#64748B", marginTop: 2 },
  noHostText: { fontSize: 13, color: "#94A3B8", fontStyle: "italic" },

  meta: { color: "#64748B", marginTop: 2, fontSize: 12 },
  actionRow: { flexDirection: "row", gap: 10, marginTop: 10 },
  primaryBtn: { flex: 1, backgroundColor: "#16A34A", padding: 12, borderRadius: 12, alignItems: "center", justifyContent: "center", flexDirection: "row", minHeight: 44 },
  secondaryBtn: { flex: 1, backgroundColor: "#DCFCE7", padding: 12, borderRadius: 12, alignItems: "center", justifyContent: "center", minHeight: 44 },
  dangerBtn: { flex: 1, backgroundColor: "#FEF2F2", borderWidth: 1, borderColor: "#FCA5A5", padding: 12, borderRadius: 12, alignItems: "center", justifyContent: "center", minHeight: 44 },
  primaryText: { color: "#FFFFFF", fontWeight: "800", fontSize: 14 },
  secondaryText: { color: "#166534", fontWeight: "800", fontSize: 14 },

  pendingBanner: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FEF3C7",
    borderWidth: 1,
    borderColor: "#FDE68A",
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
    borderWidth: 1,
    borderColor: "#FCA5A5",
    borderRadius: 10,
    padding: 10,
    marginTop: 12,
    gap: 8,
  },
  rejectedBannerText: { fontSize: 13, fontWeight: "600", color: "#DC2626" },

  cancellationBanner: {
    flexDirection: "row",
    backgroundColor: "#FEF2F2",
    borderWidth: 1,
    borderColor: "#FCA5A5",
    borderRadius: 12,
    padding: 12,
    marginTop: 14,
    gap: 8,
  },
  cancellationTitle: { fontSize: 14, fontWeight: "800", color: "#991B1B" },
  cancellationMeta: { fontSize: 12, fontWeight: "600", color: "#991B1B", marginTop: 2 },
  cancellationReason: { fontSize: 12, color: "#B91C1C", marginTop: 2 },

  sectionTitle: { marginHorizontal: 16, marginTop: 14, marginBottom: 8, fontSize: 15, fontWeight: "800", color: "#0F172A" },
  participant: { marginHorizontal: 16, marginBottom: 8, padding: 12, borderRadius: 12, backgroundColor: "#FFFFFF", borderWidth: 1, borderColor: "#E2E8F0", flexDirection: "row", alignItems: "center" },
  participantAvatar: { width: 36, height: 36, borderRadius: 18 },
  participantName: { fontWeight: "800", color: "#0F172A", fontSize: 14 },
  rateBtn: { backgroundColor: "#FEF3C7", borderRadius: 8, paddingHorizontal: 12, paddingVertical: 6 },
  rateText: { color: "#92400E", fontWeight: "800", fontSize: 12 },
  reviewBox: { paddingTop: 8, paddingBottom: 40 },
  input: { marginHorizontal: 16, marginBottom: 10, backgroundColor: "#FFFFFF", borderRadius: 12, padding: 12, borderWidth: 1, borderColor: "#E2E8F0" },
  feedback: { minHeight: 72, textAlignVertical: "top" },
  hint: { marginHorizontal: 16, color: "#64748B", fontSize: 12 },

  // Modal Styles
  modalOverlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.5)", justifyContent: "center", alignItems: "center" },
  modalContent: { backgroundColor: "#FFFFFF", borderRadius: 16, padding: 20, width: "85%", maxWidth: 360, elevation: 5 },
  modalTitle: { fontSize: 18, fontWeight: "800", color: "#0F172A", marginBottom: 8 },
  modalDescription: { fontSize: 13, color: "#64748B", lineHeight: 18, marginBottom: 16 },
  textInput: { backgroundColor: "#F8FAFC", borderWidth: 1, borderColor: "#E2E8F0", borderRadius: 12, padding: 12, fontSize: 14, minHeight: 80, textAlignVertical: "top", marginBottom: 16 },
  modalActions: { flexDirection: "row", gap: 10 },
  modalCancelBtn: { flex: 1, backgroundColor: "#F1F5F9", padding: 12, borderRadius: 12, alignItems: "center" },
  modalCancelText: { color: "#475569", fontWeight: "700" },
  modalSubmitBtn: { flex: 1, backgroundColor: "#DC2626", padding: 12, borderRadius: 12, alignItems: "center" },
  modalSubmitBtnDisabled: { backgroundColor: "#FCA5A5" },
  modalSubmitText: { color: "#FFFFFF", fontWeight: "800" },
});
