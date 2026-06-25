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
  cancelJoinRequest,
  syncMatchPlayerCount,
  getLatestMatchRequest,
  MAX_MATCH_REQUEST_CANCELLATIONS,
} from "@/services/matches";
import { createReview } from "@/services/reviews";
import { supabase } from "@/utils/supabase";
import { Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter, useFocusEffect } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { Alert, FlatList, Image, StyleSheet, Text, TextInput, TouchableOpacity, View, ActivityIndicator, Modal } from "react-native";
import { useTheme } from "@/constants/theme";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { LinearGradient } from "expo-linear-gradient";
import { MatchDetailsSkeleton } from "@/components/ui/LoadingState";
import { useToast } from "@/hooks/useToast";

type Participant = {
  user_id: string;
  role: string;
  status: string;
  profiles?: { full_name?: string; rating?: number; skill_level?: string; avatar_url?: string } | { full_name?: string; rating?: number; skill_level?: string; avatar_url?: string }[];
};

const getSportHeroImage = (sportName: string): string => {
  const s = (sportName || "").toLowerCase();
  if (s.includes("foot") || s.includes("soccer")) {
    return "https://images.unsplash.com/photo-1508098682722-e99c43a406b2?auto=format&fit=crop&w=800&q=80"; // Soccer field
  }
  if (s.includes("cricket")) {
    return "https://images.unsplash.com/photo-1531415080290-b9b682e547ac?auto=format&fit=crop&w=800&q=80"; // Cricket ground
  }
  if (s.includes("badminton")) {
    return "https://images.unsplash.com/photo-1626224583764-f87db24ac4ea?auto=format&fit=crop&w=800&q=80"; // Badminton court
  }
  if (s.includes("tennis")) {
    return "https://images.unsplash.com/photo-1595435934249-5df7ed86e1c0?auto=format&fit=crop&w=800&q=80"; // Tennis court
  }
  if (s.includes("basket")) {
    return "https://images.unsplash.com/photo-1546519638-68e109498ffc?auto=format&fit=crop&w=800&q=80"; // Basketball court
  }
  return "https://images.unsplash.com/photo-1517649763962-0c623066013b?auto=format&fit=crop&w=800&q=80"; // Sports training
};

