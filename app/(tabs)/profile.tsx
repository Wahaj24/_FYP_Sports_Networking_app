import { signOut } from "@/services/auth";
import { getMyHostedMatchesCount } from "@/services/matches";
import { getCurrentProfile } from "@/services/profiles";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";

export default function Profile() {
  const router = useRouter();
  const [profile, setProfile] = useState<any>(null);
  const [hostedCount, setHostedCount] = useState(0);

  useEffect(() => {
    const loadProfile = async () => {
      const [{ data }, { count }] = await Promise.all([
        getCurrentProfile(),
        getMyHostedMatchesCount(),
      ]);

      setProfile(data);
      setHostedCount(count ?? 0);
    };

    loadProfile();
  }, []);

  const initials = useMemo(() => {
    const fullName = profile?.full_name || "Player";
    return fullName
      .split(" ")
      .map((part: string) => part.charAt(0).toUpperCase())
      .slice(0, 2)
      .join("");
  }, [profile?.full_name]);

  const onSignOut = async () => {
    await signOut();
    router.replace("/");
  };

  return (
    <ScrollView style={styles.container} showsVerticalScrollIndicator={false}>
      {/* HEADER CARD */}
      <View style={styles.header}>
        <View style={styles.topRow}>
          <Ionicons name="settings-outline" size={20} color="#fff" />
        </View>

        <View style={styles.avatarWrapper}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{initials}</Text>
          </View>
        </View>

        <Text style={styles.name}>{profile?.full_name || "Sports Player"}</Text>

        <View style={styles.locationRow}>
          <Ionicons name="location-outline" size={14} color="#E5F9EE" />
          <Text style={styles.location}>{profile?.city || "Unknown city"}</Text>
        </View>

        <View style={styles.ratingBadge}>
          <Ionicons name="star" size={14} color="#FACC15" />
          <Text style={styles.ratingText}>
            {(profile?.rating ?? 4.5).toFixed(1)} · {profile?.total_matches ?? 0} matches
          </Text>
        </View>
      </View>

      {/* BIO */}
      <Text style={styles.bio}>
        {profile?.bio || "Sports enthusiast, always up for a game!"}
      </Text>

      {/* SPORTS */}
      <Text style={styles.sectionTitle}>Sports</Text>
      <View style={styles.sportsRow}>
        <Text style={styles.sportChip}>{profile?.favorite_sport || "General"}</Text>
      </View>

      <View style={styles.levelChip}>
        <Text style={styles.levelText}>{profile?.skill_level || "Intermediate"}</Text>
      </View>

      {/* STATS CARDS */}
      <View style={styles.statsRow}>
        <View style={[styles.statCard, { backgroundColor: "#E0ECFF" }]}>
          <Ionicons name="trophy-outline" size={20} color="#2563EB" />
          <Text style={styles.statNumber}>{profile?.wins ?? 0}</Text>
          <Text style={styles.statLabel}>Wins</Text>
        </View>

        <View style={[styles.statCard, { backgroundColor: "#FFF2D9" }]}>
          <Ionicons name="calendar-outline" size={20} color="#F59E0B" />
          <Text style={styles.statNumber}>{profile?.total_matches ?? 0}</Text>
          <Text style={styles.statLabel}>Matches</Text>
        </View>

        <View style={[styles.statCard, { backgroundColor: "#F3E8FF" }]}>
          <Ionicons name="ribbon-outline" size={20} color="#9333EA" />
          <Text style={styles.statNumber}>{hostedCount}</Text>
          <Text style={styles.statLabel}>Hosted</Text>
        </View>
      </View>

      {/* TABS */}
      <View style={styles.tabs}>
        <Text style={styles.tabInactive}>Match History</Text>
        <Text style={styles.tabActive}>Statistics</Text>
      </View>

      {/* STATISTICS */}
      <View style={styles.progressCard}>
        <Text style={styles.progressLabel}>Win Rate</Text>
        <View style={styles.progressBar}>
          <View style={[styles.progressFill, { width: `${Math.min(100, Math.max(5, ((profile?.wins ?? 0) / Math.max(1, profile?.total_matches ?? 1)) * 100))}%`, backgroundColor: "#22C55E" }]} />
        </View>
        <Text style={styles.progressValue}>
          {Math.round(((profile?.wins ?? 0) / Math.max(1, profile?.total_matches ?? 1)) * 100)}%
        </Text>
      </View>

      <View style={styles.progressCard}>
        <Text style={styles.progressLabel}>Attendance Rate</Text>
        <View style={styles.progressBar}>
          <View style={[styles.progressFill, { width: "92%", backgroundColor: "#2563EB" }]} />
        </View>
        <Text style={styles.progressValue}>92%</Text>
      </View>

      <View style={styles.progressCard}>
        <Text style={styles.progressLabel}>Sportsmanship</Text>
        <View style={styles.progressBar}>
          <View style={[styles.progressFill, { width: "90%", backgroundColor: "#9333EA" }]} />
        </View>
        <Text style={styles.progressValue}>4.8 / 5</Text>
      </View>

      <TouchableOpacity style={styles.signOutBtn} onPress={onSignOut}>
        <Ionicons name="log-out-outline" size={16} color="#FFFFFF" />
        <Text style={styles.signOutText}>Sign Out</Text>
      </TouchableOpacity>

      <View style={{ height: 90 }} />
    </ScrollView>
  );
}

