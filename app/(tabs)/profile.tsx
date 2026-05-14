import { signOut } from "@/services/auth";
import { getCurrentProfile, getProfileStats } from "@/services/profiles";
import { supabase } from "@/utils/supabase";
import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";

// ─────────────────────────────────────────────────────────────────
// Vendor Profile View
// ─────────────────────────────────────────────────────────────────

function VendorProfile({
  profile,
  onSignOut,
}: {
  profile: any;
  onSignOut: () => void;
}) {
  const router = useRouter();
  const initials = useMemo(() => {
    const name = profile?.full_name || "Vendor";
    return name
      .split(" ")
      .map((p: string) => p.charAt(0).toUpperCase())
      .slice(0, 2)
      .join("");
  }, [profile?.full_name]);

  return (
    <ScrollView style={styles.container} showsVerticalScrollIndicator={false}>
      {/* Header */}
      <View style={[styles.header, { backgroundColor: "#0F766E" }]}>
        <TouchableOpacity
          style={styles.topRow}
          onPress={() => router.push("/profile/edit" as any)}
        >
          <Ionicons name="create-outline" size={21} color="#FFFFFF" />
        </TouchableOpacity>
        <View style={styles.avatar}>
          <Text style={[styles.avatarText, { color: "#0F766E" }]}>{initials}</Text>
        </View>
        <Text style={styles.name}>{profile?.full_name || "Vendor"}</Text>
        <Text style={styles.location}>{profile?.email || ""}</Text>
        <View style={[styles.ratingBadge, { backgroundColor: "#0D5E57" }]}>
          <Ionicons name="business" size={13} color="#CCFBF1" />
          <Text style={styles.ratingText}>  Venue Vendor</Text>
        </View>
      </View>

      {/* Vendor Actions */}
      <Text style={styles.sectionTitle}>Venue Management</Text>

      <TouchableOpacity
        style={styles.linkCard}
        onPress={() => router.push("/(tabs)/home" as any)}
      >
        <View style={[styles.linkIcon, { backgroundColor: "#CCFBF1" }]}>
          <Ionicons name="stats-chart-outline" size={18} color="#0F766E" />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.linkTitle}>Dashboard Overview</Text>
          <Text style={styles.linkSubtitle}>Stats, venues and quick actions</Text>
        </View>
        <Ionicons name="chevron-forward" size={18} color="#94A3B8" />
      </TouchableOpacity>

      <TouchableOpacity
        style={styles.linkCard}
        onPress={() => router.push("/vendor/bookings" as any)}
      >
        <View style={[styles.linkIcon, { backgroundColor: "#FEF3C7" }]}>
          <Ionicons name="receipt-outline" size={18} color="#D97706" />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.linkTitle}>All Bookings</Text>
          <Text style={styles.linkSubtitle}>View and manage venue bookings</Text>
        </View>
        <Ionicons name="chevron-forward" size={18} color="#94A3B8" />
      </TouchableOpacity>

      <TouchableOpacity
        style={styles.linkCard}
        onPress={() => router.push("/vendor/dashboard" as any)}
      >
        <View style={[styles.linkIcon, { backgroundColor: "#DCFCE7" }]}>
          <Ionicons name="location-outline" size={18} color="#16A34A" />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.linkTitle}>My Venues</Text>
          <Text style={styles.linkSubtitle}>View and manage your registered venues</Text>
        </View>
        <Ionicons name="chevron-forward" size={18} color="#94A3B8" />
      </TouchableOpacity>

      {/* Account */}
      <Text style={styles.sectionTitle}>Account</Text>

      <TouchableOpacity
        style={styles.linkCard}
        onPress={() => router.push("/profile/edit" as any)}
      >
        <View style={[styles.linkIcon, { backgroundColor: "#EDE9FE" }]}>
          <Ionicons name="person-outline" size={18} color="#7C3AED" />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.linkTitle}>Edit Profile</Text>
          <Text style={styles.linkSubtitle}>Update your name, contact info</Text>
        </View>
        <Ionicons name="chevron-forward" size={18} color="#94A3B8" />
      </TouchableOpacity>

      <TouchableOpacity style={styles.signOutBtn} onPress={onSignOut}>
        <Ionicons name="log-out-outline" size={16} color="#FFFFFF" />
        <Text style={styles.signOutText}>Sign Out</Text>
      </TouchableOpacity>
      <View style={{ height: 90 }} />
    </ScrollView>
  );
}

