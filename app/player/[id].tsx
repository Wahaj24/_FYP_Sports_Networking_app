/**
 * PlayerProfile — /player/[id]
 *
 * Shows a player's public profile with compatibility info if opened from Find Players.
 * Buttons: Message, Invite to Match (if match context available).
 * Does not expose sensitive information.
 */

import { supabase } from "@/utils/supabase";
import type { MatchmakingUserSettings, UserProfile } from "@/types/matchmaking";
import MatchReasonChips from "@/components/MatchReasonChips";
import CompatibilityBadge from "@/components/CompatibilityBadge";
import { Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import {
  ActivityIndicator, Image, ScrollView, StyleSheet, Text,
  TouchableOpacity, View, Alert
} from "react-native";
import { blockUser, getBlockRelation, reportUser, unblockUser, type BlockRelation } from "@/services/safety";
import ReportModal from "@/components/ReportModal";
import { useTheme } from "@/constants/theme";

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
    <View style={s.container}>
      {/* Header */}
      <View style={s.header}>
        <TouchableOpacity onPress={() => router.back()}>
          <Ionicons name="arrow-back" size={24} color="#FFFFFF" />
        </TouchableOpacity>
        <Text style={s.headerTitle}>Player Profile</Text>
        <View style={{ flex: 1 }} />
        <TouchableOpacity onPress={handleMenuPress} style={{ padding: 4 }}>
          <Ionicons name="ellipsis-horizontal" size={24} color="#FFFFFF" />
        </TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>
        <View style={s.profileTop}>
          {!blockedByOtherUser && profile.cover_image_url ? (
            <Image source={{ uri: profile.cover_image_url }} style={s.coverImage} resizeMode="cover" />
          ) : (
            <View style={s.coverFallback}>
              <Ionicons
                name={blockedByOtherUser ? "lock-closed-outline" : "football-outline"}
                size={42}
                color="rgba(255,255,255,0.34)"
              />
            </View>
          )}
          <View style={s.avatarWrap}>
            {!blockedByOtherUser && profile.avatar_url ? (
              <Image source={{ uri: profile.avatar_url }} style={s.avatar} resizeMode="cover" />
            ) : (
              <View style={[s.avatar, s.avatarFallback]}>
                <Ionicons name="person-outline" size={42} color={theme.primary} />
              </View>
            )}
          </View>
          <Text style={s.name}>{blockedByOtherUser ? "User blocked" : profile.full_name || "Unknown Player"}</Text>
          {!blockedByOtherUser && profile.username && (
            <Text style={s.username}>@{profile.username}</Text>
          )}

          {!blockedByOtherUser ? (
            <View style={s.profileMetaRow}>
              {resolvedSettings.show_location !== false && profile.city ? (
                <View style={s.profileMetaPill}>
                  <Ionicons name="location-outline" size={13} color={theme.primary} />
                  <Text style={s.profileMetaText}>{profile.city}</Text>
                </View>
              ) : null}
              {resolvedSettings.show_ratings !== false ? (
                <View style={s.profileMetaPill}>
                  <Ionicons name="star" size={13} color={theme.warning} />
                  <Text style={s.profileMetaText}>{(profile.rating ?? 0).toFixed(1)} / 5.0</Text>
                </View>
              ) : null}
            </View>
          ) : null}

          {blockedByMe && !blockedByOtherUser ? (
            <View style={s.blockedBanner}>
              <Ionicons name="ban-outline" size={14} color={theme.warning} />
              <Text style={s.blockedBannerText}>You blocked this user. Messaging and invites remain limited.</Text>
            </View>
          ) : null}

          {/* Compatibility badge */}
          {!blockedByOtherUser && parsedScore != null && (
            <View style={s.compatRow}>
              <CompatibilityBadge score={parsedScore} size="large" />
            </View>
          )}
        </View>

        {/* Private Profile State or Full Profile */}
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
            {/* Reason chips */}
            {parsedReasons.length > 0 && (
              <View style={s.section}>
                <Text style={s.sectionTitle}>Why You Match</Text>
                <MatchReasonChips reasons={parsedReasons} />
              </View>
            )}

            {/* Info card */}
            <View style={s.infoCard}>
              <InfoRow theme={theme} s={s} icon="football-outline" label="Sport" value={profile.favorite_sport || "Not set"} />
              <InfoRow theme={theme} s={s} icon="bar-chart-outline" label="Skill Level" value={profile.skill_level || "Intermediate"} />
              {profile.gender && profile.gender !== "Prefer not to say" && (
                <InfoRow theme={theme} s={s} icon="person-outline" label="Gender" value={profile.gender} />
              )}
              {resolvedSettings.show_location !== false && (
                <InfoRow theme={theme} s={s} icon="location-outline" label="City" value={profile.city || "Unknown"} />
              )}
              {resolvedSettings.show_ratings !== false && (
                <InfoRow theme={theme} s={s} icon="star-outline" label="Rating" value={`${(profile.rating ?? 0).toFixed(1)} / 5.0`} />
              )}
              <InfoRow theme={theme} s={s} icon="trophy-outline" label="Matches Played" value={String(profile.total_matches ?? 0)} />
              {profile.wins != null && (
                <InfoRow theme={theme} s={s} icon="ribbon-outline" label="Wins" value={String(profile.wins)} />
              )}
            </View>

            {/* Bio */}
            {profile.bio && (
              <View style={s.section}>
                <Text style={s.sectionTitle}>About</Text>
                <Text style={s.bioText}>{profile.bio}</Text>
              </View>
            )}

            {/* Hosted Matches */}
            {hostedMatches.length > 0 && (
              <View style={s.section}>
                <Text style={s.sectionTitle}>Hosted Matches</Text>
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
              </View>
            )}

            {/* Action buttons (e.g. Message) */}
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

        <View style={{ height: 40 }} />
      </ScrollView>

      <ReportModal
        visible={showReportModal}
        onClose={() => setShowReportModal(false)}
        onSubmit={async (reason, description) => {
          const { error } = await reportUser(id as string, reason, description);
          if (error) {
            Alert.alert("Error", error.message);
          } else {
            Alert.alert("Report Submitted", "Thank you for helping keep the platform safe.");
          }
        }}
      />
    </View>
  );
}

