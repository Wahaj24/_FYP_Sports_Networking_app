import { supabase } from "@/utils/supabase";
import type { MatchmakingUserSettings, UserProfile } from "@/types/matchmaking";
import MatchReasonChips from "@/components/MatchReasonChips";
import CompatibilityBadge from "@/components/CompatibilityBadge";
import { Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import {
  ActivityIndicator, StyleSheet, Text,
  TouchableOpacity, View, Alert
} from "react-native";
import { Image } from "expo-image";
import { blockUser, getBlockRelation, reportUser, unblockUser, type BlockRelation } from "@/services/safety";
import ReportModal from "@/components/ReportModal";
import { useTheme } from "@/constants/theme";
import AppContainer from "@/components/ui/AppContainer";
import SectionHeader from "@/components/ui/SectionHeader";

type HostedMatchSummary = {
  id: string;
  sport: string;
  location: string;
  scheduled_at: string;
  status: string;
  current_players: number;
  max_players: number;
  cancel_reason?: string | null;
};

const DEFAULT_PROFILE_SETTINGS: MatchmakingUserSettings = {
  show_location: true,
  show_ratings: true,
  profile_visibility: true,
  allow_invites: true,
  allow_messages: true,
};

const EMPTY_BLOCK_RELATION: BlockRelation = {
  isBlocked: false,
  blockedByMe: false,
  blockedMe: false,
};

function ProfileStatBox({ label, value, iconName, accentColor, isDark, theme, styles, subLabel }: any) {
  return (
    <View style={styles.statBox}>
      <View style={styles.statIconWrapper}>
        <Ionicons name={iconName} size={18} color={accentColor} />
      </View>
      <Text style={styles.statLabel}>{label}</Text>
      <Text style={styles.statValue}>{value}</Text>
      {subLabel && <Text style={styles.statSubLabel}>{subLabel}</Text>}
    </View>
  );
}

export default function PlayerProfile() {
  const router = useRouter();
  const { theme, isDark } = useTheme();
  const s = getStyles(theme, isDark);
  const { id, compatibilityScore, reasons } = useLocalSearchParams<{
    id: string;
    compatibilityScore?: string;
    reasons?: string;
  }>();

  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [blockRelation, setBlockRelation] = useState<BlockRelation>(EMPTY_BLOCK_RELATION);
  const [showReportModal, setShowReportModal] = useState(false);
  const [settings, setSettings] = useState<MatchmakingUserSettings | null>(null);
  const [hostedMatches, setHostedMatches] = useState<HostedMatchSummary[]>([]);
  const [myUserId, setMyUserId] = useState("");

  const parsedScore = compatibilityScore ? parseInt(compatibilityScore, 10) : null;
  const parsedReasons = reasons ? reasons.split(",").filter(Boolean) : [];

  useEffect(() => {
    const load = async () => {
      if (!id) return;
      const [profileResult, hostedMatchesResult, authResult, blockRelationResult] = await Promise.all([
        supabase
          .from("profiles")
          .select(
            "id, full_name, username, city, favorite_sport, skill_level, bio, avatar_url, cover_image_url, rating, total_matches, wins, latitude, longitude, gender, user_settings(show_location, show_ratings, profile_visibility, allow_invites, allow_messages)"
          )
          .eq("id", id)
          .single(),
        supabase
          .from("matches")
          .select("id, sport, location, scheduled_at, status, current_players, max_players, cancel_reason")
          .eq("host_user_id", id)
          .order("scheduled_at", { ascending: false })
          .limit(8),
        supabase.auth.getUser(),
        getBlockRelation(id),
      ]);

      const { data, error } = profileResult;

      if (!error && data) {
        setProfile(data as UserProfile);
        const sData = Array.isArray(data.user_settings) ? data.user_settings[0] : data.user_settings;
        setSettings(sData || DEFAULT_PROFILE_SETTINGS);
      }

      setHostedMatches((hostedMatchesResult.data as HostedMatchSummary[] | null) ?? []);
      setBlockRelation(blockRelationResult.data ?? EMPTY_BLOCK_RELATION);

      if (authResult.data?.user) {
        setMyUserId(authResult.data.user.id);
      }

      setLoading(false);
    };
    load();
  }, [id]);

  const handleBlockUser = () => {
    Alert.alert(
      "Block this user?",
      "You will no longer see each other in matchmaking, chats, or invites.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Block",
          style: "destructive",
          onPress: async () => {
            const { error } = await blockUser(id as string);
            if (error) {
              Alert.alert("Error", error.message);
            } else {
              setBlockRelation({
                isBlocked: true,
                blockedByMe: true,
                blockedMe: false,
              });
              Alert.alert("Blocked", "User has been blocked.");
            }
          }
        }
      ]
    );
  };

  const handleUnblockUser = () => {
    Alert.alert(
      "Unblock this user?",
      "They will be able to message you and see you in matchmaking again.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Unblock",
          onPress: async () => {
            const { error } = await unblockUser(id as string);
            if (error) {
              Alert.alert("Error", error.message);
            } else {
              setBlockRelation((current) => ({
                ...current,
                isBlocked: current.blockedMe,
                blockedByMe: false,
              }));
              Alert.alert("Unblocked", "User has been unblocked.");
            }
          }
        }
      ]
    );
  };

  const handleMenuPress = () => {
    Alert.alert("Options", "", [
      { text: "Report User", onPress: () => setShowReportModal(true) },
      {
        text: blockRelation.blockedByMe ? "Unblock User" : "Block User",
        style: blockRelation.blockedByMe ? "default" : "destructive",
        onPress: blockRelation.blockedByMe ? handleUnblockUser : handleBlockUser
      },
      { text: "Cancel", style: "cancel" }
    ]);
  };

  const blockedByOtherUser = blockRelation.blockedMe;
  const blockedByMe = blockRelation.blockedByMe;
  const resolvedSettings = settings ?? DEFAULT_PROFILE_SETTINGS;

  const winRateAvailable = profile?.total_matches && profile.total_matches > 0 && profile.wins !== null;
  const winRate = winRateAvailable ? Math.round(((profile.wins || 0) / profile.total_matches!) * 100) : null;

  if (loading) {
    return (
      <View style={s.center}>
        <ActivityIndicator size="large" color={theme.primary} />
      </View>
    );
  }

  if (!profile) {
    return (
      <View style={s.center}>
        <Ionicons
          name={blockedByOtherUser ? "ban-outline" : "person-outline"}
          size={48}
          color={theme.border}
        />
        <Text style={s.emptyText}>{blockedByOtherUser ? "User blocked" : "Player not found"}</Text>
        <Text style={s.emptySubtext}>
          {blockedByOtherUser
            ? "This profile is unavailable because this user has blocked you."
            : "This profile is no longer available."}
        </Text>
        <TouchableOpacity style={s.backButton} onPress={() => router.back()}>
          <Text style={s.backButtonText}>Go Back</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <AppContainer edges={['bottom']} scrollable={true} contentContainerStyle={{ paddingBottom: 90 }}>
      <View style={s.header}>
        {profile?.cover_image_url && !blockedByOtherUser ? (
          <Image source={{ uri: profile.cover_image_url }} style={s.headerCoverImage} contentFit="cover" />
        ) : (
          <View style={s.headerCoverFallback}>
            <Ionicons name={blockedByOtherUser ? "lock-closed-outline" : "football-outline"} size={46} color="rgba(255,255,255,0.18)" />
          </View>
        )}
        
        <View style={s.topRow}>
          <TouchableOpacity onPress={() => router.back()}>
            <Ionicons name="arrow-back" size={24} color="#FFFFFF" />
          </TouchableOpacity>
          <TouchableOpacity onPress={handleMenuPress}>
            <Ionicons name="ellipsis-horizontal" size={24} color="#FFFFFF" />
          </TouchableOpacity>
        </View>

        <View style={s.avatar}>
          {profile?.avatar_url && !blockedByOtherUser ? (
            <Image source={{ uri: profile.avatar_url }} style={s.avatarImage} contentFit="cover" />
          ) : (
            <Text style={s.avatarText}>
               {blockedByOtherUser ? "—" : (profile?.full_name || "Unknown").split(" ").map(p => p[0]?.toUpperCase()).slice(0, 2).join("")}
            </Text>
          )}
        </View>

        <Text style={s.name}>{blockedByOtherUser ? "User blocked" : profile?.full_name || "Unknown Player"}</Text>

        {!blockedByOtherUser && profile?.username ? (
          <Text style={s.profileHandle}>@{profile.username}</Text>
        ) : null}

        {!blockedByOtherUser && resolvedSettings.show_location !== false && profile?.city ? (
          <View style={s.locationRow}>
            <Ionicons name="location-outline" size={14} color={theme.primary} />
            <Text style={s.location}>{profile.city}</Text>
          </View>
        ) : null}

        {!blockedByOtherUser && resolvedSettings.show_ratings !== false ? (
          <View style={s.ratingBadge}>
            <Ionicons name="star" size={14} color="#FACC15" />
            <Text style={s.ratingText}>
              {(profile?.rating ?? 0).toFixed(1)} / 5.0
            </Text>
          </View>
        ) : null}
      </View>

      {blockedByMe && !blockedByOtherUser ? (
        <View style={s.blockedBanner}>
          <Ionicons name="ban-outline" size={14} color={theme.warning} />
          <Text style={s.blockedBannerText}>You blocked this user. Messaging and invites remain limited.</Text>
        </View>
      ) : null}

      {!blockedByOtherUser && parsedScore != null && (
        <View style={{ alignItems: "center", marginTop: 16 }}>
          <CompatibilityBadge score={parsedScore} size="large" />
        </View>
      )}

      {blockedByOtherUser ? (
        <View style={s.privateBox}>
          <Ionicons name="ban-outline" size={32} color={theme.mutedText} />
          <Text style={s.privateTitle}>User blocked</Text>
          <Text style={s.privateDesc}>This user has blocked you, so their private details are unavailable.</Text>
        </View>
      ) : resolvedSettings.profile_visibility === false ? (
        <View style={s.privateBox}>
          <Ionicons name="lock-closed-outline" size={32} color={theme.mutedText} />
          <Text style={s.privateTitle}>Private Profile</Text>
          <Text style={s.privateDesc}>This user has chosen to keep their profile details private.</Text>
        </View>
      ) : (
        <>
          <Text style={s.bioText}>
            {profile.bio || "Sports enthusiast, always up for a great match!"}
          </Text>

          {parsedReasons.length > 0 && (
            <>
              <SectionHeader title="Why You Match" style={{ marginHorizontal: 20, marginTop: 24, marginBottom: 12 }} />
              <View style={{ marginHorizontal: 20 }}>
                <MatchReasonChips reasons={parsedReasons} />
              </View>
            </>
          )}

          <SectionHeader title="Sports Profile" style={{ marginHorizontal: 20, marginTop: 24, marginBottom: 12 }} />
          <View style={s.chipRow}>
            <View style={[s.chipContainer, { backgroundColor: theme.primary, borderColor: theme.primary }]}>
              <Text style={[s.chipText, { color: "#FFFFFF" }]}>{profile?.favorite_sport || "General"}</Text>
            </View>
            <View style={s.chipContainer}>
              <Text style={s.chipText}>{profile?.skill_level || "Intermediate"}</Text>
            </View>
            {profile?.gender && profile.gender !== "Prefer not to say" && (
              <View style={s.chipContainer}>
                <Text style={s.chipText}>🧑‍🤝‍🧑 {profile.gender}</Text>
              </View>
            )}
          </View>

          <SectionHeader title="Statistics" style={{ marginHorizontal: 20, marginTop: 24, marginBottom: 8 }} />
          <View style={s.statsRow}>
            <ProfileStatBox label="Played" value={profile.total_matches ?? 0} iconName="trophy-outline" accentColor="#3B82F6" isDark={isDark} theme={theme} styles={s} subLabel="Matches" />
            <ProfileStatBox label="Wins" value={profile.wins ?? 0} iconName="ribbon-outline" accentColor="#F59E0B" isDark={isDark} theme={theme} styles={s} subLabel="Total" />
          </View>
          
          <View style={s.cardBase}>
            <Text style={s.progressLabel}>Win Rate</Text>
            {winRateAvailable ? (
              <>
                <View style={s.progressBar}>
                  <View
                    style={[
                      s.progressFill,
                      { width: `${Math.min(100, Math.max(5, winRate!))}%`, backgroundColor: "#22C55E" },
                    ]}
                  />
                </View>
                <Text style={s.progressValue}>{winRate}%</Text>
              </>
            ) : (
              <Text style={{ fontSize: 13, color: theme.mutedText, marginTop: 4, fontStyle: "italic" }}>
                Not enough matches for win rate
              </Text>
            )}
          </View>
          
          <View style={s.cardBase}>
            <Text style={s.progressLabel}>Sportsmanship</Text>
            {profile.rating !== null && profile.rating > 0 ? (
              <>
                <View style={s.progressBar}>
                  <View
                    style={[
                      s.progressFill,
                      { width: `${Math.min(100, profile.rating * 20)}%`, backgroundColor: "#9333EA" },
                    ]}
                  />
                </View>
                <Text style={s.progressValue}>{profile.rating.toFixed(1)} / 5</Text>
              </>
            ) : (
              <Text style={{ fontSize: 13, color: theme.mutedText, marginTop: 4, fontStyle: "italic" }}>
                No ratings yet
              </Text>
            )}
          </View>

          {hostedMatches.length > 0 && (
            <>
              <SectionHeader title="Hosted Matches" style={{ marginHorizontal: 20, marginTop: 24, marginBottom: 8 }} />
              {hostedMatches.map((item) => (
                <TouchableOpacity
                  key={item.id}
                  style={s.matchCard}
                  onPress={() => router.push(`/match/${item.id}` as any)}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={s.matchSport}>{item.sport}</Text>
                    <Text style={s.matchMeta}>{item.location}</Text>
                    <Text style={s.matchMeta}>
                      {new Date(item.scheduled_at).toLocaleDateString()} · {item.current_players}/{item.max_players} players
                    </Text>
                    {item.status === "cancelled" && (
                      <View style={s.cancelReasonBox}>
                        <Ionicons name="information-circle-outline" size={13} color={theme.danger} />
                        <Text style={s.cancelReasonText}>
                          {item.cancel_reason?.trim()
                            ? `Cancelled: ${item.cancel_reason.trim()}`
                            : "Cancelled: No reason was provided."}
                        </Text>
                      </View>
                    )}
                  </View>
                  <View style={[s.statusPill, statusPillStyle(item.status, theme, isDark)]}>
                    <Text style={[s.statusPillText, statusTextStyle(item.status, theme, isDark)]}>
                      {statusLabel(item.status)}
                    </Text>
                  </View>
                </TouchableOpacity>
              ))}
            </>
          )}

          <View style={s.actionRow}>
            {myUserId === profile.id ? (
              <TouchableOpacity
                style={[s.messageBtn, { backgroundColor: theme.chip }]}
                onPress={() => router.push("/(tabs)/profile")}
              >
                <Ionicons name="person-outline" size={18} color={theme.text} />
                <Text style={[s.messageBtnText, { color: theme.text }]}>View My Profile</Text>
              </TouchableOpacity>
            ) : (
              <TouchableOpacity
                style={s.messageBtn}
                onPress={() => router.push(`/chat/${profile.id}` as any)}
              >
                <Ionicons name="chatbubble-outline" size={18} color={isDark ? theme.background : "#FFFFFF"} />
                <Text style={s.messageBtnText}>Message</Text>
              </TouchableOpacity>
            )}
          </View>
        </>
      )}

      <ReportModal
        visible={showReportModal}
        onClose={() => setShowReportModal(false)}
        onSubmit={async (reason, description) => {
          const { error } = await reportUser(id as string, reason, description);
          if (error) {
            Alert.alert("Error", error.message);
            throw new Error(error.message);
          } else {
            Alert.alert("Report Submitted", "Thank you for helping keep the platform safe.");
            setShowReportModal(false);
          }
        }}
      />
    </AppContainer>
  );
}

