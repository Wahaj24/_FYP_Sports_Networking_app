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
import { isUserBlocked, blockUser, reportUser } from "@/services/safety";
import ReportModal from "@/components/ReportModal";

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

export default function PlayerProfile() {
  const router = useRouter();
  const { id, compatibilityScore, reasons } = useLocalSearchParams<{
    id: string;
    compatibilityScore?: string;
    reasons?: string;
  }>();

  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [isBlocked, setIsBlocked] = useState(false);
  const [showReportModal, setShowReportModal] = useState(false);
  const [settings, setSettings] = useState<MatchmakingUserSettings | null>(null);
  const [hostedMatches, setHostedMatches] = useState<HostedMatchSummary[]>([]);
  const [myUserId, setMyUserId] = useState("");

  const parsedScore = compatibilityScore ? parseInt(compatibilityScore, 10) : null;
  const parsedReasons = reasons ? reasons.split(",").filter(Boolean) : [];

  useEffect(() => {
    const load = async () => {
      if (!id) return;
      const [profileResult, hostedMatchesResult, authResult] = await Promise.all([
        supabase
          .from("profiles")
          .select(
            "id, full_name, username, city, favorite_sport, skill_level, bio, avatar_url, rating, total_matches, wins, latitude, longitude, user_settings(show_location, show_ratings, profile_visibility, allow_invites, allow_messages)"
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
      ]);

      const { data, error } = profileResult;

      if (!error && data) {
        setProfile(data as UserProfile);
        const s = Array.isArray(data.user_settings) ? data.user_settings[0] : data.user_settings;
        setSettings(s || {
          show_location: true, show_ratings: true, profile_visibility: true,
          allow_invites: true, allow_messages: true
        });
      }

      setHostedMatches((hostedMatchesResult.data as HostedMatchSummary[] | null) ?? []);

      const { data: blocked } = await isUserBlocked(id);
      setIsBlocked(blocked ?? false);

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
              setIsBlocked(true);
              Alert.alert("Blocked", "User has been blocked.");
            }
          }
        }
      ]
    );
  };

  const handleMenuPress = () => {
    Alert.alert("Options", "", [
      { text: "Report User", onPress: () => setShowReportModal(true) },
      { text: "Block User", style: "destructive", onPress: handleBlockUser },
      { text: "Cancel", style: "cancel" }
    ]);
  };

  if (loading) {
    return (
      <View style={s.center}>
        <ActivityIndicator size="large" color="#16A34A" />
      </View>
    );
  }

  if (!profile) {
    return (
      <View style={s.center}>
        <Ionicons name="person-outline" size={48} color="#CBD5E1" />
        <Text style={s.emptyText}>Player not found</Text>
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
        {/* Avatar + Name */}
        <View style={s.profileTop}>
          <Image
            source={{ uri: profile.avatar_url || "https://i.pravatar.cc/150?img=12" }}
            style={s.avatar}
          />
          <Text style={s.name}>{profile.full_name || "Unknown Player"}</Text>
          {profile.username && (
            <Text style={s.username}>@{profile.username}</Text>
          )}

          {/* Compatibility badge */}
          {parsedScore != null && (
            <View style={s.compatRow}>
              <CompatibilityBadge score={parsedScore} size="large" />
            </View>
          )}
        </View>

        {/* Private Profile State */}
        {settings?.profile_visibility === false ? (
          <View style={s.privateBox}>
            <Ionicons name="lock-closed-outline" size={32} color="#94A3B8" />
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
              <InfoRow icon="football-outline" label="Sport" value={profile.favorite_sport || "Not set"} />
              <InfoRow icon="bar-chart-outline" label="Skill Level" value={profile.skill_level || "Intermediate"} />
              {settings?.show_location !== false && (
                <InfoRow icon="location-outline" label="City" value={profile.city || "Unknown"} />
              )}
              {settings?.show_ratings !== false && (
                <InfoRow icon="star-outline" label="Rating" value={`${(profile.rating ?? 0).toFixed(1)} / 5.0`} />
              )}
              <InfoRow icon="trophy-outline" label="Matches Played" value={String(profile.total_matches ?? 0)} />
              {profile.wins != null && (
                <InfoRow icon="ribbon-outline" label="Wins" value={String(profile.wins)} />
              )}
            </View>

            {/* Bio */}
            {profile.bio && (
              <View style={s.section}>
                <Text style={s.sectionTitle}>About</Text>
                <Text style={s.bioText}>{profile.bio}</Text>
              </View>
            )}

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
                          <Ionicons name="information-circle-outline" size={13} color="#DC2626" />
                          <Text style={s.cancelReasonText}>
                            {item.cancel_reason?.trim()
                              ? `Cancelled: ${item.cancel_reason.trim()}`
                              : "Cancelled: No reason was provided."}
                          </Text>
                        </View>
                      )}
                    </View>
                    <View style={[s.statusPill, statusPillStyle(item.status)]}>
                      <Text style={[s.statusPillText, statusTextStyle(item.status)]}>
                        {statusLabel(item.status)}
                      </Text>
                    </View>
                  </TouchableOpacity>
                ))}
              </View>
            )}
          </>
        )}

        {/* Actions */}
        <View style={s.actionRow}>
          {myUserId === id ? (
            <View style={[s.messageBtn, { backgroundColor: "#94A3B8" }]}>
              <Ionicons name="chatbubble-outline" size={18} color="#FFFFFF" />
              <Text style={s.messageBtnText}>You cannot message yourself</Text>
            </View>
          ) : isBlocked ? (
            <View style={[s.messageBtn, { backgroundColor: "#94A3B8" }]}>
               <Ionicons name="shield-outline" size={18} color="#FFFFFF" />
               <Text style={s.messageBtnText}>Blocked</Text>
            </View>
          ) : settings?.allow_messages === false ? (
            <View style={[s.messageBtn, { backgroundColor: "#CBD5E1" }]}>
               <Ionicons name="chatbubble-outline" size={18} color="#FFFFFF" />
               <Text style={s.messageBtnText}>Messages Disabled</Text>
            </View>
          ) : (
            <TouchableOpacity
              style={s.messageBtn}
              onPress={() => router.push(`/chat/${profile.id}` as any)}
            >
              <Ionicons name="chatbubble-outline" size={18} color="#FFFFFF" />
              <Text style={s.messageBtnText}>Message</Text>
            </TouchableOpacity>
          )}
        </View>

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
            Alert.alert("Report Submitted", "Thank you for helping keep PlayPal safe.");
          }
        }}
      />
    </View>
  );
}

