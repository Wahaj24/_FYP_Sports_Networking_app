/**
 * FindPlayersScreen — /matchmaking/find-players
 *
 * AI-powered player recommendations ranked by match score.
 * Filters: sport, city, skill level.
 * Each card shows match_score and a natural-language explanation.
 */

import {
  getRecommendedPlayers,
  type RecommendedPlayer,
} from "@/services/matchmakingService";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Image,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";

// ─── Filter options ─────────────────────────────────────────────────────────

const sports = [
  { name: "All", icon: "apps" },
  { name: "Football", icon: "soccer" },
  { name: "Cricket", icon: "cricket" },
  { name: "Badminton", icon: "badminton" },
  { name: "Tennis", icon: "tennis" },
  { name: "Basketball", icon: "basketball" },
];

const skillLevels = ["All", "Beginner", "Intermediate", "Advanced", "Professional"];

// ─── Component ──────────────────────────────────────────────────────────────

export default function FindPlayersScreen() {
  const router = useRouter();
  const [players, setPlayers] = useState<RecommendedPlayer[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [aiEnhanced, setAiEnhanced] = useState(false);
  const [aiProvider, setAiProvider] = useState<string | undefined>();

  // Filters
  const [selectedSport, setSelectedSport] = useState("All");
  const [selectedSkill, setSelectedSkill] = useState("All");
  const [cityFilter, setCityFilter] = useState("");

  // Applied filters (what the API actually uses)
  const [appliedFilters, setAppliedFilters] = useState({
    sport: "All",
    skill: "All",
    city: "",
  });

  const loadPlayers = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const result = await getRecommendedPlayers({
        sport: appliedFilters.sport !== "All" ? appliedFilters.sport : undefined,
        city: appliedFilters.city.trim() || undefined,
        skillLevel: appliedFilters.skill !== "All" ? appliedFilters.skill : undefined,
      });
      setPlayers(result.recommendations);
      setAiEnhanced(result.ai_enhanced);
      setAiProvider(result.provider);
    } catch (err: any) {
      setError(err?.message || "Failed to load recommendations");
    } finally {
      setLoading(false);
    }
  }, [appliedFilters]);

  useEffect(() => {
    loadPlayers();
  }, [loadPlayers]);

  const handleApplyFilters = () => {
    setAppliedFilters({
      sport: selectedSport,
      skill: selectedSkill,
      city: cityFilter,
    });
  };

  const handleClearFilters = () => {
    setSelectedSport("All");
    setSelectedSkill("All");
    setCityFilter("");
    setAppliedFilters({
      sport: "All",
      skill: "All",
      city: "",
    });
  };

  // ─── Score color (green → yellow → red) ─────────────────────────────────

  const getScoreColor = (score: number) => {
    if (score >= 75) return "#16A34A";
    if (score >= 50) return "#D97706";
    return "#94A3B8";
  };

  // ─── Render ─────────────────────────────────────────────────────────────

  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={22} color="#0F172A" />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>Find Players</Text>
          <Text style={styles.subtitle}>AI-ranked recommendations</Text>
        </View>
      </View>

      {/* City search */}
      <View style={styles.searchBox}>
        <Ionicons name="location-outline" size={18} color="#64748B" />
        <TextInput
          placeholder="Filter by city..."
          placeholderTextColor="#94A3B8"
          style={styles.searchInput}
          value={cityFilter}
          onChangeText={setCityFilter}
          onSubmitEditing={handleApplyFilters}
          returnKeyType="search"
        />
        {cityFilter.length > 0 && (
          <TouchableOpacity onPress={() => setCityFilter("")}>
            <Ionicons name="close-circle" size={18} color="#94A3B8" />
          </TouchableOpacity>
        )}
      </View>

      {/* Sport chips */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.chipRow}
      >
        {sports.map((item) => {
          const active = selectedSport === item.name;
          return (
            <TouchableOpacity
              key={item.name}
              style={[styles.chip, active && styles.chipActive]}
              onPress={() => setSelectedSport(item.name)}
            >
              <MaterialCommunityIcons
                name={item.icon as any}
                size={16}
                color={active ? "#FFFFFF" : "#16A34A"}
              />
              <Text style={[styles.chipText, active && styles.chipTextActive]}>
                {item.name}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      {/* Skill level chips */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.chipRow}
      >
        {skillLevels.map((level) => {
          const active = selectedSkill === level;
          return (
            <TouchableOpacity
              key={level}
              style={[styles.chip, styles.skillChip, active && styles.skillChipActive]}
              onPress={() => setSelectedSkill(level)}
            >
              <Text style={[styles.chipText, styles.skillChipText, active && styles.chipTextActive]}>
                {level}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      {/* Action Buttons */}
      <View style={styles.actionRow}>
        <TouchableOpacity style={styles.clearBtn} onPress={handleClearFilters}>
          <Text style={styles.clearBtnText}>Clear Filters</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.applyBtn} onPress={handleApplyFilters}>
          <Text style={styles.applyBtnText}>Apply Filters</Text>
        </TouchableOpacity>
      </View>

      {/* Status */}
      <View style={styles.statusBar}>
        <Text style={styles.statusText}>
          {loading
            ? "Finding best matches..."
            : error
            ? error
            : `${players.length} player${players.length !== 1 ? "s" : ""} found`}
        </Text>
        {loading && <ActivityIndicator color="#16A34A" size="small" />}
      </View>

      {/* Results */}
      <FlatList
        data={players}
        keyExtractor={(item) => item.id}
        contentContainerStyle={{ paddingBottom: 100 }}
        renderItem={({ item }) => (
          <View style={styles.card}>
            <View style={styles.cardTop}>
              <Image
                source={{ uri: item.avatar_url || "https://i.pravatar.cc/150?img=12" }}
                style={styles.avatar}
              />
              <View style={styles.cardInfo}>
                <Text style={styles.playerName}>
                  {item.full_name || "Unknown Player"}
                </Text>
                <View style={styles.metaRow}>
                  <Ionicons name="location-outline" size={13} color="#64748B" />
                  <Text style={styles.metaText}>{item.city || "Unknown city"}</Text>
                </View>
                <View style={styles.metaRow}>
                  <Ionicons name="star" size={13} color="#F59E0B" />
                  <Text style={styles.metaText}>
                    {(item.rating ?? 0).toFixed(1)} · {item.total_matches ?? 0} matches
                  </Text>
                </View>
              </View>

              {/* Score badge */}
              <View style={[styles.scoreBadge, { backgroundColor: getScoreColor(item.match_score) + "18" }]}>
                <Text style={[styles.scoreText, { color: getScoreColor(item.match_score) }]}>
                  {item.match_score}%
                </Text>
              </View>
            </View>

            {/* Tags */}
            <View style={styles.tagRow}>
              <View style={styles.sportTag}>
                <Text style={styles.sportTagText}>{item.favorite_sport || "General"}</Text>
              </View>
              <View style={styles.levelTag}>
                <Text style={styles.levelTagText}>{item.skill_level || "Intermediate"}</Text>
              </View>
            </View>

            {/* Explanation */}
            <View style={styles.explanationBox}>
              <Ionicons name={aiEnhanced ? "sparkles" : "sparkles-outline"} size={14} color="#16A34A" />
              <Text style={styles.explanationText}>{item.explanation}</Text>
            </View>

            {/* Action */}
            <TouchableOpacity
              style={styles.chatBtn}
              onPress={() => router.push(`/chat/${item.id}`)}
            >
              <Ionicons name="chatbubble-outline" size={16} color="#FFFFFF" />
              <Text style={styles.chatBtnText}>Start Chat</Text>
            </TouchableOpacity>
          </View>
        )}
        ListEmptyComponent={
          !loading ? (
            <View style={styles.emptyContainer}>
              <Ionicons name="people-outline" size={48} color="#CBD5E1" />
              <Text style={styles.emptyTitle}>No matching players found.</Text>
              <Text style={styles.emptySubtitle}>Try adjusting your filters</Text>
            </View>
          ) : null
        }
      />
    </View>
  );
}

// ─── Styles ─────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#F8FAFC" },

  // Header
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 10,
    gap: 10,
  },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "#F1F5F9",
    alignItems: "center",
    justifyContent: "center",
  },
  title: { fontSize: 22, fontWeight: "800", color: "#0F172A" },
  subtitle: { fontSize: 12, color: "#64748B", marginTop: 2 },
  aiBadge: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#16A34A",
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 14,
    gap: 4,
  },
  aiBadgeText: { color: "#FFFFFF", fontSize: 11, fontWeight: "800" },
  aiBadgeActive: { backgroundColor: "#16A34A" },
  aiBadgeInactive: { backgroundColor: "#64748B" },

  // Search
  searchBox: {
    flexDirection: "row",
    alignItems: "center",
    marginHorizontal: 16,
    marginBottom: 10,
    backgroundColor: "#FFFFFF",
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: "#E2E8F0",
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  searchInput: {
    flex: 1,
    marginLeft: 8,
    fontSize: 14,
    color: "#0F172A",
    padding: 0,
  },

  // Chips
  chipRow: { paddingHorizontal: 16, paddingBottom: 8, gap: 8 },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#ECFDF5",
    paddingHorizontal: 12,
    height: 34,
    borderRadius: 17,
    gap: 5,
  },
  chipActive: { backgroundColor: "#16A34A" },
  chipText: { fontSize: 12, fontWeight: "600", color: "#166534" },
  chipTextActive: { color: "#FFFFFF" },
  skillChip: { backgroundColor: "#EEF2FF" },
  skillChipText: { color: "#3730A3" },
  skillChipActive: { backgroundColor: "#4F46E5" },

  // Status
  statusBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingBottom: 8,
  },
  statusText: { fontSize: 13, fontWeight: "500", color: "#64748B" },

  // Card
  card: {
    backgroundColor: "#FFFFFF",
    marginHorizontal: 16,
    marginBottom: 12,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: "#E5E7EB",
  },
  cardTop: { flexDirection: "row", alignItems: "center" },
  avatar: { width: 52, height: 52, borderRadius: 26 },
  cardInfo: { flex: 1, marginLeft: 12 },
  playerName: { fontSize: 15, fontWeight: "700", color: "#0F172A" },
  metaRow: { flexDirection: "row", alignItems: "center", marginTop: 3, gap: 4 },
  metaText: { fontSize: 12, color: "#64748B" },

  // Score badge
  scoreBadge: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 12,
    alignItems: "center",
  },
  scoreText: { fontSize: 14, fontWeight: "800" },

  // Tags
  tagRow: { flexDirection: "row", flexWrap: "wrap", marginTop: 10, gap: 6 },
  sportTag: {
    backgroundColor: "#DCFCE7",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  sportTagText: { fontSize: 11, fontWeight: "600", color: "#166534" },
  levelTag: {
    backgroundColor: "#E0E7FF",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  levelTagText: { fontSize: 11, fontWeight: "600", color: "#1E40AF" },

  // Explanation
  explanationBox: {
    flexDirection: "row",
    alignItems: "flex-start",
    backgroundColor: "#F0FDF4",
    borderRadius: 10,
    padding: 10,
    marginTop: 10,
    gap: 6,
  },
  explanationText: { flex: 1, fontSize: 12, color: "#15803D", lineHeight: 17 },

  // Action
  chatBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#16A34A",
    borderRadius: 10,
    paddingVertical: 10,
    marginTop: 10,
    gap: 6,
  },
  chatBtnText: { color: "#FFFFFF", fontSize: 13, fontWeight: "700" },

  // Empty
  emptyContainer: { alignItems: "center", paddingTop: 60 },
  emptyTitle: { fontSize: 16, fontWeight: "700", color: "#94A3B8", marginTop: 12 },
  emptySubtitle: { fontSize: 13, color: "#CBD5E1", marginTop: 4 },

  // Action Buttons
  actionRow: {
    flexDirection: "row",
    paddingHorizontal: 16,
    paddingBottom: 12,
    gap: 12,
  },
  applyBtn: {
    flex: 2,
    backgroundColor: "#16A34A",
    paddingVertical: 10,
    borderRadius: 10,
    alignItems: "center",
  },
  applyBtnText: { color: "#FFFFFF", fontWeight: "700", fontSize: 14 },
  clearBtn: {
    flex: 1,
    backgroundColor: "#F1F5F9",
    paddingVertical: 10,
    borderRadius: 10,
    alignItems: "center",
  },
  clearBtnText: { color: "#64748B", fontWeight: "700", fontSize: 14 },
});
