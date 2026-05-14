import { useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "expo-router";
import { Alert, Image, RefreshControl, ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { getPlayerById, getCurrentUserProfile, calculateCompatibility, type RecommendedPlayer } from "@/services/matchmaking";
import { sendPlayerInvite } from "@/services/invites";

export default function PlayerProfileScreen() {
  const router = useRouter();
  const params = useSearchParams();
  const playerId = params.id as string | undefined;
  const [profile, setProfile] = useState<RecommendedPlayer | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [inviteStatus, setInviteStatus] = useState<string | null>(null);

  const loadProfile = async () => {
    if (!playerId) return;
    setLoading(true);
    try {
      const [player, currentUser] = await Promise.all([
        getPlayerById(playerId),
        getCurrentUserProfile(),
      ]);

      if (!player) {
        Alert.alert("Player not found", "This profile could not be loaded.");
        router.back();
        return;
      }

      const compatibility = calculateCompatibility(currentUser, player);
      setProfile({
        player,
        compatibilityScore: compatibility.compatibilityScore,
        scoreBreakdown: compatibility.scoreBreakdown,
        reasons: compatibility.reasons,
        distanceKm: compatibility.distanceKm,
      });
    } catch (error: any) {
      Alert.alert("Unable to load profile", error?.message || "Please try again.");
      router.back();
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadProfile();
  }, [playerId]);

  const handleRefresh = async () => {
    setRefreshing(true);
    await loadProfile();
  };

  const handleInvite = async () => {
    if (!profile) return;
    setInviteStatus("pending");
    const { error } = await sendPlayerInvite(profile.player.id);
    if (error) {
      setInviteStatus(null);
      Alert.alert("Invite failed", error.message);
      return;
    }
    Alert.alert("Invite sent", "Player invite successfully delivered.");
    setInviteStatus("pending");
  };

  const player = profile?.player;
  const compatibilityLabel = profile ? `${profile.compatibilityScore}% compatible` : "";

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={handleRefresh} />}
    >
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={() => router.back()}>
          <Ionicons name="arrow-back" size={20} color="#0F172A" />
        </TouchableOpacity>
        <Text style={styles.title}>Player Profile</Text>
      </View>

      {loading || !player ? (
        <View style={styles.loadingContainer}>
          <Text style={styles.loadingText}>Loading profile...</Text>
        </View>
      ) : (
        <View style={styles.card}>
          <Image
            source={{ uri: player.avatar_url || "https://i.pravatar.cc/300?img=32" }}
            style={styles.avatar}
          />
          <Text style={styles.name}>{player.full_name || "Player"}</Text>
          <Text style={styles.subtitle}>{player.city || player.location || "Location unknown"}</Text>

          <View style={styles.statusRow}>
            <View style={[styles.statusBadge, { backgroundColor: player.is_online ? "#DCFCE7" : "#F8FAFC" }]}> 
              <Text style={[styles.statusText, { color: player.is_online ? "#166534" : "#475569" }]}> 
                {player.is_online ? "Online now" : "Offline"}
              </Text>
            </View>
            <View style={styles.compatibilityBadge}>
              <Text style={styles.compatibilityText}>{compatibilityLabel}</Text>
            </View>
          </View>

          <View style={styles.statsRow}>
            <View style={styles.statBox}>
              <Text style={styles.statValue}>{player.skill_level || "Intermediate"}</Text>
              <Text style={styles.statLabel}>Skill level</Text>
            </View>
            <View style={styles.statBox}>
              <Text style={styles.statValue}>{(player.rating ?? 0).toFixed(1)}</Text>
              <Text style={styles.statLabel}>Rating</Text>
            </View>
            <View style={styles.statBox}>
              <Text style={styles.statValue}>{player.matches_played ?? player.total_matches ?? 0}</Text>
              <Text style={styles.statLabel}>Matches</Text>
            </View>
          </View>

          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Sports</Text>
            <Text style={styles.sectionText}>
              {player.favorite_sport || "Not set"}
              {player.preferred_sports && player.preferred_sports.length > 0
                ? ` • ${player.preferred_sports.join(", ")}`
                : ""}
            </Text>
          </View>

          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Availability</Text>
            <Text style={styles.sectionText}>
              {Array.isArray(player.availability)
                ? player.availability.join(", ")
                : player.availability || "Not specified"}
            </Text>
          </View>

          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Last active</Text>
            <Text style={styles.sectionText}>
              {player.last_active
                ? new Date(player.last_active).toLocaleString()
                : "Unknown"}
            </Text>
          </View>

          <View style={styles.actionsRow}>
            <TouchableOpacity style={styles.primaryButton} onPress={handleInvite} disabled={inviteStatus === "pending"}>
              <Text style={styles.primaryButtonText}>{inviteStatus === "pending" ? "Pending" : "Invite"}</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.secondaryButton}
              onPress={() => router.push(`/chat/${player.id}` as any)}
            >
              <Text style={styles.secondaryButtonText}>Message</Text>
            </TouchableOpacity>
          </View>

          {profile.reasons?.length > 0 ? (
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Why this player</Text>
              <View style={styles.reasonRow}>
                {profile.reasons.slice(0, 4).map((reason) => (
                  <View style={styles.reasonChip} key={reason}>
                    <Text style={styles.reasonText}>{reason}</Text>
                  </View>
                ))}
              </View>
            </View>
          ) : null}
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#F8FAFC" },
  content: { paddingBottom: 40, paddingHorizontal: 16 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingTop: 16,
    paddingBottom: 16,
  },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
  },
  title: { fontSize: 22, fontWeight: "800", color: "#0F172A" },
  loadingContainer: { alignItems: "center", paddingTop: 80 },
  loadingText: { color: "#64748B", fontSize: 14 },
  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: 20,
    padding: 20,
    shadowColor: "#000",
    shadowOpacity: 0.05,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 6 },
    elevation: 2,
  },
  avatar: { width: 96, height: 96, borderRadius: 48, marginBottom: 14, alignSelf: "center" },
  name: { fontSize: 22, fontWeight: "800", color: "#0F172A", textAlign: "center" },
  subtitle: { fontSize: 13, color: "#64748B", textAlign: "center", marginTop: 4 },
  statusRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: 16,
    alignItems: "center",
    gap: 12,
  },
  statusBadge: {
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 16,
  },
  statusText: { fontSize: 12, fontWeight: "700" },
  compatibilityBadge: {
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 16,
    backgroundColor: "#ECFDF5",
  },
  compatibilityText: { color: "#166534", fontWeight: "700" },
  statsRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: 18,
  },
  statBox: { flex: 1, alignItems: "center" },
  statValue: { fontSize: 18, fontWeight: "800", color: "#0F172A" },
  statLabel: { fontSize: 12, color: "#64748B", marginTop: 4, textAlign: "center" },
  section: { marginTop: 20 },
  sectionTitle: { fontSize: 14, fontWeight: "800", color: "#0F172A", marginBottom: 8 },
  sectionText: { fontSize: 13, color: "#475569", lineHeight: 20 },
  actionsRow: { flexDirection: "row", justifyContent: "space-between", gap: 12, marginTop: 24 },
  primaryButton: {
    flex: 1,
    backgroundColor: "#16A34A",
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: "center",
  },
  primaryButtonText: { color: "#FFFFFF", fontSize: 14, fontWeight: "800" },
  secondaryButton: {
    flex: 1,
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#D1D5DB",
    backgroundColor: "#FFFFFF",
  },
  secondaryButtonText: { color: "#0F172A", fontSize: 14, fontWeight: "700" },
  reasonRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  reasonChip: { backgroundColor: "#ECFDF5", borderRadius: 14, paddingHorizontal: 10, paddingVertical: 8 },
  reasonText: { color: "#166534", fontSize: 11, fontWeight: "700" },
});