function InfoRow({ icon, label, value }: { icon: string; label: string; value: string }) {
  return (
    <View style={s.infoRow}>
      <Ionicons name={icon as any} size={18} color="#16A34A" />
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

function statusPillStyle(status: string) {
  if (status === "live") return { backgroundColor: "#FEE2E2" };
  if (status === "completed") return { backgroundColor: "#DBEAFE" };
  if (status === "cancelled") return { backgroundColor: "#F1F5F9" };
  if (status === "full") return { backgroundColor: "#FEF3C7" };
  return { backgroundColor: "#DCFCE7" };
}

function statusTextStyle(status: string) {
  if (status === "live") return { color: "#DC2626" };
  if (status === "completed") return { color: "#2563EB" };
  if (status === "cancelled") return { color: "#64748B" };
  if (status === "full") return { color: "#D97706" };
  return { color: "#16A34A" };
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#F8FAFC" },
  center: { flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: "#F8FAFC" },
  emptyText: { fontSize: 16, color: "#94A3B8", marginTop: 12 },
  backButton: { marginTop: 16, backgroundColor: "#16A34A", paddingHorizontal: 20, paddingVertical: 10, borderRadius: 10 },
  backButtonText: { color: "#FFFFFF", fontWeight: "700" },

  header: { backgroundColor: "#16A34A", padding: 16, flexDirection: "row", alignItems: "center" },
  headerTitle: { color: "#FFFFFF", marginLeft: 12, fontSize: 20, fontWeight: "800" },

  content: { padding: 20 },

  profileTop: { alignItems: "center", marginBottom: 20 },
  avatar: { width: 100, height: 100, borderRadius: 50, borderWidth: 3, borderColor: "#16A34A" },
  name: { fontSize: 22, fontWeight: "800", color: "#0F172A", marginTop: 12 },
  username: { fontSize: 14, color: "#64748B", marginTop: 2 },
  compatRow: { marginTop: 12 },

  section: { marginBottom: 16 },
  sectionTitle: { fontSize: 14, fontWeight: "800", color: "#0F172A", marginBottom: 8 },

  infoCard: {
    backgroundColor: "#FFFFFF", borderRadius: 16, padding: 16,
    borderWidth: 1, borderColor: "#E5E7EB", marginBottom: 16,
  },
  infoRow: { flexDirection: "row", alignItems: "center", paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: "#F1F5F9", gap: 10 },
  infoLabel: { fontSize: 13, color: "#64748B", flex: 1 },
  infoValue: { fontSize: 14, fontWeight: "700", color: "#0F172A" },

  bioText: { fontSize: 14, color: "#475569", lineHeight: 20 },
  matchCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 12,
    padding: 14,
    marginBottom: 10,
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#E2E8F0",
  },
  matchSport: { fontSize: 15, fontWeight: "800", color: "#0F172A", marginBottom: 4 },
  matchMeta: { fontSize: 12, color: "#64748B", marginTop: 2 },
  cancelReasonBox: {
    flexDirection: "row",
    alignItems: "flex-start",
    backgroundColor: "#FEF2F2",
    borderRadius: 10,
    paddingHorizontal: 9,
    paddingVertical: 7,
    marginTop: 8,
    gap: 5,
  },
  cancelReasonText: { flex: 1, color: "#991B1B", fontSize: 11, lineHeight: 16, fontWeight: "600" },
  statusPill: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999, marginLeft: 10 },
  statusPillText: { fontSize: 11, fontWeight: "800" },

  actionRow: { flexDirection: "row", gap: 10, marginTop: 8 },
  messageBtn: {
    flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center",
    backgroundColor: "#16A34A", borderRadius: 12, paddingVertical: 14, gap: 8,
  },
  messageBtnText: { color: "#FFFFFF", fontSize: 15, fontWeight: "700" },
  privateBox: {
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#F1F5F9",
    padding: 32,
    borderRadius: 16,
    marginTop: 12,
  },
  privateTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: "#334155",
    marginTop: 12,
  },
  privateDesc: {
    fontSize: 14,
    color: "#64748B",
    textAlign: "center",
    marginTop: 8,
  },
});