function InfoRow({ icon, label, value, theme, s }: { icon: string; label: string; value: string; theme: any; s: any }) {
  return (
    <View style={s.infoRow}>
      <Ionicons name={icon as any} size={18} color={theme.primary} />
      <Text style={s.infoLabel}>{label}</Text>
      <Text style={s.infoValue}>{value}</Text>
    </View>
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
  header: { backgroundColor: theme.primary, padding: 16, flexDirection: "row", alignItems: "center", paddingTop: 50 },
  headerTitle: { color: "#FFFFFF", marginLeft: 12, fontSize: 20, fontWeight: "800" },
  content: { padding: 20 },
  profileTop: {
    alignItems: "center",
    marginBottom: 20,
    backgroundColor: isDark ? "#10281F" : theme.card,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: isDark ? "#214534" : theme.border,
    overflow: "hidden",
    paddingBottom: 20,
  },
  coverImage: { width: "100%", height: 150 },
  coverFallback: {
    width: "100%",
    height: 150,
    backgroundColor: isDark ? "#12402A" : theme.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarWrap: {
    marginTop: -54,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: isDark ? 0.22 : 0.14,
    shadowRadius: 14,
    elevation: 5,
  },
  avatar: { width: 104, height: 104, borderRadius: 52, borderWidth: 4, borderColor: isDark ? "#10281F" : theme.card },
  avatarFallback: { backgroundColor: isDark ? "#183A2B" : theme.softGreen, alignItems: "center", justifyContent: "center" },
  name: { fontSize: 22, fontWeight: "800", color: theme.text, marginTop: 12 },
  username: { fontSize: 14, color: theme.mutedText, marginTop: 2 },
  profileMetaRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    gap: 8,
    marginTop: 10,
    paddingHorizontal: 16,
  },
  profileMetaPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: isDark ? "#254A38" : theme.border,
    backgroundColor: isDark ? "#183529" : theme.chip,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  profileMetaText: { color: theme.text, fontSize: 12, fontWeight: "800" },
  blockedBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginTop: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: theme.warning + "18",
  },
  blockedBannerText: {
    color: theme.text,
    fontSize: 12,
    fontWeight: "700",
  },
  compatRow: { marginTop: 12 },
  section: { marginBottom: 16 },
  sectionTitle: { fontSize: 14, fontWeight: "800", color: theme.text, marginBottom: 8 },
  infoCard: {
    backgroundColor: isDark ? "#10281F" : theme.card, borderRadius: 16, padding: 16,
    borderWidth: 1, borderColor: isDark ? "#214534" : theme.border, marginBottom: 16,
  },
  infoRow: { flexDirection: "row", alignItems: "center", paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: theme.border, gap: 10 },
  infoLabel: { fontSize: 13, color: theme.mutedText, flex: 1 },
  infoValue: { fontSize: 14, fontWeight: "700", color: theme.text },
  bioText: { fontSize: 14, color: theme.text, lineHeight: 20 },
  matchCard: {
    backgroundColor: theme.card,
    borderRadius: 12,
    padding: 14,
    marginBottom: 10,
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
  actionRow: { flexDirection: "row", gap: 10, marginTop: 8 },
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
    borderRadius: 16,
    marginTop: 12,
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
