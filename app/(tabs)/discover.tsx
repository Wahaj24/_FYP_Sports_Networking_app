/**
 * Discover tab — /(tabs)/discover
 *
 * Primary screen for finding user-created sports matches.
 * Shows sport category filter and real-time available matches.
 * AI features are kept in dedicated sub-screens (Find Players / Discover Matches).
 */

import { getUpcomingMatches, type MatchRow } from "@/services/matches";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { useRouter, useFocusEffect } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  Animated,
  FlatList,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { useTheme, Colors } from "@/constants/theme";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { LinearGradient } from "expo-linear-gradient";
import MatchCard from "@/components/MatchCard";
import EmptyState from "@/components/ui/EmptyState";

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
  const insets = useSafeAreaInsets();
  const { theme, isDark, gradients } = useTheme();
  const styles = getStyles(theme, isDark, gradients);

  const SkeletonCard = () => {
    const opacity = useRef(new Animated.Value(0.3)).current;

    useEffect(() => {
      let isMounted = true;
      const pulse = () => {
        if (!isMounted) return;
        Animated.sequence([
          Animated.timing(opacity, {
            toValue: 0.7,
            duration: 800,
            useNativeDriver: true,
          }),
          Animated.timing(opacity, {
            toValue: 0.3,
            duration: 800,
            useNativeDriver: true,
          }),
        ]).start(() => {
          if (isMounted) pulse();
        });
      };
      pulse();
      return () => {
        isMounted = false;
      };
    }, [opacity]);

    return (
      <Animated.View style={[styles.skeletonCard, { opacity }]}>
        <View style={styles.skeletonHeader}>
          <View style={styles.skeletonAvatar} />
          <View style={{ flex: 1, gap: 6 }}>
            <View style={styles.skeletonTextTitle} />
            <View style={styles.skeletonTextSubtitle} />
          </View>
          <View style={styles.skeletonBadge} />
        </View>
        <View style={styles.skeletonDivider} />
        <View style={styles.skeletonMetaRow} />
        <View style={styles.skeletonMetaRow2} />
        <View style={styles.skeletonProgress} />
      </Animated.View>
    );
  };

  const [activeCategory, setActiveCategory] = useState("All");
  const [matches, setMatches] = useState<MatchRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [isFocused, setIsFocused] = useState(false);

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

  useFocusEffect(
    useCallback(() => {
      const timer = setTimeout(() => {
        loadMatches().catch(() => null);
      }, 200);
      return () => { clearTimeout(timer); };
    }, [loadMatches])
  );

  const filteredMatches = matches.filter((m) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      (m.title || "").toLowerCase().includes(q) ||
      (m.sport || "").toLowerCase().includes(q) ||
      (m.location || "").toLowerCase().includes(q)
    );
  });

  return (
    <View style={styles.container}>
      {/* HEADER SECTION WITH SAFE AREA INSETS */}
      <View style={[styles.header, { paddingTop: Math.max(16, insets.top) }]}>
        <Text style={styles.title}>Discover Matches</Text>
        <Ionicons name="compass-outline" size={24} color={theme.primary} />
      </View>

      {/* SEARCH BAR CONTAINER */}
      <View style={styles.searchWrapper}>
        <View style={[styles.searchContainer, isFocused && styles.searchContainerFocused]}>
          <Ionicons name="search-outline" size={18} color={isFocused ? theme.primary : theme.placeholder} style={{ marginRight: 8 }} />
          <TextInput
            style={styles.searchInput}
            placeholder="Search title, sport, or location..."
            placeholderTextColor={theme.placeholder}
            value={searchQuery}
            onChangeText={setSearchQuery}
            onFocus={() => setIsFocused(true)}
            onBlur={() => setIsFocused(false)}
            autoCapitalize="none"
          />
          {searchQuery.length > 0 && (
            <TouchableOpacity onPress={() => setSearchQuery("")}>
              <Ionicons name="close-circle" size={18} color={theme.placeholder} />
            </TouchableOpacity>
          )}
        </View>
      </View>

      {/* AI Matchmaking Entry Points */}
      <View style={styles.quickActions}>
        <TouchableOpacity
          style={styles.quickCard}
          onPress={() => router.push("/matchmaking/find-players" as any)}
        >
          <View style={styles.quickIconBox}>
            <Ionicons name="people" size={22} color={theme.primary} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.quickTitle}>Find Players</Text>
            <Text style={styles.quickSubtitle}>AI-powered player recommendations</Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={theme.mutedText} />
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.quickCard}
          onPress={() => router.push("/matchmaking/discover-matches" as any)}
        >
          <View style={[styles.quickIconBox, { backgroundColor: isDark ? "#122538" : "#EEF2FF" }]}>
            <Ionicons name="sparkles" size={20} color={isDark ? "#818CF8" : "#4F46E5"} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.quickTitle}>Matchmaking AI</Text>
            <Text style={styles.quickSubtitle}>Find matches based on your skill</Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={theme.mutedText} />
        </TouchableOpacity>
      </View>

      {/* Category Filter */}
      <View style={styles.sliderContainer}>
        <ScrollView 
          horizontal 
          showsHorizontalScrollIndicator={false} 
          contentContainerStyle={styles.categoryRow}
        >
          {categories.map((item) => {
            const active = activeCategory === item.name;
            if (active) {
              return (
                <TouchableOpacity
                  key={item.name}
                  onPress={() => setActiveCategory(item.name)}
                >
                  <LinearGradient
                    colors={gradients.primary as any}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 0 }}
                    style={styles.categoryChipActiveGradient}
                  >
                    <MaterialCommunityIcons name={item.icon as any} size={18} color="#FFFFFF" />
                    <Text style={[styles.categoryText, styles.categoryTextActive]}>{item.name}</Text>
                  </LinearGradient>
                </TouchableOpacity>
              );
            }
            return (
              <TouchableOpacity
                key={item.name}
                style={styles.categoryChip}
                onPress={() => setActiveCategory(item.name)}
              >
                <MaterialCommunityIcons name={item.icon as any} size={18} color={theme.primary} />
                <Text style={styles.categoryText}>{item.name}</Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      {loading ? (
        <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingVertical: 12 }}>
          <SkeletonCard />
          <SkeletonCard />
          <SkeletonCard />
        </ScrollView>
      ) : (
        <FlatList
          data={filteredMatches}
          keyExtractor={(item) => item.id}
          contentContainerStyle={{ paddingBottom: 140 }}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => loadMatches(true)}
              colors={[theme.primary]}
              tintColor={theme.primary}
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
            <EmptyState
              iconName="search-outline"
              title={error ? "Error Loading Matches" : (searchQuery.trim() ? "No Results Found" : "No Matches Found")}
              description={
                error 
                  ? "We couldn't load matches right now." 
                  : (searchQuery.trim() ? `We couldn't find any matches matching "${searchQuery}".` : `No ${activeCategory !== "All" ? activeCategory : ""} matches found.`)
              }
              actionLabel={searchQuery.trim() ? "Clear Search" : "Host a Match"}
              onActionPress={() => searchQuery.trim() ? setSearchQuery("") : router.push("/(tabs)/create")}
            />
          }
          renderItem={({ item }) => (
            <MatchCard
              match={item}
              onPress={() => router.push(`/match/${item.id}` as any)}
              style={{ marginHorizontal: 16 }}
            />
          )}
        />
      )}
    </View>
  );
}const getStyles = (theme: typeof Colors.light, isDark: boolean, gradients: any) => StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.background },
  header: {
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 8,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  title: { fontSize: 24, fontWeight: "800", color: theme.text },
  center: { flex: 1, justifyContent: "center", alignItems: "center" },
  loadingText: { marginTop: 12, color: theme.mutedText, fontSize: 14 },
  
  searchWrapper: {
    paddingHorizontal: 20,
    paddingBottom: 8,
  },
  searchContainer: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: theme.card,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: theme.border,
    paddingHorizontal: 12,
    height: 46,
    shadowColor: isDark ? "#000000" : "#1F2937",
    shadowOpacity: isDark ? 0.08 : 0.02,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  searchContainerFocused: {
    borderColor: theme.primary,
    shadowColor: theme.primary,
    shadowOpacity: 0.12,
    shadowRadius: 8,
    elevation: 3,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    color: theme.text,
    paddingVertical: 8,
  },

  quickActions: { paddingHorizontal: 16, paddingBottom: 16, gap: 10, marginTop: 12 },
  quickCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: theme.card,
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: theme.border,
    gap: 12,
  },
  quickIconBox: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: theme.softGreen,
    alignItems: "center",
    justifyContent: "center",
  },
  quickTitle: { fontSize: 15, fontWeight: "700", color: theme.text },
  quickSubtitle: { fontSize: 12, color: theme.mutedText, marginTop: 2 },

  sliderContainer: {
    marginTop: 4,
    marginBottom: 6,
  },
  categoryRow: { paddingLeft: 20, paddingRight: 40, paddingBottom: 14, gap: 8 },
  categoryChip: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: isDark ? theme.border : "#EBF2EE",
    paddingHorizontal: 14,
    height: 38,
    borderRadius: 20,
  },
  categoryChipActiveGradient: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 14,
    height: 38,
    borderRadius: 20,
  },
  categoryText: { marginLeft: 6, fontSize: 13, fontWeight: "600", color: theme.mutedText },
  categoryTextActive: { color: "#FFFFFF", marginLeft: 6 },

  sectionTitle: {
    marginHorizontal: 20,
    marginTop: 12,
    marginBottom: 12,
    fontSize: 18,
    fontWeight: "800",
    color: theme.text,
  },
  errorText: {
    marginHorizontal: 20,
    marginBottom: 12,
    fontSize: 13,
    color: theme.danger,
    fontWeight: "600",
  },
  
  matchCard: {
    marginHorizontal: 20,
    marginBottom: 12,
    padding: 16,
    borderRadius: 16,
    backgroundColor: theme.card,
    borderWidth: 1,
    borderColor: theme.border,
    flexDirection: "row",
    alignItems: "center",
  },
  matchInfo: { flex: 1 },
  matchHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 6 },
  matchSport: { fontSize: 16, fontWeight: "700", color: theme.primary },
  playersBadge: { flexDirection: "row", alignItems: "center", backgroundColor: theme.softGreen, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 8 },
  playersText: { marginLeft: 4, fontSize: 12, fontWeight: "600", color: theme.primary },
  matchLocation: { fontSize: 13, color: theme.mutedText, marginBottom: 4 },
  matchTime: { fontSize: 13, color: theme.mutedText, marginBottom: 8 },
  levelBadge: { alignSelf: "flex-start", backgroundColor: isDark ? theme.border : "#EBF2EE", paddingHorizontal: 8, paddingVertical: 2, borderRadius: 6 },
  levelText: { fontSize: 11, fontWeight: "600", color: theme.mutedText },

  emptyState: { alignItems: "center", marginTop: 60, paddingHorizontal: 40 },
  emptyText: { marginTop: 16, fontSize: 15, color: theme.mutedText, textAlign: "center" },
  emptyActionRow: { flexDirection: "row", gap: 10, marginTop: 20 },
  retryBtn: { backgroundColor: theme.softGreen, paddingHorizontal: 24, paddingVertical: 12, borderRadius: 12 },
  retryBtnText: { color: theme.primary, fontWeight: "700", fontSize: 14 },
  createBtn: { backgroundColor: theme.primary, paddingHorizontal: 24, paddingVertical: 12, borderRadius: 12 },
  createBtnText: { color: "#FFFFFF", fontWeight: "700", fontSize: 14 },

  // Skeletons
  skeletonCard: {
    backgroundColor: theme.card,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: theme.border,
    padding: 16,
    marginHorizontal: 16,
    marginBottom: 12,
  },
  skeletonHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginBottom: 12,
  },
  skeletonAvatar: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: isDark ? theme.border : "#E2E8F0",
  },
  skeletonTextTitle: {
    width: 100,
    height: 14,
    borderRadius: 4,
    backgroundColor: isDark ? theme.border : "#E2E8F0",
  },
  skeletonTextSubtitle: {
    width: 140,
    height: 10,
    borderRadius: 4,
    backgroundColor: isDark ? theme.border : "#E2E8F0",
  },
  skeletonBadge: {
    width: 50,
    height: 20,
    borderRadius: 8,
    backgroundColor: isDark ? theme.border : "#E2E8F0",
  },
  skeletonDivider: {
    height: 1,
    backgroundColor: isDark ? theme.border : "#F1F5F9",
    marginVertical: 12,
  },
  skeletonMetaRow: {
    width: "65%",
    height: 12,
    borderRadius: 4,
    backgroundColor: isDark ? theme.border : "#E2E8F0",
    marginBottom: 8,
  },
  skeletonMetaRow2: {
    width: "80%",
    height: 12,
    borderRadius: 4,
    backgroundColor: isDark ? theme.border : "#E2E8F0",
    marginBottom: 12,
  },
  skeletonProgress: {
    width: "100%",
    height: 6,
    borderRadius: 3,
    backgroundColor: isDark ? theme.border : "#E2E8F0",
  },
});
