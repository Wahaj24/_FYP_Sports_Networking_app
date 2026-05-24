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
  cancelJoinRequest,
  syncMatchPlayerCount
} from "@/services/matches";
import { createReview } from "@/services/reviews";
import { supabase } from "@/utils/supabase";
import { Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter, useFocusEffect } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { Alert, FlatList, Image, StyleSheet, Text, TextInput, TouchableOpacity, View, ActivityIndicator, Modal } from "react-native";
import { useTheme } from "@/constants/theme";

type Participant = {
  user_id: string;
  role: string;
  status: string;
  profiles?: { full_name?: string; rating?: number; skill_level?: string; avatar_url?: string } | { full_name?: string; rating?: number; skill_level?: string; avatar_url?: string }[];
};

export default function MatchDetail() {
  const router = useRouter();
  const { theme, isDark } = useTheme();
  const styles = getStyles(theme, isDark);
  const { id } = useLocalSearchParams<{ id: string }>();
  const [match, setMatch] = useState<MatchRow | null>(null);
  const [participants, setParticipants] = useState<Participant[]>([]);
  const [myUserId, setMyUserId] = useState("");
  const [myRequestStatus, setMyRequestStatus] = useState<string | null>(null);
  const [myRequestType, setMyRequestType] = useState<"request" | "invite" | null>(null);
  const [rating, setRating] = useState("5");
  const [feedback, setFeedback] = useState("");
  const [actionLoading, setActionLoading] = useState(false);
  const [actionLoadingText, setActionLoadingText] = useState("Updating...");
  const [showCancelModal, setShowCancelModal] = useState(false);
  const [cancelReasonText, setCancelReasonText] = useState("");
  const [cancelLoading, setCancelLoading] = useState(false);
  const [pageLoading, setPageLoading] = useState(true);

  const load = useCallback(async () => {
    if (!id) return;
    try {
      // Proactively sync player count on load
      const syncRes = await syncMatchPlayerCount(id);

      const [user, matchResult, participantsResult] = await Promise.all([
        getCurrentUser(),
        getMatchById(id),
        getMatchParticipants(id),
      ]);
      setMyUserId(user?.id ?? "");
      
      const fetchedMatch = (matchResult.data as MatchRow) ?? null;
      if (fetchedMatch && syncRes) {
        fetchedMatch.current_players = syncRes.current_players;
        fetchedMatch.status = syncRes.status;
      }
      setMatch(fetchedMatch);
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
          setMyRequestType(null);
        } else if (myParticipation?.status === "left") {
          // If they left, they can request again
          setMyRequestStatus("left");
          setMyRequestType(null);
        } else if (latestActive) {
          setMyRequestStatus(latestActive.status);
          setMyRequestType(latestActive.type);
        } else {
          setMyRequestStatus(null);
          setMyRequestType(null);
        }
      } else {
        setMyRequestStatus(null);
        setMyRequestType(null);
      }
    } catch (err) {
      console.error("Failed to load match details", err);
    } finally {
      setPageLoading(false);
    }
  }, [id]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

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
  const isPastMatch = match && new Date(match.scheduled_at).getTime() < Date.now() && match.status !== "live" && match.status !== "completed" && match.status !== "cancelled";

  // ─── Actions ────────────────────────────────────────────────────────────

  const onRequestJoin = async () => {
    if (!id || !match) return;
    const isExpired = new Date(match.scheduled_at).getTime() < Date.now() && match.status !== "live" && match.status !== "completed" && match.status !== "cancelled";
    if (match.status === "live" || match.status === "completed" || match.status === "cancelled" || isExpired) {
      Alert.alert("Cannot Join Match", "This match is no longer open for requests.");
      return;
    }
    setActionLoading(true);
    setActionLoadingText("Sending Request...");
    try {
      const { error } = await requestToJoinMatch(id);
      if (error) {
        Alert.alert("Could not join", error.message || "Failed to submit request.");
        return;
      }
      setMyRequestStatus("pending");
      await load();
    } catch (err: any) {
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
    setActionLoadingText("Withdrawing Request...");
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

    if (isHost) {
      Alert.alert(
        "Cannot Leave Match",
        "Hosts should cancel the match instead of leaving."
      );
      return;
    }

    const isExpired = new Date(match.scheduled_at).getTime() < Date.now() && match.status !== "live" && match.status !== "completed" && match.status !== "cancelled";

    if (
      match.status === "live" ||
      match.status === "completed" ||
      match.status === "cancelled" ||
      isExpired
    ) {
      Alert.alert(
        "Cannot Leave Match",
        "You can only leave a match before it has started, completed, or been cancelled."
      );
      return;
    }

    Alert.alert(
      "Leave Match",
      "Are you sure you want to leave this match?",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Leave Match",
          style: "destructive",
          onPress: async () => {
            setActionLoading(true);
            setActionLoadingText("Leaving...");

            try {
              const { error } = await leaveMatch(id);
              if (error) throw error;

              await syncMatchPlayerCount(id);
              await load();
            } catch (err: any) {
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
        <ActivityIndicator size="large" color={theme.primary} />
        <Text style={{ marginTop: 12, color: theme.mutedText, fontWeight: "600" }}>Loading match details...</Text>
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
          <Ionicons name="arrow-back" size={22} color={theme.text} />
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
                  <Ionicons name="football-outline" size={14} color={theme.success} />
                  <Text style={styles.sportBadgeText}>{match.sport}</Text>
                </View>
                <View style={[styles.statusBadge, isPastMatch ? { backgroundColor: theme.warning + "22" } : getStatusStyle(match.status, theme)]}>
                  <Text style={[styles.statusBadgeText, isPastMatch ? { color: theme.warning } : getStatusTextStyle(match.status, theme)]}>
                    {isPastMatch ? "Expired" : match.status}
                  </Text>
                </View>
              </View>

              <Text style={styles.title}>{match.title || `${match.sport} Match`}</Text>
              {match.description && <Text style={styles.descriptionText}>{match.description}</Text>}

              <View style={styles.divider} />

              <View style={styles.detailRow}>
                <Ionicons name="location-outline" size={16} color={theme.mutedText} style={styles.detailIcon} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.detailLabel}>Venue & Address</Text>
                  <Text style={styles.detailValue}>{match.location}</Text>
                </View>
              </View>

              <View style={styles.detailRow}>
                <Ionicons name="calendar-outline" size={16} color={theme.mutedText} style={styles.detailIcon} />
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
                  <Ionicons name="bar-chart-outline" size={16} color={theme.mutedText} style={{ marginBottom: 2 }} />
                  <Text style={styles.statLabel}>Skill Level</Text>
                  <Text style={styles.statValue}>{match.level || "Open Level"}</Text>
                </View>
                <View style={styles.statCol}>
                  <Ionicons name="people-outline" size={16} color={theme.mutedText} style={{ marginBottom: 2 }} />
                  <Text style={styles.statLabel}>Players</Text>
                  <Text style={styles.statValue}>{match.current_players} / {match.max_players}</Text>
                </View>
              </View>

              {match.status === "cancelled" && (
                <View style={styles.cancellationBanner}>
                  <Ionicons name="alert-circle-outline" size={18} color={theme.danger} style={{ marginTop: 2 }} />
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
                  <Ionicons name="chevron-forward" size={18} color={theme.mutedText} />
                </TouchableOpacity>
              ) : (
                <Text style={styles.noHostText}>Loading host profile...</Text>
              )}

              {/* User's request status */}
              {match.status !== "cancelled" && (
                <>
                  {isPastMatch && (
                    <View style={styles.expiredBanner}>
                      <Ionicons name="information-circle-outline" size={16} color={theme.warning} />
                      <Text style={styles.expiredBannerText}>
                        This match time has passed and the match was not started.
                      </Text>
                    </View>
                  )}
                  {myRequestStatus === "pending" && myRequestType === "invite" && !amAcceptedParticipant && !isPastMatch && (
                    <View style={styles.inviteBanner}>
                      <Ionicons name="mail-outline" size={16} color={theme.primary} />
                      <Text style={styles.inviteBannerText}>
                        You have been invited to this match. Manage this invite from Requests.
                      </Text>
                    </View>
                  )}
                  {myRequestStatus === "pending" && myRequestType === "request" && !amAcceptedParticipant && !isPastMatch && (
                    <View style={styles.pendingBanner}>
                      <Ionicons name="time-outline" size={16} color={theme.warning} />
                      <Text style={styles.pendingBannerText}>Your join request is pending approval</Text>
                    </View>
                  )}
                  {myRequestStatus === "rejected" && !amAcceptedParticipant && !isPastMatch && (
                    <View style={styles.rejectedBanner}>
                      <Ionicons name="close-circle-outline" size={16} color={theme.danger} />
                      <Text style={styles.rejectedBannerText}>Your join request was declined</Text>
                    </View>
                  )}
                  {myRequestStatus === "cancelled" && !amAcceptedParticipant && !isPastMatch && (
                    <View style={[styles.rejectedBanner, { backgroundColor: theme.chip, borderColor: theme.border }]}>
                      <Ionicons name="close-circle-outline" size={16} color={theme.mutedText} />
                      <Text style={[styles.rejectedBannerText, { color: theme.mutedText }]}>Your join request was withdrawn</Text>
                    </View>
                  )}
                  {myRequestStatus === "left" && !amAcceptedParticipant && !isPastMatch && (
                    <View style={[styles.rejectedBanner, { backgroundColor: theme.chip, borderColor: theme.border }]}>
                      <Ionicons name="exit-outline" size={16} color={theme.mutedText} />
                      <Text style={[styles.rejectedBannerText, { color: theme.mutedText }]}>You left this match</Text>
                    </View>
                  )}
                </>
              )}

              {/* Normal Participant Actions */}
              {match.status !== "cancelled" && match.status !== "completed" && (
                <View style={styles.actionRow}>
                  {actionLoading ? (
                    <View style={[styles.primaryBtn, { backgroundColor: theme.chip }]}>
                      <ActivityIndicator size="small" color={theme.mutedText} style={{ marginRight: 6 }} />
                      <Text style={[styles.primaryText, { color: theme.mutedText }]}>{actionLoadingText}</Text>
                    </View>
                  ) : isPastMatch ? (
                    <View style={[styles.primaryBtn, { backgroundColor: theme.chip }]}>
                      <Text style={[styles.primaryText, { color: theme.mutedText }]}>Match has expired</Text>
                    </View>
                  ) : (
                    <>
                      {!amAcceptedParticipant && !isHost && (
                        <>
                          {myRequestStatus === null && match.status === "open" && (
                            <TouchableOpacity style={styles.primaryBtn} onPress={onRequestJoin} disabled={actionLoading}>
                              <Text style={styles.primaryText}>{actionLoading ? "Sending..." : "Request to Join"}</Text>
                            </TouchableOpacity>
                          )}
                          {myRequestStatus === null && match.status === "full" && (
                            <View style={[styles.primaryBtn, { backgroundColor: theme.chip }]}>
                              <Text style={[styles.primaryText, { color: theme.mutedText }]}>Match is full</Text>
                            </View>
                          )}
                          {myRequestStatus === "pending" && myRequestType === "request" && (
                            <TouchableOpacity style={[styles.primaryBtn, { backgroundColor: theme.danger }]} onPress={onCancelRequest} disabled={actionLoading}>
                              <Text style={styles.primaryText}>{actionLoading ? "Withdrawing..." : "Cancel Request"}</Text>
                            </TouchableOpacity>
                          )}
                          {myRequestStatus === "pending" && myRequestType === "invite" && (
                            <TouchableOpacity style={styles.primaryBtn} onPress={() => router.push("/notifications" as any)}>
                              <Ionicons name="notifications-outline" size={18} color="#FFFFFF" style={{ marginRight: 6 }} />
                              <Text style={styles.primaryText}>Go to Requests</Text>
                            </TouchableOpacity>
                          )}
                          {(myRequestStatus === "rejected" || myRequestStatus === "cancelled") && match.status === "open" && (
                            <TouchableOpacity style={styles.primaryBtn} onPress={onRequestJoin} disabled={actionLoading}>
                              <Text style={styles.primaryText}>{actionLoading ? "Sending..." : "Request Again"}</Text>
                            </TouchableOpacity>
                          )}
                          {(myRequestStatus === "rejected" || myRequestStatus === "cancelled") && match.status === "full" && (
                            <View style={[styles.primaryBtn, { backgroundColor: theme.chip }]}>
                              <Text style={[styles.primaryText, { color: theme.mutedText }]}>Match is full</Text>
                            </View>
                          )}
                          {myRequestStatus === "left" && (
                            <View style={[styles.primaryBtn, { backgroundColor: theme.chip }]}>
                              <Text style={[styles.primaryText, { color: theme.mutedText }]}>You left this match</Text>
                            </View>
                          )}
                        </>
                      )}

                      {!isHost && amAcceptedParticipant && (
                        <>
                          {match.status === "live" ? (
                            <TouchableOpacity style={[styles.primaryBtn, { backgroundColor: theme.danger }]} onPress={() => router.push(`/live-match/${id}` as any)} disabled={actionLoading}>
                              <Text style={styles.primaryText}>🔴 Watch Live</Text>
                            </TouchableOpacity>
                          ) : (
                            <View style={[styles.primaryBtn, { backgroundColor: theme.chip }]}>
                              <Text style={[styles.primaryText, { color: theme.mutedText }]}>⏳ Waiting for Host</Text>
                            </View>
                          )}
                          {(match.status === "open" || match.status === "upcoming" || match.status === "full") && (
                            <TouchableOpacity style={styles.secondaryBtn} onPress={onLeave} disabled={actionLoading}>
                              <Text style={styles.secondaryText}>{actionLoading ? "Leaving..." : "Leave Match"}</Text>
                            </TouchableOpacity>
                          )}
                        </>
                      )}
                    </>
                  )}
                </View>
              )}

              {/* Completed Match View Summary for Host & Accepted Participants */}
              {match.status === "completed" && (isHost || amAcceptedParticipant) && (
                <View style={styles.actionRow}>
                  <TouchableOpacity 
                    style={[styles.primaryBtn, { backgroundColor: theme.primary }]} 
                    onPress={() => router.push(`/live-match/${id}` as any)}
                  >
                    <Ionicons name="trophy-outline" size={18} color={isDark ? theme.background : "#FFFFFF"} style={{ marginRight: 6 }} />
                    <Text style={styles.primaryText}>View Summary</Text>
                  </TouchableOpacity>
                </View>
              )}

              {/* Host actions */}
              {isHost && match.status !== "cancelled" && match.status !== "completed" && (
                <View style={{ marginTop: 8 }}>
                  {isPastMatch ? (
                    <View style={styles.actionRow}>
                      <View style={[styles.primaryBtn, { backgroundColor: theme.chip }]}>
                        <Text style={[styles.primaryText, { color: theme.mutedText }]}>Match has expired</Text>
                      </View>
                    </View>
                  ) : actionLoading ? (
                    <View style={styles.actionRow}>
                      <View style={[styles.primaryBtn, { backgroundColor: theme.chip }]}>
                        <ActivityIndicator size="small" color={theme.mutedText} style={{ marginRight: 6 }} />
                        <Text style={[styles.primaryText, { color: theme.mutedText }]}>{actionLoadingText}</Text>
                      </View>
                    </View>
                  ) : (
                    <>
                      {/* Invite Players button */}
                      <View style={styles.actionRow}>
                        {match.status === "live" ? (
                          <View style={[styles.primaryBtn, { backgroundColor: theme.chip }]}>
                            <Ionicons name="person-add-outline" size={18} color={theme.mutedText} style={{ marginRight: 6 }} />
                            <Text style={[styles.primaryText, { color: theme.mutedText }]}>Match is Live</Text>
                          </View>
                        ) : match.status === "full" ? (
                          <View style={[styles.primaryBtn, { backgroundColor: theme.chip }]}>
                            <Ionicons name="person-add-outline" size={18} color={theme.mutedText} style={{ marginRight: 6 }} />
                            <Text style={[styles.primaryText, { color: theme.mutedText }]}>Match is Full</Text>
                          </View>
                        ) : (
                          <TouchableOpacity 
                            style={styles.primaryBtn} 
                            onPress={() => router.push({ pathname: "/matchmaking/find-players", params: { match_id: id } })}
                            disabled={actionLoading}
                          >
                            <Ionicons name="person-add-outline" size={18} color={isDark ? theme.background : "#FFFFFF"} style={{ marginRight: 6 }} />
                            <Text style={styles.primaryText}>Invite Players</Text>
                          </TouchableOpacity>
                        )}
                      </View>
                      
                      {/* Live lifecycle action buttons */}
                      <View style={styles.actionRow}>
                        {match.status === "open" || match.status === "upcoming" || match.status === "full" ? (
                          <TouchableOpacity 
                            style={[
                              styles.primaryBtn, 
                              { backgroundColor: theme.success },
                              participants.length < 2 && { opacity: 0.5 }
                            ]} 
                            onPress={async () => {
                              if (participants.length < 2) {
                                Alert.alert("Cannot Start Match", "At least 2 players are required to start the match.");
                                return;
                              }

                              setActionLoading(true);
                              setActionLoadingText("Starting Match...");
                              try {
                                const { count, error } = await supabase
                                  .from("match_participants")
                                  .select("*", { count: "exact", head: true })
                                  .eq("match_id", id)
                                  .eq("status", "accepted");
                                
                                if (error) throw error;

                                const freshCount = count ?? 0;
                                if (freshCount < 2) {
                                  Alert.alert("Cannot Start Match", "At least 2 players are required to start the match.");
                                  await syncMatchPlayerCount(id);
                                  await load();
                                  return;
                                }

                                router.push(`/live-match/${id}` as any);
                              } catch (err: any) {
                                Alert.alert("Error", err.message || "Failed to verify player count.");
                              } finally {
                                setActionLoading(false);
                              }
                            }}
                          >
                            <Ionicons name="play" size={18} color={isDark ? theme.background : "#FFFFFF"} style={{ marginRight: 6 }} />
                            <Text style={styles.primaryText}>Start Match</Text>
                          </TouchableOpacity>
                        ) : match.status === "live" ? (
                          <TouchableOpacity 
                            style={[styles.primaryBtn, { backgroundColor: theme.danger }]} 
                            onPress={() => router.push(`/live-match/${id}` as any)}
                          >
                            <Ionicons name="logo-youtube" size={18} color={isDark ? theme.background : "#FFFFFF"} style={{ marginRight: 6 }} />
                            <Text style={styles.primaryText}>Watch Live</Text>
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
                            <Text style={[styles.primaryText, { color: theme.danger }]}>Cancel Match</Text>
                          </TouchableOpacity>
                        </View>
                      )}
                    </>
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
              placeholderTextColor={theme.placeholder}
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
const getStatusStyle = (status: string, theme: any) => {
  if (status === "live") return { backgroundColor: theme.danger + "22" };
  if (status === "completed") return { backgroundColor: theme.softGreen };
  if (status === "cancelled") return { backgroundColor: theme.danger + "22" };
  if (status === "open" || status === "upcoming") return { backgroundColor: theme.softGreen };
  return { backgroundColor: theme.chip };
};

const getStatusTextStyle = (status: string, theme: any) => {
  if (status === "live") return { color: theme.danger };
  if (status === "completed") return { color: theme.primary };
  if (status === "cancelled") return { color: theme.danger };
  if (status === "open" || status === "upcoming") return { color: theme.success };
  return { color: theme.mutedText };
};

// ─── Styles ──────────────────────────────────────────────────────────────────
const getStyles = (theme: any, isDark: boolean) => StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.background },
  center: { flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: theme.background },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 10,
    backgroundColor: theme.surface,
    borderBottomWidth: 1,
    borderBottomColor: theme.border,
    gap: 12,
  },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: theme.chip,
    alignItems: "center",
    justifyContent: "center",
  },
  headerTitle: { color: theme.text, fontSize: 20, fontWeight: "800" },
  card: { backgroundColor: theme.card, margin: 16, padding: 16, borderRadius: 16, borderWidth: 1, borderColor: theme.border, shadowColor: theme.shadow, shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.1, shadowRadius: 4, elevation: 2 },
  
  matchHeaderRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 12 },
  sportBadge: { flexDirection: "row", alignItems: "center", backgroundColor: theme.softGreen, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8, gap: 4 },
  sportBadgeText: { fontSize: 12, fontWeight: "700", color: theme.success },
  statusBadge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8 },
  statusBadgeText: { fontSize: 11, fontWeight: "800", textTransform: "uppercase" },

  title: { fontSize: 20, fontWeight: "800", color: theme.text },
  descriptionText: { fontSize: 14, color: theme.mutedText, marginTop: 6, lineHeight: 20 },
  divider: { height: 1, backgroundColor: theme.border, marginVertical: 14 },
  
  detailRow: { flexDirection: "row", alignItems: "flex-start", marginBottom: 12, gap: 10 },
  detailIcon: { marginTop: 2 },
  detailLabel: { fontSize: 11, fontWeight: "800", color: theme.mutedText, textTransform: "uppercase", letterSpacing: 0.5 },
  detailValue: { fontSize: 14, fontWeight: "600", color: theme.text, marginTop: 2 },
  
  statsRow: { flexDirection: "row", borderTopWidth: 1, borderTopColor: theme.border, paddingTop: 14, marginTop: 8 },
  statCol: { flex: 1, alignItems: "center", gap: 4 },
  statLabel: { fontSize: 11, fontWeight: "800", color: theme.mutedText, textTransform: "uppercase" },
  statValue: { fontSize: 14, fontWeight: "700", color: theme.text },

  subSectionTitle: { fontSize: 11, fontWeight: "800", color: theme.mutedText, textTransform: "uppercase", letterSpacing: 1, marginTop: 16, marginBottom: 8 },
  hostProfileContainer: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: theme.background,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: theme.border,
    marginBottom: 8,
  },
  hostAvatar: { width: 40, height: 40, borderRadius: 20 },
  hostName: { fontSize: 14, fontWeight: "800", color: theme.text },
  hostMeta: { fontSize: 12, color: theme.mutedText, marginTop: 2 },
  noHostText: { fontSize: 13, color: theme.mutedText, fontStyle: "italic" },

  meta: { color: theme.mutedText, marginTop: 2, fontSize: 12 },
  actionRow: { flexDirection: "row", gap: 10, marginTop: 10 },
  primaryBtn: { flex: 1, backgroundColor: theme.primary, padding: 12, borderRadius: 12, alignItems: "center", justifyContent: "center", flexDirection: "row", minHeight: 44 },
  secondaryBtn: { flex: 1, backgroundColor: theme.softGreen, padding: 12, borderRadius: 12, alignItems: "center", justifyContent: "center", minHeight: 44 },
  dangerBtn: { flex: 1, backgroundColor: theme.danger + "15", borderWidth: 1, borderColor: theme.danger, padding: 12, borderRadius: 12, alignItems: "center", justifyContent: "center", minHeight: 44 },
  primaryText: { color: isDark ? theme.background : "#FFFFFF", fontWeight: "800", fontSize: 14 },
  secondaryText: { color: theme.primary, fontWeight: "800", fontSize: 14 },

  pendingBanner: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: theme.warning + "22",
    borderWidth: 1,
    borderColor: theme.warning,
    borderRadius: 10,
    padding: 10,
    marginTop: 12,
    gap: 8,
  },
  pendingBannerText: { fontSize: 13, fontWeight: "600", color: theme.warning },
  expiredBanner: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: theme.warning + "15",
    borderWidth: 1,
    borderColor: theme.warning,
    borderRadius: 10,
    padding: 10,
    marginTop: 12,
    gap: 8,
  },
  expiredBannerText: { fontSize: 13, fontWeight: "600", color: theme.warning, flex: 1 },
  rejectedBanner: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: theme.danger + "15",
    borderWidth: 1,
    borderColor: theme.danger,
    borderRadius: 10,
    padding: 10,
    marginTop: 12,
    gap: 8,
  },
  rejectedBannerText: { fontSize: 13, fontWeight: "600", color: theme.danger },
  inviteBanner: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: theme.primary + "15",
    borderWidth: 1,
    borderColor: theme.primary,
    borderRadius: 10,
    padding: 10,
    marginTop: 12,
    gap: 8,
  },
  inviteBannerText: { fontSize: 13, fontWeight: "600", color: theme.primary, flex: 1 },

  cancellationBanner: {
    flexDirection: "row",
    backgroundColor: theme.danger + "15",
    borderWidth: 1,
    borderColor: theme.danger,
    borderRadius: 12,
    padding: 12,
    marginTop: 14,
    gap: 8,
  },
  cancellationTitle: { fontSize: 14, fontWeight: "800", color: theme.danger },
  cancellationMeta: { fontSize: 12, fontWeight: "600", color: theme.danger, marginTop: 2 },
  cancellationReason: { fontSize: 12, color: theme.danger, marginTop: 2 },

  sectionTitle: { marginHorizontal: 16, marginTop: 14, marginBottom: 8, fontSize: 15, fontWeight: "800", color: theme.text },
  participant: { marginHorizontal: 16, marginBottom: 8, padding: 12, borderRadius: 12, backgroundColor: theme.card, borderWidth: 1, borderColor: theme.border, flexDirection: "row", alignItems: "center" },
  participantAvatar: { width: 36, height: 36, borderRadius: 18 },
  participantName: { fontWeight: "800", color: theme.text, fontSize: 14 },
  rateBtn: { backgroundColor: theme.softGreen, borderRadius: 8, paddingHorizontal: 12, paddingVertical: 6 },
  rateText: { color: theme.success, fontWeight: "800", fontSize: 12 },
  reviewBox: { paddingTop: 8, paddingBottom: 40 },
  input: { marginHorizontal: 16, marginBottom: 10, backgroundColor: theme.input, borderRadius: 12, padding: 12, borderWidth: 1, borderColor: theme.border, color: theme.text },
  feedback: { minHeight: 72, textAlignVertical: "top" },
  hint: { marginHorizontal: 16, color: theme.mutedText, fontSize: 12 },

  // Modal Styles
  modalOverlay: { flex: 1, backgroundColor: theme.overlay, justifyContent: "center", alignItems: "center" },
  modalContent: { backgroundColor: theme.card, borderRadius: 16, padding: 20, width: "85%", maxWidth: 360, elevation: 5 },
  modalTitle: { fontSize: 18, fontWeight: "800", color: theme.text, marginBottom: 8 },
  modalDescription: { fontSize: 13, color: theme.mutedText, lineHeight: 18, marginBottom: 16 },
  textInput: { backgroundColor: theme.input, borderWidth: 1, borderColor: theme.border, borderRadius: 12, padding: 12, fontSize: 14, minHeight: 80, textAlignVertical: "top", marginBottom: 16, color: theme.text },
  modalActions: { flexDirection: "row", gap: 10 },
  modalCancelBtn: { flex: 1, backgroundColor: theme.chip, padding: 12, borderRadius: 12, alignItems: "center" },
  modalCancelText: { color: theme.text, fontWeight: "700" },
  modalSubmitBtn: { flex: 1, backgroundColor: theme.danger, padding: 12, borderRadius: 12, alignItems: "center" },
  modalSubmitBtnDisabled: { backgroundColor: theme.danger + "44" },
  modalSubmitText: { color: "#FFFFFF", fontWeight: "800" },
});