function statusLabel(status: string) {
  if (status === "live") return "Live";
  if (status === "completed") return "Completed";
  if (status === "cancelled") return "Cancelled";
  if (status === "full") return "Full";
  return "Open";
}

function statusPillStyle(status: string, theme: any, isDark: boolean) {
  if (status === "live") return { backgroundColor: theme.danger + "22" };
  if (status === "completed") return { backgroundColor: theme.softGreen };
  if (status === "cancelled") return { backgroundColor: theme.chip };
  if (status === "full") return { backgroundColor: theme.warning + "22" };
  return { backgroundColor: theme.softGreen };
}

function statusTextStyle(status: string, theme: any, isDark: boolean) {
  if (status === "live") return { color: theme.danger };
  if (status === "completed") return { color: theme.primary };
  if (status === "cancelled") return { color: theme.mutedText };
  if (status === "full") return { color: theme.warning };
  return { color: theme.success };
}

const getStyles = (theme: any, isDark: boolean) => StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.background },
  center: { flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: theme.background },
  emptyText: { fontSize: 16, color: theme.mutedText, marginTop: 12 },
  emptySubtext: { marginTop: 8, fontSize: 14, color: theme.mutedText, textAlign: "center", paddingHorizontal: 28 },
  backButton: { marginTop: 16, backgroundColor: theme.primary, paddingHorizontal: 20, paddingVertical: 10, borderRadius: 10 },
  backButtonText: { color: isDark ? theme.background : "#FFFFFF", fontWeight: "700" },
  
  header: {
    paddingTop: 50,
    alignItems: "center",
    position: "relative",
  },
  headerCoverImage: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    width: "100%",
    height: 200,
  },
  headerCoverFallback: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    height: 200,
    backgroundColor: isDark ? "#12402A" : theme.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  topRow: {
    width: "100%",
    flexDirection: "row",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    zIndex: 1
  },
  avatar: {
    width: 96,
    height: 96,
    borderRadius: 48,
    backgroundColor: isDark ? "#10281F" : theme.card,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 64,
    overflow: "hidden",
    borderWidth: 4,
    borderColor: theme.background,
    zIndex: 2,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: isDark ? 0.3 : 0.1,
    shadowRadius: 12,
    elevation: 4,
  },
  avatarImage: { width: "100%", height: "100%" },
  avatarText: { fontSize: 28, fontWeight: "900", color: theme.primary },
  name: {
    color: theme.text,
    fontSize: 24,
    fontWeight: "800",
    marginTop: 12,
    zIndex: 1
  },
  profileHandle: {
    color: theme.mutedText,
    fontSize: 14,
    marginTop: 2,
    zIndex: 1,
    fontWeight: "500"
  },
  locationRow: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 8,
    zIndex: 1,
    gap: 4
  },
  location: {
    color: theme.mutedText,
    fontSize: 13,
    fontWeight: "500"
  },
  ratingBadge: {
    flexDirection: "row",
    marginTop: 10,
    alignItems: "center",
    zIndex: 1,
  },
  ratingText: {
    color: theme.text,
    fontSize: 13,
    marginLeft: 4,
    fontWeight: "600"
  },
  bioText: {
    fontSize: 15,
    color: theme.text,
    textAlign: "center",
    marginHorizontal: 32,
    marginTop: 16,
    lineHeight: 22,
  },
  chipRow: {
    flexDirection: "row",
    marginHorizontal: 20,
    gap: 10,
  },
  chipContainer: {
    paddingHorizontal: 16,
    height: 36,
    justifyContent: "center",
    borderRadius: 18,
    borderWidth: 1,
    borderColor: isDark ? "#1F2937" : theme.border,
    backgroundColor: isDark ? "#10281F" : theme.card,
  },
  chipText: {
    fontSize: 13,
    fontWeight: "600",
    color: isDark ? "#E5E7EB" : theme.text,
  },
  statsRow: {
    flexDirection: "row",
    marginHorizontal: 20,
    justifyContent: "space-between",
    gap: 10,
  },
  statBox: {
    flex: 1,
    backgroundColor: isDark ? "#10281F" : theme.card,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: isDark ? "#1F2937" : theme.border,
    paddingVertical: 16,
    alignItems: "center",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: isDark ? 0.2 : 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  statIconWrapper: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 10,
    backgroundColor: isDark ? "rgba(255,255,255,0.03)" : "#F8FAFC",
    borderWidth: 1,
    borderColor: isDark ? "#1F2937" : theme.border,
  },
  statLabel: {
    fontSize: 12,
    color: theme.mutedText,
    fontWeight: "600",
    marginBottom: 4,
  },
  statValue: {
    fontSize: 20,
    fontWeight: "800",
    color: theme.text,
  },
  statSubLabel: {
    fontSize: 11,
    color: theme.mutedText,
    marginTop: 2,
    fontWeight: "500",
  },
  cardBase: {
    backgroundColor: isDark ? "#10281F" : theme.card,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: isDark ? "#1F2937" : theme.border,
    padding: 16,
    marginHorizontal: 20,
    marginTop: 12,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: isDark ? 0.2 : 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  progressLabel: { fontSize: 13, color: theme.text, marginBottom: 8, fontWeight: "600" },
  progressBar: {
    height: 8,
    backgroundColor: isDark ? "rgba(255,255,255,0.1)" : theme.border,
    borderRadius: 6,
    overflow: "hidden",
  },
  progressFill: { height: "100%", borderRadius: 6 },
  progressValue: { fontSize: 16, fontWeight: "800", color: theme.text, marginTop: 12 },
  
  blockedBanner: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    marginTop: 16,
    marginHorizontal: 20,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: theme.warning + "18",
  },
  blockedBannerText: {
    color: theme.text,
    fontSize: 12,
    fontWeight: "700",
  },
  matchCard: {
    backgroundColor: theme.card,
    borderRadius: 12,
    padding: 14,
    marginBottom: 10,
    marginHorizontal: 20,
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderColor: theme.border,
  },
  matchSport: { fontSize: 15, fontWeight: "800", color: theme.text, marginBottom: 4 },
  matchMeta: { fontSize: 12, color: theme.mutedText, marginTop: 2 },
  cancelReasonBox: {
    flexDirection: "row",
    alignItems: "flex-start",
    backgroundColor: theme.danger + "22",
    borderRadius: 10,
    paddingHorizontal: 9,
    paddingVertical: 7,
    marginTop: 8,
    gap: 5,
  },
  cancelReasonText: { flex: 1, color: theme.danger, fontSize: 11, lineHeight: 16, fontWeight: "600" },
  statusPill: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999, marginLeft: 10 },
  statusPillText: { fontSize: 11, fontWeight: "800" },
  actionRow: { flexDirection: "row", gap: 10, marginTop: 24, marginHorizontal: 20 },
  messageBtn: {
    flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center",
    backgroundColor: theme.primary, borderRadius: 12, paddingVertical: 14, gap: 8,
  },
  messageBtnText: { color: isDark ? theme.background : "#FFFFFF", fontSize: 15, fontWeight: "700" },
  privateBox: {
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: theme.chip,
    padding: 32,
    marginHorizontal: 20,
    borderRadius: 16,
    marginTop: 24,
  },
  privateTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: theme.text,
    marginTop: 12,
  },
  privateDesc: {
    fontSize: 14,
    color: theme.mutedText,
    textAlign: "center",
    marginTop: 8,
  },
});