export default function MatchDetail() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { theme, isDark, gradients } = useTheme();
  const styles = getStyles(theme, isDark, gradients);
  const { showToast, showErrorToast } = useToast();
  const [imageError, setImageError] = useState(false);
  const { id } = useLocalSearchParams<{ id: string }>();
  const [match, setMatch] = useState<MatchRow | null>(null);
  const [participants, setParticipants] = useState<Participant[]>([]);
  const [myUserId, setMyUserId] = useState("");
  const [myRequestStatus, setMyRequestStatus] = useState<string | null>(null);
  const [myRequestType, setMyRequestType] = useState<"request" | "invite" | null>(null);
  const [myRequestCancelCount, setMyRequestCancelCount] = useState(0);
  const [myRequestAttemptCount, setMyRequestAttemptCount] = useState(0);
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
        const [participationResult, latestRequestResult, inviteResult] = await Promise.all([
          supabase
            .from("match_participants")
            .select("status")
            .eq("match_id", id)
            .eq("user_id", user.id)
            .maybeSingle(),
          getLatestMatchRequest(id, user.id),
          supabase
            .from("match_invites")
            .select("status, created_at, attempt_count")
            .eq("match_id", id)
            .eq("invited_user_id", user.id)
            .order("created_at", { ascending: false })
            .limit(1)
            .maybeSingle(),
        ]);

        const myParticipation = participationResult.data;
        const latestRequest = latestRequestResult.data;
        const latestInvite = inviteResult.data;
        const cancelCount = Number(latestRequest?.cancel_count ?? 0);

        const isAccepted = myParticipation?.status === "accepted";

        let latestActive: { status: string; created_at: string; type: "request" | "invite"; attempt_count?: number | null } | null = null;
        if (latestRequest && latestInvite) {
          const reqTime = new Date(latestRequest.created_at).getTime();
          const invTime = new Date(latestInvite.created_at).getTime();
          if (reqTime >= invTime) {
            latestActive = {
              status: latestRequest.status,
              created_at: latestRequest.created_at,
              type: "request",
              attempt_count: latestRequest.attempt_count,
            };
          } else {
            latestActive = {
              status: latestInvite.status,
              created_at: latestInvite.created_at,
              type: "invite",
              attempt_count: latestInvite.attempt_count,
            };
          }
        } else if (latestRequest) {
          latestActive = {
            status: latestRequest.status,
            created_at: latestRequest.created_at,
            type: "request",
            attempt_count: latestRequest.attempt_count,
          };
        } else if (latestInvite) {
          latestActive = {
            status: latestInvite.status,
            created_at: latestInvite.created_at,
            type: "invite",
            attempt_count: latestInvite.attempt_count,
          };
        }

        const attemptCount = Number(latestActive?.attempt_count ?? latestRequest?.attempt_count ?? latestInvite?.attempt_count ?? 0);

        if (isAccepted) {
          setMyRequestStatus("accepted");
          setMyRequestType(null);
          setMyRequestCancelCount(cancelCount);
          setMyRequestAttemptCount(attemptCount);
        } else if (myParticipation?.status === "left") {
          // If they left, they can request again
          setMyRequestStatus("left");
          setMyRequestType(null);
          setMyRequestCancelCount(cancelCount);
          setMyRequestAttemptCount(attemptCount);
        } else if (latestActive) {
          setMyRequestStatus(latestActive.status);
          setMyRequestType(latestActive.type);
          setMyRequestCancelCount(cancelCount);
          setMyRequestAttemptCount(attemptCount);
        } else {
          setMyRequestStatus(null);
          setMyRequestType(null);
          setMyRequestCancelCount(0);
          setMyRequestAttemptCount(0);
        }
      } else {
        setMyRequestStatus(null);
        setMyRequestType(null);
        setMyRequestCancelCount(0);
        setMyRequestAttemptCount(0);
      }
    } catch (err) {
      if (__DEV__) {
        console.error("Failed to load match details", err);
      }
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
          event: "*",
          schema: "public",
          table: "match_requests",
          filter: `match_id=eq.${id}`,
        },
        () => {
          load();
        }
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "match_invites",
          filter: `match_id=eq.${id}`,
        },
        () => {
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
  const isPastMatch = match && new Date(match.scheduled_at).getTime() < Date.now() && match.status !== "live" && match.status !== "completed" && match.status !== "cancelled";
  const hasReachedCancelLimit = myRequestCancelCount >= MAX_MATCH_REQUEST_CANCELLATIONS;

  // ─── Actions ────────────────────────────────────────────────────────────

  const onRequestJoin = async () => {
    if (!id || !match) return;
    const isExpired = new Date(match.scheduled_at).getTime() < Date.now() && match.status !== "live" && match.status !== "completed" && match.status !== "cancelled";
    if (match.status === "live" || match.status === "completed" || match.status === "cancelled" || isExpired) {
      showToast({ message: "This match is no longer open for requests.", type: "warning" });
      return;
    }
    setActionLoading(true);
    setActionLoadingText("Sending Request...");
    try {
      const { error } = await requestToJoinMatch(id);
      if (error) {
        showErrorToast(error, "Failed to submit request.");
        return;
      }
      setMyRequestStatus("pending");
      setMyRequestType("request");
      showToast({ message: "Request sent", type: "success" });
      await load();
    } catch (err: any) {
      showErrorToast(err, "Failed to submit request.");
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
      setMyRequestType("request");
      setMyRequestCancelCount((prev) => Math.min(prev + 1, MAX_MATCH_REQUEST_CANCELLATIONS));
      showToast({ message: "Join request cancelled", type: "info" });
      load();
    } catch (err: any) {
      setMyRequestStatus(prevStatus);
      showErrorToast(err, "Failed to withdraw request.");
    } finally {
      setActionLoading(false);
    }
  };

  const onLeave = async () => {
    if (!id || !match) return;

    if (isHost) {
      showToast({ message: "Hosts should cancel the match instead of leaving.", type: "warning" });
      return;
    }

    const isExpired = new Date(match.scheduled_at).getTime() < Date.now() && match.status !== "live" && match.status !== "completed" && match.status !== "cancelled";

    if (
      match.status === "live" ||
      match.status === "completed" ||
      match.status === "cancelled" ||
      isExpired
    ) {
      showToast({ message: "You can only leave a match before it has started.", type: "warning" });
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
              showToast({ message: "You have left the match.", type: "info" });
              await load();
            } catch (err: any) {
              showErrorToast(err, "Failed to leave match. Please try again.");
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
      showErrorToast(error, "Review failed.");
      return;
    }
    setFeedback("");
    showToast({ message: "Review saved! Player feedback has been recorded.", type: "success" });
  };

  if (!match || pageLoading) {
    return <MatchDetailsSkeleton />;
  }

  const hostParticipant = participants.find(p => p.role === "host");
  const hostProfile = hostParticipant 
    ? (Array.isArray(hostParticipant.profiles) ? hostParticipant.profiles[0] : hostParticipant.profiles)
    : null;

  const renderStickyActions = () => {
    if (match.status === "cancelled") return null;

    // Completed Match View Summary for Host & Accepted Participants
    if (match.status === "completed") {
      if (isHost || amAcceptedParticipant) {
        return (
          <View style={styles.actionRow}>
            <TouchableOpacity 
              style={[styles.primaryBtn, { backgroundColor: theme.primary }]} 
              onPress={() => router.push(`/live-match/${id}` as any)}
            >
              <Ionicons name="trophy-outline" size={18} color="#FFFFFF" style={{ marginRight: 6 }} />
              <Text style={styles.primaryText}>View Summary</Text>
            </TouchableOpacity>
          </View>
        );
      }
      return null;
    }

    if (actionLoading) {
      return (
        <View style={styles.actionRow}>
          <View style={[styles.primaryBtn, { backgroundColor: theme.chip }]}>
            <ActivityIndicator size="small" color={theme.mutedText} style={{ marginRight: 6 }} />
            <Text style={[styles.primaryText, { color: theme.mutedText }]}>{actionLoadingText}</Text>
          </View>
        </View>
      );
    }

    if (isPastMatch) {
      return (
        <View style={styles.actionRow}>
          <View style={[styles.primaryBtn, { backgroundColor: theme.chip }]}>
            <Text style={[styles.primaryText, { color: theme.mutedText }]}>Match has expired</Text>
          </View>
        </View>
      );
    }

    if (isHost) {
      return (
        <View style={{ gap: 8 }}>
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
                <Ionicons name="person-add-outline" size={18} color="#FFFFFF" style={{ marginRight: 6 }} />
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
                <Ionicons name="play" size={18} color="#FFFFFF" style={{ marginRight: 6 }} />
                <Text style={styles.primaryText}>Start Match</Text>
              </TouchableOpacity>
            ) : match.status === "live" ? (
              <TouchableOpacity 
                style={[styles.primaryBtn, { backgroundColor: theme.danger }]} 
                onPress={() => router.push(`/live-match/${id}` as any)}
              >
                <Ionicons name="logo-youtube" size={18} color="#FFFFFF" style={{ marginRight: 6 }} />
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
        </View>
      );
    }

    // Normal Participant Actions
    return (
      <View style={{ gap: 8 }}>
        {!amAcceptedParticipant ? (
          <>
            {myRequestStatus === null && match.status === "open" && !(hasReachedCancelLimit || myRequestAttemptCount >= 2) && (
              <TouchableOpacity style={styles.primaryBtn} onPress={onRequestJoin} disabled={actionLoading}>
                <Text style={styles.primaryText}>Request to Join</Text>
              </TouchableOpacity>
            )}
            {myRequestStatus === null && match.status === "open" && (hasReachedCancelLimit || myRequestAttemptCount >= 2) && (
              <View style={[styles.primaryBtn, { backgroundColor: theme.chip }]}>
                <Text style={[styles.primaryText, { color: theme.mutedText }]}>Request limit reached</Text>
              </View>
            )}
            {myRequestStatus === null && match.status === "full" && (
              <View style={[styles.primaryBtn, { backgroundColor: theme.chip }]}>
                <Text style={[styles.primaryText, { color: theme.mutedText }]}>Match is full</Text>
              </View>
            )}
            {myRequestStatus === "pending" && myRequestType === "request" && (
              <TouchableOpacity style={[styles.primaryBtn, { backgroundColor: theme.danger }]} onPress={onCancelRequest} disabled={actionLoading}>
                <Text style={styles.primaryText}>Cancel Request</Text>
              </TouchableOpacity>
            )}
            {myRequestStatus === "pending" && myRequestType === "invite" && (
              <TouchableOpacity style={styles.primaryBtn} onPress={() => router.push("/notifications" as any)}>
                <Ionicons name="notifications-outline" size={18} color="#FFFFFF" style={{ marginRight: 6 }} />
                <Text style={styles.primaryText}>Go to Requests</Text>
              </TouchableOpacity>
            )}
            {(myRequestStatus === "rejected" || myRequestStatus === "declined" || myRequestStatus === "cancelled") && match.status === "open" && !(hasReachedCancelLimit || myRequestAttemptCount >= 2) && (
              <TouchableOpacity style={styles.primaryBtn} onPress={onRequestJoin} disabled={actionLoading}>
                <Text style={styles.primaryText}>Request Again</Text>
              </TouchableOpacity>
            )}
            {(myRequestStatus === "rejected" || myRequestStatus === "declined" || myRequestStatus === "cancelled") && match.status === "open" && (hasReachedCancelLimit || myRequestAttemptCount >= 2) && (
              <View style={[styles.primaryBtn, { backgroundColor: theme.chip }]}>
                <Text style={[styles.primaryText, { color: theme.mutedText }]}>Request limit reached</Text>
              </View>
            )}
            {(myRequestStatus === "rejected" || myRequestStatus === "declined" || myRequestStatus === "cancelled") && match.status === "full" && (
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
        ) : (
          <View style={{ gap: 8 }}>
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
                <Text style={styles.secondaryText}>Leave Match</Text>
              </TouchableOpacity>
            )}
          </View>
        )}
      </View>
    );
  };

  const hasCtaActions = match.status !== "cancelled" && (isHost || match.status !== "completed");

  return (
    <View style={styles.container}>
      <FlatList
        data={participants}
        keyExtractor={(item) => item.user_id}
        contentContainerStyle={{ paddingBottom: hasCtaActions ? insets.bottom + 180 : insets.bottom + 60 }}
        ListHeaderComponent={
          <View>
            {/* Cinematic Full-Bleed Hero Header */}
            <View style={styles.heroContainer}>
              {!getSportHeroImage(match.sport) || imageError ? (
                <LinearGradient
                  colors={gradients.primary as any}
                  style={styles.heroBackground}
                />
              ) : (
                <Image
                  source={{ uri: getSportHeroImage(match.sport) }}
                  style={styles.heroImage}
                  onError={() => setImageError(true)}
                />
              )}
              {/* Bottom Gradient overlay */}
              <LinearGradient
                colors={["transparent", "rgba(0,0,0,0.3)", theme.background]}
                style={styles.heroScrim}
              />
              
              {/* Floating rounded back button */}
              <TouchableOpacity onPress={() => router.back()} style={[styles.floatingBackBtn, { top: Math.max(16, insets.top) }]}>
                <Ionicons name="arrow-back" size={20} color="#FFFFFF" />
              </TouchableOpacity>

              <View style={styles.heroOverlayContent}>
                <View style={styles.sportBadgeHeader}>
                  <Ionicons name="football-outline" size={12} color="#FFFFFF" style={{ marginRight: 4 }} />
                  <Text style={styles.sportBadgeHeaderText}>{match.sport}</Text>
                </View>
                <Text style={styles.heroOverlayTitle}>{match.title || `${match.sport} Match`}</Text>
              </View>
            </View>

            {/* Stadium Scoreboard */}
            {(match.status === "live" || match.status === "completed") && (
              <LinearGradient
                colors={isDark ? ['#1E293B', '#0F172A'] : ['#FFFFFF', '#F8FAFC']}
                style={styles.scoreboardCard}
              >
                <View style={styles.scoreboardHeader}>
                  <View style={[styles.scoreboardBadge, match.status === "completed" && { backgroundColor: "rgba(234, 179, 8, 0.15)", borderColor: "rgba(234, 179, 8, 0.3)" }]}>
                    <View style={[styles.liveDot, match.status === "completed" && { backgroundColor: theme.warning }]} />
                    <Text style={[styles.scoreboardBadgeText, { color: match.status === "live" ? theme.danger : theme.warning }]}>
                      {match.status === "live" ? "LIVE GAME" : "COMPLETED"}
                    </Text>
                  </View>
                  <Text style={styles.scoreboardTime}>
                    {new Date(match.scheduled_at).toLocaleDateString([], { month: "short", day: "numeric" })} · {new Date(match.scheduled_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </Text>
                </View>
                
                <View style={styles.scoreboardTeamsRow}>
                  <View style={styles.scoreboardTeam}>
                    <View style={styles.jerseyIconContainer}>
                      <Ionicons name="shirt" size={24} color={theme.primary} />
                    </View>
                    <Text style={styles.teamText} numberOfLines={1}>Team A</Text>
                  </View>
                  
                  <View style={styles.scoreboardDivider}>
                    <Text style={styles.vsText}>VS</Text>
                  </View>
                  
                  <View style={styles.scoreboardTeam}>
                    <View style={[styles.jerseyIconContainer, { backgroundColor: `${theme.secondary}15`, borderColor: `${theme.secondary}30` }]}>
                      <Ionicons name="shirt" size={24} color={theme.secondary} />
                    </View>
                    <Text style={styles.teamText} numberOfLines={1}>Team B</Text>
                  </View>
                </View>
                
                <TouchableOpacity 
                  style={styles.scoreboardCta}
                  onPress={() => router.push(`/live-match/${id}` as any)}
                >
                  <Text style={styles.scoreboardCtaText}>
                    {match.status === "live" ? "Watch Live Scoreboard" : "View Match Summary"}
                  </Text>
                  <Ionicons name="chevron-forward" size={16} color={theme.primary} />
                </TouchableOpacity>
              </LinearGradient>
            )}

            {/* Match info card */}
            <View style={[styles.card, (match.status === "live" || match.status === "completed") ? { marginTop: 12 } : { marginTop: -36 }]}>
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
                  <View style={{ position: 'relative' }}>
                    <Image 
                      source={{ uri: hostProfile.avatar_url || "https://i.pravatar.cc/150?img=12" }} 
                      style={styles.hostAvatar} 
                    />
                    <View style={styles.crownBadge}>
                      <Ionicons name="ribbon" size={10} color="#FFFFFF" />
                    </View>
                  </View>
                  <View style={{ flex: 1, marginLeft: 12 }}>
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
                      <Text style={styles.rejectedBannerText}>Request was declined.</Text>
                    </View>
                  )}
                  {myRequestStatus === "declined" && !amAcceptedParticipant && !isPastMatch && (
                    <View style={styles.rejectedBanner}>
                      <Ionicons name="close-circle-outline" size={16} color={theme.danger} />
                      <Text style={styles.rejectedBannerText}>Invite was rejected.</Text>
                    </View>
                  )}
                  {myRequestStatus === "cancelled" && !amAcceptedParticipant && !isPastMatch && (
                    <View style={[styles.rejectedBanner, { backgroundColor: theme.chip, borderColor: theme.border }]}>
                      <Ionicons name="close-circle-outline" size={16} color={theme.mutedText} />
                      <Text style={[styles.rejectedBannerText, { color: theme.mutedText }]}>Your join request was withdrawn</Text>
                    </View>
                  )}
                  {(hasReachedCancelLimit || myRequestAttemptCount >= 2) && !amAcceptedParticipant && !isPastMatch && (
                    <View style={[styles.rejectedBanner, { backgroundColor: theme.chip, borderColor: theme.border }]}>
                      <Ionicons name="ban-outline" size={16} color={theme.mutedText} />
                      <Text style={[styles.rejectedBannerText, { color: theme.mutedText }]}>
                        You have reached the maximum request limit.
                      </Text>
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

      {/* Floating Sticky Bottom CTA */}
      {hasCtaActions && (
        <View style={[styles.stickyBottomBar, { paddingBottom: Math.max(20, insets.bottom) }]}>
          {renderStickyActions()}
        </View>
      )}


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
const getStyles = (theme: any, isDark: boolean, gradients: any) => StyleSheet.create({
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
  actionRow: { flexDirection: "row", gap: 10, marginTop: 4 },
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

  // Cinematic Header
  heroContainer: {
    height: 240,
    position: 'relative',
    backgroundColor: theme.softGreen,
  },
  heroBackground: {
    width: '100%',
    height: '100%',
  },
  heroImage: {
    width: '100%',
    height: '100%',
  },
  heroScrim: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: 120,
  },
  floatingBackBtn: {
    position: 'absolute',
    left: 16,
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(0, 0, 0, 0.45)',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 10,
  },
  heroOverlayContent: {
    position: 'absolute',
    left: 16,
    right: 16,
    bottom: 44,
  },
  sportBadgeHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.primary,
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 3,
    alignSelf: 'flex-start',
    marginBottom: 6,
  },
  sportBadgeHeaderText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '800',
    textTransform: 'uppercase',
  },
  heroOverlayTitle: {
    color: '#FFFFFF',
    fontSize: 22,
    fontWeight: '800',
    textShadowColor: 'rgba(0,0,0,0.5)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 4,
  },

  // Stadium Scoreboard
  scoreboardCard: {
    marginHorizontal: 16,
    marginTop: -30,
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: theme.border,
    shadowColor: isDark ? "#000000" : "#1F2937",
    shadowOpacity: isDark ? 0.2 : 0.05,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 4,
  },
  scoreboardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  scoreboardBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(239, 68, 68, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.25)',
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  scoreboardBadgeText: {
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  liveDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: theme.danger,
    marginRight: 5,
  },
  scoreboardTime: {
    fontSize: 11,
    color: theme.mutedText,
    fontWeight: '600',
  },
  scoreboardTeamsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: theme.border,
    marginBottom: 12,
  },
  scoreboardTeam: {
    alignItems: 'center',
    flex: 1,
  },
  jerseyIconContainer: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: `${theme.primary}12`,
    borderWidth: 1,
    borderColor: `${theme.primary}25`,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 6,
  },
  teamText: {
    fontSize: 13,
    fontWeight: '700',
    color: theme.text,
  },
  scoreboardDivider: {
    paddingHorizontal: 12,
  },
  vsText: {
    fontSize: 14,
    fontWeight: '900',
    color: theme.mutedText,
  },
  scoreboardCta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingTop: 4,
  },
  scoreboardCtaText: {
    fontSize: 12,
    fontWeight: '700',
    color: theme.primary,
  },

  // Crown Badge
  crownBadge: {
    position: 'absolute',
    bottom: -2,
    right: -2,
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: '#F59E0B',
    alignItems: 'center',
    justifyContent: 'center',
  },

  // Sticky bottom action bar
  stickyBottomBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: theme.card,
    borderTopWidth: 1,
    borderTopColor: theme.border,
    paddingHorizontal: 16,
    paddingTop: 12,
    shadowColor: "#000",
    shadowOpacity: 0.08,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: -4 },
    elevation: 8,
  },
});