// ─────────────────────────────────────────────────────────────────
// Main Profile Screen (role-aware)
// ─────────────────────────────────────────────────────────────────

export default function Profile() {
  const router = useRouter();
  const [profile, setProfile] = useState<any>(null);
  const [stats, setStats] = useState({
    hosted: 0,
    joined: 0,
    completed: 0,
    reviewCount: 0,
    averageRating: 4.5,
  });
  const [loading, setLoading] = useState(true);

  useFocusEffect(
    useCallback(() => {
      const load = async () => {
        try {
          setLoading(true);

          // Fetch role directly from Supabase (fast, no Express dependency)
          const { data: { user } } = await supabase.auth.getUser();
          if (!user) return;

          const { data: profileData } = await supabase
            .from("profiles")
            .select(
              "id, full_name, username, email, phone, city, favorite_sport, skill_level, bio, avatar_url, rating, total_matches, wins, role"
            )
            .eq("id", user.id)
            .single();

          setProfile(profileData);

          // Only load player stats for non-vendor users
          if (profileData?.role !== "vendor") {
            const { data: statsData } = await getProfileStats();
            if (statsData) setStats(statsData);
          }
        } catch (err) {
          console.error("[Profile] Load error:", err);
        } finally {
          setLoading(false);
        }
      };
      load();
    }, [])
  );

  const onSignOut = async () => {
    await signOut();
    router.replace("/");
  };

  if (loading) {
    return (
      <View style={{ flex: 1, justifyContent: "center", alignItems: "center", backgroundColor: "#F8FAFC" }}>
        <ActivityIndicator size="large" color="#16A34A" />
      </View>
    );
  }

  // ── Vendor gets vendor-specific profile ──
  if (profile?.role === "vendor") {
    return <VendorProfile profile={profile} onSignOut={onSignOut} />;
  }

  // ── Player profile ──
  const initials = (profile?.full_name || "Player")
    .split(" ")
    .map((part: string) => part.charAt(0).toUpperCase())
    .slice(0, 2)
    .join("");

  const winRate = Math.round(
    ((profile?.wins ?? 0) / Math.max(1, stats.completed)) * 100
  );

  return (
    <ScrollView style={styles.container} showsVerticalScrollIndicator={false}>
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.topRow}
          onPress={() => router.push("/profile/edit" as any)}
        >
          <Ionicons name="create-outline" size={21} color="#FFFFFF" />
        </TouchableOpacity>
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>{initials}</Text>
        </View>
        <Text style={styles.name}>{profile?.full_name || "Sports Player"}</Text>
        <View style={styles.locationRow}>
          <Ionicons name="location-outline" size={14} color="#E5F9EE" />
          <Text style={styles.location}>{profile?.city || "Unknown city"}</Text>
        </View>
        <View style={styles.ratingBadge}>
          <Ionicons name="star" size={14} color="#FACC15" />
          <Text style={styles.ratingText}>
            {stats.averageRating.toFixed(1)} | {stats.reviewCount} reviews
          </Text>
        </View>
      </View>

      <Text style={styles.bio}>
        {profile?.bio || "Sports enthusiast, always up for a game!"}
      </Text>

      <Text style={styles.sectionTitle}>Sports Profile</Text>
      <View style={styles.chipRow}>
        <Text style={styles.sportChip}>{profile?.favorite_sport || "General"}</Text>
        <Text style={styles.levelChip}>{profile?.skill_level || "Intermediate"}</Text>
      </View>

      <View style={styles.statsRow}>
        <View style={[styles.statCard, { backgroundColor: "#E0ECFF" }]}>
          <Ionicons name="calendar-outline" size={20} color="#2563EB" />
          <Text style={styles.statNumber}>{stats.joined}</Text>
          <Text style={styles.statLabel}>Joined</Text>
        </View>
        <View style={[styles.statCard, { backgroundColor: "#FFF2D9" }]}>
          <Ionicons name="ribbon-outline" size={20} color="#F59E0B" />
          <Text style={styles.statNumber}>{stats.hosted}</Text>
          <Text style={styles.statLabel}>Hosted</Text>
        </View>
        <View style={[styles.statCard, { backgroundColor: "#F3E8FF" }]}>
          <Ionicons name="checkmark-circle-outline" size={20} color="#9333EA" />
          <Text style={styles.statNumber}>{stats.completed}</Text>
          <Text style={styles.statLabel}>Completed</Text>
        </View>
      </View>

      <Text style={styles.sectionTitle}>Statistics</Text>
      <View style={styles.progressCard}>
        <Text style={styles.progressLabel}>Win Rate</Text>
        <View style={styles.progressBar}>
          <View
            style={[
              styles.progressFill,
              { width: `${Math.min(100, Math.max(5, winRate))}%`, backgroundColor: "#22C55E" },
            ]}
          />
        </View>
        <Text style={styles.progressValue}>{winRate}%</Text>
      </View>
      <View style={styles.progressCard}>
        <Text style={styles.progressLabel}>Sportsmanship</Text>
        <View style={styles.progressBar}>
          <View
            style={[
              styles.progressFill,
              { width: `${Math.min(100, stats.averageRating * 20)}%`, backgroundColor: "#9333EA" },
            ]}
          />
        </View>
        <Text style={styles.progressValue}>{stats.averageRating.toFixed(1)} / 5</Text>
      </View>

      <Text style={styles.sectionTitle}>Quick Links</Text>
      <TouchableOpacity
        style={styles.linkCard}
        onPress={() => router.push("/notifications" as any)}
      >
        <View style={[styles.linkIcon, { backgroundColor: "#FEF3C7" }]}>
          <Ionicons name="notifications-outline" size={18} color="#D97706" />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.linkTitle}>Notifications</Text>
          <Text style={styles.linkSubtitle}>Join requests for your matches</Text>
        </View>
        <Ionicons name="chevron-forward" size={18} color="#94A3B8" />
      </TouchableOpacity>
      <TouchableOpacity
        style={styles.linkCard}
        onPress={() => router.push("/match-activity" as any)}
      >
        <View style={[styles.linkIcon, { backgroundColor: "#EDE9FE" }]}>
          <Ionicons name="analytics-outline" size={18} color="#7C3AED" />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.linkTitle}>Match Activity</Text>
          <Text style={styles.linkSubtitle}>History, stats & pending requests</Text>
        </View>
        <Ionicons name="chevron-forward" size={18} color="#94A3B8" />
      </TouchableOpacity>
      <TouchableOpacity
        style={styles.linkCard}
        onPress={() => router.push("/my-bookings" as any)}
      >
        <View style={[styles.linkIcon, { backgroundColor: "#DCFCE7" }]}>
          <Ionicons name="receipt-outline" size={18} color="#16A34A" />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.linkTitle}>My Bookings</Text>
          <Text style={styles.linkSubtitle}>View and cancel venue bookings</Text>
        </View>
        <Ionicons name="chevron-forward" size={18} color="#94A3B8" />
      </TouchableOpacity>
      <TouchableOpacity
        style={styles.linkCard}
        onPress={() => router.push("/matchmaking/find-players" as any)}
      >
        <View style={[styles.linkIcon, { backgroundColor: "#ECFDF5" }]}>
          <Ionicons name="sparkles-outline" size={18} color="#16A34A" />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.linkTitle}>AI Matchmaking</Text>
          <Text style={styles.linkSubtitle}>Find compatible players</Text>
        </View>
        <Ionicons name="chevron-forward" size={18} color="#94A3B8" />
      </TouchableOpacity>

      <TouchableOpacity style={styles.signOutBtn} onPress={onSignOut}>
        <Ionicons name="log-out-outline" size={16} color="#FFFFFF" />
        <Text style={styles.signOutText}>Sign Out</Text>
      </TouchableOpacity>
      <View style={{ height: 90 }} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#F8FAFC" },
  header: {
    backgroundColor: "#16A34A",
    paddingTop: 20,
    paddingBottom: 30,
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
    alignItems: "center",
  },
  topRow: { width: "100%", alignItems: "flex-end", paddingHorizontal: 20 },
  avatar: {
    width: 78,
    height: 78,
    borderRadius: 39,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
    marginTop: 12,
  },
  avatarText: { fontSize: 26, fontWeight: "700", color: "#16A34A" },
  name: { color: "#FFFFFF", fontSize: 20, fontWeight: "700", marginTop: 8 },
  locationRow: { flexDirection: "row", alignItems: "center", marginTop: 4 },
  location: { color: "#E5F9EE", marginLeft: 4, fontSize: 13, marginTop: 4 },
  ratingBadge: {
    flexDirection: "row",
    backgroundColor: "#15803D",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
    marginTop: 8,
    alignItems: "center",
  },
  ratingText: { color: "#FFFFFF", fontSize: 12, marginLeft: 4 },
  bio: {
    textAlign: "center",
    marginTop: 14,
    color: "#334155",
    marginHorizontal: 20,
  },
  sectionTitle: {
    marginTop: 18,
    marginHorizontal: 20,
    fontWeight: "800",
    color: "#334155",
  },
  chipRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    marginHorizontal: 20,
    marginTop: 8,
    gap: 8,
  },
  sportChip: {
    backgroundColor: "#DCFCE7",
    color: "#16A34A",
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    fontSize: 13,
    fontWeight: "700",
  },
  levelChip: {
    backgroundColor: "#E5E7EB",
    color: "#334155",
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    fontSize: 13,
    fontWeight: "700",
  },
  statsRow: {
    flexDirection: "row",
    marginHorizontal: 20,
    marginTop: 20,
    justifyContent: "space-between",
  },
  statCard: { width: "30%", borderRadius: 16, padding: 12, alignItems: "center" },
  statNumber: { fontSize: 18, fontWeight: "700", marginTop: 4 },
  statLabel: { fontSize: 12, color: "#64748B" },
  progressCard: { marginHorizontal: 20, marginTop: 16 },
  progressLabel: { fontSize: 13, color: "#334155", marginBottom: 6 },
  progressBar: {
    height: 8,
    backgroundColor: "#E5E7EB",
    borderRadius: 6,
    overflow: "hidden",
  },
  progressFill: { height: "100%", borderRadius: 6 },
  progressValue: {
    alignSelf: "flex-end",
    marginTop: 4,
    fontSize: 12,
    color: "#334155",
  },
  signOutBtn: {
    marginHorizontal: 20,
    marginTop: 24,
    backgroundColor: "#DC2626",
    borderRadius: 12,
    height: 44,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
  },
  signOutText: { color: "#FFFFFF", fontWeight: "700", marginLeft: 8 },
  linkCard: {
    marginHorizontal: 20,
    marginTop: 10,
    backgroundColor: "#FFFFFF",
    borderRadius: 14,
    padding: 14,
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#E5E7EB",
    gap: 12,
  },
  linkIcon: {
    width: 38,
    height: 38,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  linkTitle: { fontSize: 14, fontWeight: "700", color: "#0F172A" },
  linkSubtitle: { fontSize: 12, color: "#64748B", marginTop: 2 },
});
