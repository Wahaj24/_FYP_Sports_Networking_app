/**
 * Discover tab — /(tabs)/discover
 *
 * Primary screen for finding user-created sports matches.
 * Shows sport category filter and real-time available matches.
 * AI features are kept in dedicated sub-screens (Find Players / Discover Matches).
 */

import { getUpcomingMatches, type MatchRow } from "@/services/matches";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, FlatList, RefreshControl, ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";

const categories = [
  { name: "All", icon: "apps" },
  { name: "Football", icon: "soccer" },
  { name: "Cricket", icon: "cricket" },
  { name: "Badminton", icon: "badminton" },
  { name: "Tennis", icon: "tennis" },
  { name: "Basketball", icon: "basketball" },
];

export default function Discover() {
  const router = useRouter();
  const [activeCategory, setActiveCategory] = useState("All");
  const [matches, setMatches] = useState<MatchRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadMatches = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true); else setLoading(true);
    setError(null);
    try {
      const { data, error: loadError } = await getUpcomingMatches(20);
      if (loadError) {
        throw loadError;
      }

      let filtered = (data as MatchRow[]) ?? [];
      if (activeCategory !== "All") {
        filtered = filtered.filter(
          (m) => m.sport.toLowerCase() === activeCategory.toLowerCase()
        );
      }
      setMatches(filtered);
    } catch (err) {
      if (__DEV__) console.error('[Discover] loadMatches error:', err);
      setMatches([]);
      setError('Could not load matches. Please try again.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [activeCategory]);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadMatches().catch(() => null);
    }, 200);
    return () => { clearTimeout(timer); };
  }, [activeCategory, loadMatches]);

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>Discover Matches</Text>
        <Ionicons name="compass-outline" size={24} color="#16A34A" />
      </View>

      {/* AI Matchmaking Entry Points */}
      <View style={styles.quickActions}>
        <TouchableOpacity
          style={styles.quickCard}
          onPress={() => router.push("/matchmaking/find-players" as any)}
        >
          <View style={styles.quickIconBox}>
            <Ionicons name="people" size={22} color="#16A34A" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.quickTitle}>Find Players</Text>
            <Text style={styles.quickSubtitle}>AI-powered player recommendations</Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color="#94A3B8" />
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.quickCard}
          onPress={() => router.push("/matchmaking/discover-matches" as any)}
        >
          <View style={[styles.quickIconBox, { backgroundColor: "#EEF2FF" }]}>
            <Ionicons name="sparkles" size={20} color="#4F46E5" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.quickTitle}>Matchmaking AI</Text>
            <Text style={styles.quickSubtitle}>Find matches based on your skill</Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color="#94A3B8" />
        </TouchableOpacity>
      </View>

      {/* Category Filter */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.categoryRow}>
        {categories.map((item) => {
          const active = activeCategory === item.name;
          return (
            <TouchableOpacity
              key={item.name}
              style={[styles.categoryChip, active && styles.categoryChipActive]}
              onPress={() => setActiveCategory(item.name)}
            >
              <MaterialCommunityIcons name={item.icon as any} size={18} color={active ? "#FFFFFF" : "#16A34A"} />
              <Text style={[styles.categoryText, active && styles.categoryTextActive]}>{item.name}</Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator color="#16A34A" size="large" />
          <Text style={styles.loadingText}>Fetching available matches...</Text>
        </View>
      ) : (
        <FlatList
          data={matches}
          keyExtractor={(item) => item.id}
          contentContainerStyle={{ paddingBottom: 100 }}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => loadMatches(true)}
              colors={["#16A34A"]}
              tintColor="#16A34A"
            />
          }
          ListHeaderComponent={
            <View>
              <Text style={styles.sectionTitle}>
                {activeCategory === "All" ? "Upcoming Matches" : `${activeCategory} Matches`}
              </Text>
              {error && <Text style={styles.errorText}>{error}</Text>}
            </View>
          }
          ListEmptyComponent={
            <View style={styles.emptyState}>
              <Ionicons name="calendar-outline" size={48} color="#CBD5E1" />
              <Text style={styles.emptyText}>
                {error
                  ? "We couldn't load matches right now."
                  : `No ${activeCategory !== "All" ? activeCategory : ""} matches found.`}
              </Text>
              <View style={styles.emptyActionRow}>
                <TouchableOpacity
                  style={styles.retryBtn}
                  onPress={() => loadMatches()}
                >
                  <Text style={styles.retryBtnText}>Retry</Text>
                </TouchableOpacity>
                <TouchableOpacity 
                  style={styles.createBtn}
                  onPress={() => router.push("/(tabs)/create")}
                >
                  <Text style={styles.createBtnText}>Host a Match</Text>
                </TouchableOpacity>
              </View>
            </View>
          }
          renderItem={({ item }) => (
            <TouchableOpacity
              style={styles.matchCard}
              onPress={() => router.push(`/match/${item.id}` as any)}
            >
              <View style={styles.matchInfo}>
                <View style={styles.matchHeader}>
                  <Text style={styles.matchSport}>{item.sport}</Text>
                  <View style={styles.playersBadge}>
                    <Ionicons name="people" size={12} color="#16A34A" />
                    <Text style={styles.playersText}>{item.current_players}/{item.max_players}</Text>
                  </View>
                </View>
                <Text style={styles.matchLocation} numberOfLines={1}>
                  <Ionicons name="location-outline" size={14} color="#64748B" /> {item.location}
                </Text>
                <Text style={styles.matchTime}>
                  <Ionicons name="time-outline" size={14} color="#64748B" /> {new Date(item.scheduled_at).toLocaleString([], { weekday: 'short', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                </Text>
                <View style={styles.levelBadge}>
                  <Text style={styles.levelText}>{item.level || "All Skills"}</Text>
                </View>
              </View>
              <Ionicons name="chevron-forward" size={20} color="#94A3B8" />
            </TouchableOpacity>
          )}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#F8FAFC" },
  header: {
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 8,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  title: { fontSize: 24, fontWeight: "800", color: "#0F172A" },
  center: { flex: 1, justifyContent: "center", alignItems: "center" },
  loadingText: { marginTop: 12, color: "#64748B", fontSize: 14 },
  
  quickActions: { paddingHorizontal: 16, paddingBottom: 12, gap: 10, marginTop: 10 },
  quickCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    gap: 12,
  },
  quickIconBox: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: "#ECFDF5",
    alignItems: "center",
    justifyContent: "center",
  },
  quickTitle: { fontSize: 15, fontWeight: "700", color: "#0F172A" },
  quickSubtitle: { fontSize: 12, color: "#64748B", marginTop: 2 },

  categoryRow: { paddingHorizontal: 20, paddingBottom: 14, gap: 8 },
  categoryChip: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F1F5F9",
    paddingHorizontal: 14,
    height: 38,
    borderRadius: 20,
  },
  categoryChipActive: { backgroundColor: "#16A34A" },
  categoryText: { marginLeft: 6, fontSize: 13, fontWeight: "600", color: "#475569" },
  categoryTextActive: { color: "#FFFFFF" },

  sectionTitle: {
    marginHorizontal: 20,
    marginTop: 4,
    marginBottom: 12,
    fontSize: 18,
    fontWeight: "800",
    color: "#0F172A",
  },
  errorText: {
    marginHorizontal: 20,
    marginBottom: 12,
    fontSize: 13,
    color: "#DC2626",
    fontWeight: "600",
  },
  
  matchCard: {
    marginHorizontal: 20,
    marginBottom: 12,
    padding: 16,
    borderRadius: 16,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    flexDirection: "row",
    alignItems: "center",
  },
  matchInfo: { flex: 1 },
  matchHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 6 },
  matchSport: { fontSize: 16, fontWeight: "700", color: "#16A34A" },
  playersBadge: { flexDirection: "row", alignItems: "center", backgroundColor: "#ECFDF5", paddingHorizontal: 8, paddingVertical: 2, borderRadius: 8 },
  playersText: { marginLeft: 4, fontSize: 12, fontWeight: "600", color: "#16A34A" },
  matchLocation: { fontSize: 13, color: "#475569", marginBottom: 4 },
  matchTime: { fontSize: 13, color: "#475569", marginBottom: 8 },
  levelBadge: { alignSelf: "flex-start", backgroundColor: "#F1F5F9", paddingHorizontal: 8, paddingVertical: 2, borderRadius: 6 },
  levelText: { fontSize: 11, fontWeight: "600", color: "#64748B" },

  emptyState: { alignItems: "center", marginTop: 60, paddingHorizontal: 40 },
  emptyText: { marginTop: 16, fontSize: 15, color: "#64748B", textAlign: "center" },
  emptyActionRow: { flexDirection: "row", gap: 10, marginTop: 20 },
  retryBtn: { backgroundColor: "#ECFDF5", paddingHorizontal: 24, paddingVertical: 12, borderRadius: 12 },
  retryBtnText: { color: "#16A34A", fontWeight: "700", fontSize: 14 },
  createBtn: { backgroundColor: "#16A34A", paddingHorizontal: 24, paddingVertical: 12, borderRadius: 12 },
  createBtnText: { color: "#FFFFFF", fontWeight: "700", fontSize: 14 },
});