/* ================= STYLES ================= */

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#F8FAFC",
  },

  header: {
    backgroundColor: "#16A34A",
    paddingTop: 20,
    paddingBottom: 30,
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
    alignItems: "center",
  },

  topRow: {
    width: "100%",
    alignItems: "flex-end",
    paddingHorizontal: 20,
  },

  avatarWrapper: {
    marginTop: 12,
  },

  avatar: {
    width: 78,
    height: 78,
    borderRadius: 39,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
  },

  avatarText: {
    fontSize: 26,
    fontWeight: "700",
    color: "#16A34A",
  },

  name: {
    color: "#fff",
    fontSize: 20,
    fontWeight: "700",
    marginTop: 8,
  },

  locationRow: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 4,
  },

  location: {
    color: "#E5F9EE",
    marginLeft: 4,
    fontSize: 13,
  },

  ratingBadge: {
    flexDirection: "row",
    backgroundColor: "#15803D",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
    marginTop: 8,
    alignItems: "center",
  },

  ratingText: {
    color: "#fff",
    fontSize: 12,
    marginLeft: 4,
  },

  bio: {
    textAlign: "center",
    marginTop: 14,
    color: "#334155",
  },

  sectionTitle: {
    marginTop: 18,
    marginHorizontal: 20,
    fontWeight: "600",
    color: "#334155",
  },

  sportsRow: {
    flexDirection: "row",
    marginHorizontal: 20,
    marginTop: 8,
  },

  sportChip: {
    backgroundColor: "#E8F5E9",
    color: "#16A34A",
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    marginRight: 8,
    fontSize: 13,
  },

  levelChip: {
    marginLeft: 20,
    marginTop: 8,
    backgroundColor: "#E5E7EB",
    alignSelf: "flex-start",
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 14,
  },

  levelText: {
    fontSize: 12,
    color: "#334155",
  },

  statsRow: {
    flexDirection: "row",
    marginHorizontal: 20,
    marginTop: 20,
    justifyContent: "space-between",
  },

  statCard: {
    width: "30%",
    borderRadius: 16,
    padding: 12,
    alignItems: "center",
  },

  statNumber: {
    fontSize: 18,
    fontWeight: "700",
    marginTop: 4,
  },

  statLabel: {
    fontSize: 12,
    color: "#64748B",
  },

  tabs: {
    flexDirection: "row",
    marginHorizontal: 20,
    marginTop: 24,
  },

  tabInactive: {
    marginRight: 20,
    color: "#94A3B8",
  },

  tabActive: {
    color: "#16A34A",
    fontWeight: "700",
    borderBottomWidth: 2,
    borderBottomColor: "#16A34A",
    paddingBottom: 4,
  },

  progressCard: {
    marginHorizontal: 20,
    marginTop: 16,
  },

  progressLabel: {
    fontSize: 13,
    color: "#334155",
    marginBottom: 6,
  },

  progressBar: {
    height: 8,
    backgroundColor: "#E5E7EB",
    borderRadius: 6,
    overflow: "hidden",
  },

  progressFill: {
    height: "100%",
    borderRadius: 6,
  },

  progressValue: {
    alignSelf: "flex-end",
    marginTop: 4,
    fontSize: 12,
    color: "#334155",
  },

  signOutBtn: {
    marginHorizontal: 20,
    marginTop: 20,
    backgroundColor: "#DC2626",
    borderRadius: 12,
    height: 44,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
  },

  signOutText: {
    color: "#FFFFFF",
    fontWeight: "700",
    marginLeft: 8,
  },
});
