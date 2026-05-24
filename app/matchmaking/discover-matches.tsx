/**
/**
 * DiscoverMatchesScreen — /matchmaking/discover-matches
 *
 * AI-powered match recommendations ranked by match score.
 * Filters: sport, city, skill level, date.
 * Each card shows match_score and a natural-language explanation.
 */

import { getDiscoverableMatches, type MatchRow } from "@/services/matches";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import DateTimePicker from '@react-native-community/datetimepicker';
import { formatYMD } from '@/utils/dates';
import {
  ActivityIndicator,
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

type DiscoverMatchItem = MatchRow & {
  match_score: number;
  explanation: string;
};

function toDiscoverMatchItem(match: MatchRow): DiscoverMatchItem {
  const openSlots = Math.max(0, (match.max_players ?? 0) - (match.current_players ?? 0));
  const score = Math.min(100, 45 + (openSlots > 0 ? 25 : 0) + (match.status === "live" ? 10 : 0));
  const explanation = openSlots > 0
    ? `${openSlots} player slot${openSlots === 1 ? "" : "s"} available`
    : "Match details are ready to view.";

  return {
    ...match,
    match_score: score,
    explanation,
  };
}

// ─── Component ──────────────────────────────────────────────────────────────

export default function DiscoverMatchesScreen() {
  const router = useRouter();
  const { theme, isDark } = useTheme();
  const styles = getStyles(theme, isDark);
  const [matches, setMatches] = useState<DiscoverMatchItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [usedBroadFallback, setUsedBroadFallback] = useState(false);

  // Filters
  const [selectedSport, setSelectedSport] = useState("All");
  const [selectedSkill, setSelectedSkill] = useState("All");
  const [cityFilter, setCityFilter] = useState("");
  const [filtersOpen, setFiltersOpen] = useState(false);

  // Date filter
  const [dateFilter, setDateFilter] = useState<Date | null>(null);
  const [showDatePicker, setShowDatePicker] = useState(false);

  // Applied filters (what the API actually uses)
  const [appliedFilters, setAppliedFilters] = useState({
    sport: "All",
    skill: "All",
    city: "",
    date: null as string | null,
  });

  const loadMatches = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true); else setLoading(true);
    setError(null);

    try {
      const result = await getDiscoverableMatches({
        sport: appliedFilters.sport !== "All" ? appliedFilters.sport : undefined,
        city: appliedFilters.city.trim() || undefined,
        skillLevel: appliedFilters.skill !== "All" ? appliedFilters.skill : undefined,
        date: appliedFilters.date || undefined,
        includeOwnMatches: true,
        limit: 30,
      });
      setMatches(result.matches.map(toDiscoverMatchItem));
      setUsedBroadFallback(result.usedBroadFallback);
    } catch (err: any) {
      setMatches([]);
      setUsedBroadFallback(false);
      if (__DEV__) console.error("[DiscoverMatches] load error:", err);
      setError("Could not load matches. Please try again.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [appliedFilters]);

  useFocusEffect(
    useCallback(() => {
      loadMatches();
    }, [loadMatches])
  );

  const handleApplyFilters = () => {
    let dateStr = null;
    if (dateFilter) {
      // Just keep the date part: YYYY-MM-DD
      dateStr = formatYMD(dateFilter);
    }
    setAppliedFilters({
      sport: selectedSport,
      skill: selectedSkill,
      city: cityFilter,
      date: dateStr,
    });
    setFiltersOpen(false);
  };

  const handleClearFilters = () => {
    setSelectedSport("All");
    setSelectedSkill("All");
    setCityFilter("");
    setDateFilter(null);
    setAppliedFilters({
      sport: "All",
      skill: "All",
      city: "",
      date: null,
    });
    setFiltersOpen(false);
  };

  const hasActiveFilters = Boolean(
    (appliedFilters.sport && appliedFilters.sport !== "All") ||
    (appliedFilters.skill && appliedFilters.skill !== "All") ||
    appliedFilters.city.trim() ||
    appliedFilters.date
  );

  const onDateChange = (event: any, selectedDate?: Date) => {
    setShowDatePicker(false);
    if (selectedDate) {
      setDateFilter(selectedDate);
    }
  };

  const visibleFilterChips = [
    appliedFilters.sport !== "All" ? appliedFilters.sport : null,
    appliedFilters.skill !== "All" ? appliedFilters.skill : null,
    appliedFilters.date,
  ].filter(Boolean) as string[];
  const activeFilterCount = visibleFilterChips.length;

  // ─── Score color ────────────────────────────────────────────────────────

  const getScoreColor = (score: number) => {
    if (score >= 75) return theme.primary;
    if (score >= 50) return "#D97706";
    return theme.placeholder;
  };

  const getStatusLabel = (status: string) => {
    if (status === "upcoming") return "Open";
    if (status === "open") return "Open";
    if (status === "full") return "Full";
    if (status === "live") return "Live";
    return status;
  };

  // ─── Helpers ────────────────────────────────────────────────────────────

  const formatDate = (iso: string) => {
    const d = new Date(iso);
    return d.toLocaleDateString("en-US", {
      weekday: "short",
      month: "short",
      day: "numeric",
    });
  };

  const formatTime = (iso: string) => {
    const d = new Date(iso);
    return d.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" });
  };

  // ─── Render ─────────────────────────────────────────────────────────────

  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={22} color={theme.text} />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>Discover Matches</Text>
          <Text style={styles.subtitle}>Open and upcoming matches</Text>
        </View>
      </View>

      <View style={styles.searchFilterRow}>
        <View style={styles.searchBox}>
          <Ionicons name="location-outline" size={18} color={theme.placeholder} />
          <TextInput
            placeholder="Search by city or venue..."
            placeholderTextColor={theme.placeholder}
            style={styles.searchInput}
            value={cityFilter}
            onChangeText={setCityFilter}
            onSubmitEditing={handleApplyFilters}
            returnKeyType="search"
          />
          {cityFilter.length > 0 && (
            <TouchableOpacity onPress={() => setCityFilter("")}>
              <Ionicons name="close-circle" size={18} color={theme.placeholder} />
            </TouchableOpacity>
          )}
        </View>
        <TouchableOpacity style={[styles.filterBtn, filtersOpen && styles.filterBtnActive]} onPress={() => setFiltersOpen((open) => !open)}>
          <Ionicons name="options-outline" size={18} color={filtersOpen ? "#FFFFFF" : theme.primary} />
          <Text style={[styles.filterBtnText, filtersOpen && styles.filterBtnTextActive]}>Filters</Text>
          {activeFilterCount > 0 && (
            <View style={[styles.filterCount, filtersOpen && styles.filterCountActive]}>
              <Text style={[styles.filterCountText, filtersOpen && styles.filterCountTextActive]}>{activeFilterCount}</Text>
            </View>
          )}
        </TouchableOpacity>
      </View>

      {visibleFilterChips.length > 0 && !filtersOpen && (
        <View style={styles.activeChipRow}>
          {visibleFilterChips.map((chip) => (
            <View key={chip} style={styles.activeChip}>
              <Text style={styles.activeChipText}>{chip}</Text>
            </View>
          ))}
          <TouchableOpacity onPress={handleClearFilters}>
            <Text style={styles.activeClearText}>Clear</Text>
          </TouchableOpacity>
        </View>
      )}

      {filtersOpen && (
        <View style={styles.filterPanel}>
          <View style={styles.filterSection}>
            <Text style={styles.filterLabel}>Sports</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.panelChipRow}>
              {sports.map((item) => {
                const active = selectedSport === item.name;
                return (
                  <TouchableOpacity key={item.name} style={[styles.chip, active && styles.chipActive]} onPress={() => setSelectedSport(item.name)}>
                    <MaterialCommunityIcons name={item.icon as any} size={16} color={active ? "#FFFFFF" : theme.primary} />
                    <Text style={[styles.chipText, active && styles.chipTextActive]}>{item.name}</Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </View>

          <View style={styles.filterSection}>
            <Text style={styles.filterLabel}>Skill level</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.panelChipRow}>
              {skillLevels.map((level) => {
                const active = selectedSkill === level;
                return (
                  <TouchableOpacity key={level} style={[styles.chip, styles.skillChip, active && styles.skillChipActive]} onPress={() => setSelectedSkill(level)}>
                    <Text style={[styles.chipText, styles.skillChipText, active && styles.chipTextActive]}>{level}</Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </View>

          <View style={styles.filterSection}>
            <Text style={styles.filterLabel}>Date</Text>
            <TouchableOpacity style={styles.datePickerBtn} onPress={() => setShowDatePicker(true)}>
              <Ionicons name="calendar-outline" size={16} color={dateFilter ? theme.primary : theme.placeholder} />
              <Text style={[styles.datePickerText, dateFilter && { color: theme.primary, fontWeight: "700" }]}>
                {dateFilter ? dateFilter.toLocaleDateString() : "Any date"}
              </Text>
              {dateFilter && (
                <TouchableOpacity onPress={() => setDateFilter(null)} style={{ marginLeft: "auto" }}>
                  <Ionicons name="close-circle" size={18} color={theme.placeholder} />
                </TouchableOpacity>
              )}
            </TouchableOpacity>
            {showDatePicker && (
              <DateTimePicker
                value={dateFilter || new Date()}
                mode="date"
                display="default"
                onChange={onDateChange}
                themeVariant={isDark ? "dark" : "light"}
              />
            )}
          </View>

          <View style={styles.actionRow}>
            <TouchableOpacity style={styles.clearBtn} onPress={handleClearFilters}>
              <Text style={styles.clearBtnText}>Clear</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.applyBtn} onPress={handleApplyFilters}>
              <Text style={styles.applyBtnText}>Apply Filters</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

      {/* Status */}
      <View style={styles.statusBar}>
        <Text style={styles.statusText}>
          {loading
            ? "Searching for matches..."
            : error
            ? error
            : usedBroadFallback
            ? `No exact matches found. Showing ${matches.length} closest match${matches.length !== 1 ? "es" : ""}.`
            : `${matches.length} match${matches.length !== 1 ? "es" : ""} found`}
        </Text>
        {loading && <ActivityIndicator color={theme.primary} size="small" />}
      </View>

      {!loading && !error && usedBroadFallback && (
        <View style={styles.fallbackBanner}>
          <Ionicons name="information-circle-outline" size={16} color={isDark ? theme.primaryDark : theme.primary} />
          <Text style={styles.fallbackText}>
            No exact sport, city, skill, or date matches were found, so these are the closest available matches instead.
          </Text>
        </View>
      )}

      {/* Results */}
      <FlatList
        data={matches}
        keyExtractor={(item) => item.id}
        contentContainerStyle={{ paddingBottom: 100 }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => loadMatches(true)}
            colors={[theme.primary]}
            tintColor={theme.primary}
          />
        }
        renderItem={({ item }) => (
          <TouchableOpacity
            style={styles.card}
            activeOpacity={0.7}
            onPress={() => router.push(`/match/${item.id}` as any)}
          >
            {/* Top row: sport icon + info + score */}
            <View style={styles.cardTop}>
              <View style={styles.sportIcon}>
                <MaterialCommunityIcons
                  name={(item.sport?.toLowerCase() === "football" ? "soccer" : item.sport?.toLowerCase()) as any || "help-circle"}
                  size={24}
                  color={theme.primary}
                />
              </View>
              <View style={styles.cardInfo}>
                <Text style={styles.matchTitle}>{item.sport} Match</Text>
                <View style={styles.metaRow}>
                  <Ionicons name="location-outline" size={13} color={theme.mutedText} />
                  <Text style={styles.metaText}>{item.location}</Text>
                </View>
                <View style={styles.metaRow}>
                  <Ionicons name="calendar-outline" size={13} color={theme.mutedText} />
                  <Text style={styles.metaText}>
                    {formatDate(item.scheduled_at)} at {formatTime(item.scheduled_at)}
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

            {/* Tags row */}
            <View style={styles.tagRow}>
              <View style={[styles.statusTag, item.status === "live" && styles.statusTagLive]}>
                <Text style={[styles.statusTagText, item.status === "live" && styles.statusTagTextLive]}>
                  {getStatusLabel(item.status)}
                </Text>
              </View>
              <View style={styles.levelTag}>
                <Text style={styles.levelTagText}>{item.level || "Open level"}</Text>
              </View>
              <View style={styles.slotsTag}>
                <Ionicons name="people" size={12} color={isDark ? "#FF9D66" : "#92400E"} />
                <Text style={styles.slotsText}>
                  {item.current_players}/{item.max_players} players
                </Text>
              </View>
              {item.current_players < item.max_players && (
                <View style={styles.openTag}>
                  <Text style={styles.openTagText}>
                    {item.max_players - item.current_players} slot{item.max_players - item.current_players > 1 ? "s" : ""} open
                  </Text>
                </View>
              )}
            </View>

            {/* Explanation */}
            <View style={styles.explanationBox}>
              <Ionicons name="sparkles-outline" size={14} color={theme.primary} />
              <Text style={styles.explanationText}>{item.explanation}</Text>
            </View>

            {/* CTA */}
            <View style={styles.ctaRow}>
              <Text style={styles.ctaText}>View Match</Text>
              <Ionicons name="chevron-forward" size={16} color={theme.primary} />
            </View>
          </TouchableOpacity>
        )}
        ListEmptyComponent={
          !loading ? (
            <View style={styles.emptyContainer}>
              <Ionicons name="calendar-outline" size={48} color={theme.border} />
              <Text style={styles.emptyTitle}>
                {error ? "Could not load matches" : hasActiveFilters ? "No exact matches found." : "No matching matches found."}
              </Text>
              <Text style={styles.emptySubtitle}>
                {error
                  ? "Please retry loading discover matches."
                  : hasActiveFilters
                  ? "Try clearing filters or broadening your search."
                  : "There are no joinable matches available right now."}
              </Text>
              <View style={styles.emptyActions}>
                {hasActiveFilters && (
                  <TouchableOpacity style={styles.emptySecondaryBtn} onPress={handleClearFilters}>
                    <Text style={styles.emptySecondaryBtnText}>Clear Filters</Text>
                  </TouchableOpacity>
                )}
                <TouchableOpacity style={styles.emptyPrimaryBtn} onPress={() => loadMatches()}>
                  <Text style={styles.emptyPrimaryBtnText}>Retry</Text>
                </TouchableOpacity>
              </View>
            </View>
          ) : null
        }
      />
    </View>
  );
}

// ─── Styles ─────────────────────────────────────────────────────────────────

const getStyles = (theme: typeof Colors.light, isDark: boolean) => StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.background },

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
    backgroundColor: theme.chip,
    alignItems: "center",
    justifyContent: "center",
  },
  title: { fontSize: 22, fontWeight: "800", color: theme.text },
  subtitle: { fontSize: 12, color: theme.mutedText, marginTop: 2 },
  aiBadge: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: theme.primary,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 14,
    gap: 4,
  },
  aiBadgeText: { color: "#FFFFFF", fontSize: 11, fontWeight: "800" },
  aiBadgeActive: { backgroundColor: theme.primary },
  aiBadgeInactive: { backgroundColor: theme.mutedText },

  searchFilterRow: { flexDirection: "row", alignItems: "center", paddingHorizontal: 16, marginBottom: 8, gap: 10 },
  searchBox: {
    flex: 1,
    minHeight: 44,
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: theme.input,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: theme.border,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  searchInput: {
    flex: 1,
    marginLeft: 8,
    fontSize: 14,
    color: theme.text,
    padding: 0,
  },
  filterBtn: { minHeight: 44, flexDirection: "row", alignItems: "center", justifyContent: "center", backgroundColor: theme.softGreen, borderWidth: 1, borderColor: theme.border, paddingHorizontal: 12, borderRadius: 12, gap: 6 },
  filterBtnActive: { backgroundColor: theme.primary, borderColor: theme.primary },
  filterBtnText: { color: theme.primary, fontSize: 13, fontWeight: "800" },
  filterBtnTextActive: { color: "#FFFFFF" },
  filterCount: { minWidth: 18, height: 18, borderRadius: 9, backgroundColor: theme.primary, alignItems: "center", justifyContent: "center", paddingHorizontal: 5 },
  filterCountActive: { backgroundColor: "#FFFFFF" },
  filterCountText: { color: "#FFFFFF", fontSize: 10, fontWeight: "900" },
  filterCountTextActive: { color: theme.primary },
  activeChipRow: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", paddingHorizontal: 16, marginBottom: 8, gap: 6 },
  activeChip: { backgroundColor: theme.softGreen, paddingHorizontal: 9, paddingVertical: 5, borderRadius: 999 },
  activeChipText: { color: theme.primary, fontSize: 11, fontWeight: "800" },
  activeClearText: { color: theme.mutedText, fontSize: 12, fontWeight: "800", paddingHorizontal: 4, paddingVertical: 5 },
  filterPanel: { marginHorizontal: 16, marginBottom: 10, padding: 12, backgroundColor: theme.card, borderRadius: 16, borderWidth: 1, borderColor: theme.border },
  filterSection: { marginBottom: 12 },
  filterLabel: { marginBottom: 8, color: theme.text, fontSize: 12, fontWeight: "900", textTransform: "uppercase" },
  panelChipRow: { gap: 8, paddingRight: 4 },

  // Chips
  chip: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: theme.softGreen,
    paddingHorizontal: 12,
    height: 34,
    borderRadius: 17,
    gap: 5,
  },
  chipActive: { backgroundColor: theme.primary },
  chipText: { fontSize: 12, fontWeight: "600", color: theme.primary },
  chipTextActive: { color: "#FFFFFF" },
  skillChip: { backgroundColor: theme.chip },
  skillChipText: { color: theme.mutedText },
  skillChipActive: { backgroundColor: theme.primary },

  // Status
  statusBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingBottom: 8,
  },
  statusText: { fontSize: 13, fontWeight: "500", color: theme.mutedText },
  fallbackBanner: {
    flexDirection: "row",
    alignItems: "flex-start",
    marginHorizontal: 16,
    marginBottom: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: theme.softGreen,
    gap: 8,
  },
  fallbackText: { flex: 1, fontSize: 12, color: theme.primary, lineHeight: 18, fontWeight: "500" },

  // Card
  card: {
    backgroundColor: theme.card,
    marginHorizontal: 16,
    marginBottom: 12,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: theme.border,
  },
  cardTop: { flexDirection: "row", alignItems: "center" },
  sportIcon: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: theme.softGreen,
    alignItems: "center",
    justifyContent: "center",
  },
  cardInfo: { flex: 1, marginLeft: 12 },
  matchTitle: { fontSize: 15, fontWeight: "700", color: theme.text },
  metaRow: { flexDirection: "row", alignItems: "center", marginTop: 3, gap: 4 },
  metaText: { fontSize: 12, color: theme.mutedText },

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
  statusTag: {
    backgroundColor: theme.softGreen,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  statusTagLive: { backgroundColor: theme.danger + "22" },
  statusTagText: { fontSize: 11, fontWeight: "700", color: theme.primary },
  statusTagTextLive: { color: theme.danger },
  levelTag: {
    backgroundColor: theme.chip,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  levelTagText: { fontSize: 11, fontWeight: "600", color: theme.mutedText },
  slotsTag: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: theme.warning + "22",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
    gap: 4,
  },
  slotsText: { fontSize: 11, fontWeight: "600", color: isDark ? theme.warning : "#D97706" },
  openTag: {
    backgroundColor: theme.softGreen,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  openTagText: { fontSize: 11, fontWeight: "600", color: theme.primary },

  // Explanation
  explanationBox: {
    flexDirection: "row",
    alignItems: "flex-start",
    backgroundColor: theme.softGreen,
    borderRadius: 10,
    padding: 10,
    marginTop: 10,
    gap: 6,
  },
  explanationText: { flex: 1, fontSize: 12, color: theme.primary, lineHeight: 17 },

  // CTA
  ctaRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "flex-end",
    marginTop: 10,
    gap: 4,
  },
  ctaText: { fontSize: 13, fontWeight: "700", color: theme.primary },

  // Empty
  emptyContainer: { alignItems: "center", paddingTop: 60 },
  emptyTitle: { fontSize: 16, fontWeight: "700", color: theme.placeholder, marginTop: 12 },
  emptySubtitle: { fontSize: 13, color: theme.mutedText, marginTop: 4, textAlign: "center", paddingHorizontal: 40 },
  emptyActions: { flexDirection: "row", gap: 10, marginTop: 16 },
  emptyPrimaryBtn: { backgroundColor: theme.primary, paddingHorizontal: 18, paddingVertical: 10, borderRadius: 10 },
  emptyPrimaryBtnText: { color: "#FFFFFF", fontWeight: "700", fontSize: 13 },
  emptySecondaryBtn: { backgroundColor: theme.softGreen, paddingHorizontal: 18, paddingVertical: 10, borderRadius: 10 },
  emptySecondaryBtnText: { color: theme.primary, fontWeight: "700", fontSize: 13 },

  // Action Buttons
  actionRow: {
    flexDirection: "row",
    gap: 10,
  },
  applyBtn: {
    flex: 2,
    minHeight: 44,
    backgroundColor: theme.primary,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  applyBtnText: { color: "#FFFFFF", fontWeight: "700", fontSize: 14 },
  clearBtn: {
    flex: 1,
    minHeight: 44,
    backgroundColor: theme.chip,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  clearBtnText: { color: theme.mutedText, fontWeight: "700", fontSize: 14 },

  // Date picker
  datePickerBtn: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: theme.input,
    paddingHorizontal: 12,
    minHeight: 44,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: theme.border,
    gap: 8,
  },
  datePickerText: { fontSize: 14, color: theme.placeholder },
});
