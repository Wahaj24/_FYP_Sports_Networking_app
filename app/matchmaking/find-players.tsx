/**
 * FindPlayersScreen — /matchmaking/find-players
 *
 * AI-powered player recommendations using smart rule-based scoring.
 * Uses services/matchmaking.ts (new engine) — NOT matchmakingService.ts.
 */

import { getRecommendedPlayers } from "@/services/matchmaking";
import { sendPlayerInvite } from "@/services/invites";
import type { RecommendedPlayer, MatchmakingFilters } from "@/types/matchmaking";
import RecommendedPlayerCard from "@/components/RecommendedPlayerCard";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator, FlatList, RefreshControl, ScrollView,
  StyleSheet, Text, TextInput, TouchableOpacity, View,
} from "react-native";
import { useTheme, Colors } from "@/constants/theme";
import { useToast } from "@/hooks/useToast";

const sports = [
  { name: "All", icon: "apps" }, { name: "Football", icon: "soccer" },
  { name: "Cricket", icon: "cricket" }, { name: "Badminton", icon: "badminton" },
  { name: "Tennis", icon: "tennis" }, { name: "Basketball", icon: "basketball" },
];
const skillLevels = ["All", "Beginner", "Intermediate", "Advanced", "Professional"];
const radiusOptions = [
  { label: "Any", value: 0 }, { label: "5 km", value: 5 },
  { label: "10 km", value: 10 }, { label: "20 km", value: 20 },
];

export default function FindPlayersScreen() {
  const router = useRouter();
  const { theme, isDark } = useTheme();
  const styles = getStyles(theme, isDark);
  const { showToast, showErrorToast } = useToast();
  const { match_id } = useLocalSearchParams<{ match_id?: string }>();
  const matchId = Array.isArray(match_id) ? match_id[0] : match_id;

  const [players, setPlayers] = useState<RecommendedPlayer[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [profileComplete, setProfileComplete] = useState(true);
  const [missingFields, setMissingFields] = useState<string[]>([]);
  const [matchContextLabel, setMatchContextLabel] = useState<string | null>(null);
  const [invitingPlayerId, setInvitingPlayerId] = useState<string | null>(null);
  const [invitedPlayerIds, setInvitedPlayerIds] = useState<Set<string>>(new Set());
  const [usedBroadFallback, setUsedBroadFallback] = useState(false);
  const [exactMatchesCount, setExactMatchesCount] = useState(0);

  const [selectedSport, setSelectedSport] = useState("All");
  const [selectedSkill, setSelectedSkill] = useState("All");
  const [selectedRadius, setSelectedRadius] = useState(0);
  const [searchQuery, setSearchQuery] = useState("");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [appliedFilters, setAppliedFilters] = useState<MatchmakingFilters>({
    matchId,
  });

  const loadPlayers = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true); else setLoading(true);
    setError(null);
    try {
      const result = await getRecommendedPlayers(appliedFilters);
      setPlayers(result.players);
      setProfileComplete(result.profileComplete);
      setMissingFields(result.missingFields);
      setUsedBroadFallback(result.usedBroadFallback);
      setExactMatchesCount(result.exactMatchesCount);
      if (result.matchContext) {
        setMatchContextLabel(
          `${result.matchContext.sport} Match · ${result.matchContext.current_players}/${result.matchContext.max_players} players`
        );
      } else {
        setMatchContextLabel(null);
      }
    } catch (err) {
      setPlayers([]);
      setUsedBroadFallback(false);
      setExactMatchesCount(0);
      setError(
        err instanceof Error ? err.message : "Failed to load recommendations"
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [appliedFilters]);

  useEffect(() => { loadPlayers(); }, [loadPlayers]);

  useFocusEffect(
    useCallback(() => {
      loadPlayers();
    }, [loadPlayers])
  );

  const handleApplyFilters = () => {
    setAppliedFilters({
      sport: selectedSport !== "All" ? selectedSport : undefined,
      skillLevel: selectedSkill !== "All" ? selectedSkill : undefined,
      radius: selectedRadius > 0 ? selectedRadius : undefined,
      searchQuery: searchQuery.trim() || undefined,
      matchId,
    });
    setFiltersOpen(false);
  };

  const handleClearFilters = () => {
    setSelectedSport("All"); setSelectedSkill("All");
    setSelectedRadius(0); setSearchQuery("");
    setAppliedFilters({ matchId });
    setFiltersOpen(false);
  };

  const hasActiveFilters = Boolean(
    (appliedFilters.sport && appliedFilters.sport !== "All") ||
    (appliedFilters.skillLevel && appliedFilters.skillLevel !== "All") ||
    (appliedFilters.radius && appliedFilters.radius > 0) ||
    appliedFilters.searchQuery
  );

  const visibleFilterChips = [
    appliedFilters.sport,
    appliedFilters.skillLevel,
    appliedFilters.radius ? `${appliedFilters.radius} km` : null,
  ].filter(Boolean) as string[];
  const activeFilterCount = visibleFilterChips.length;

  const handleInvite = async (playerId: string) => {
    if (!matchId) return;
    setInvitingPlayerId(playerId);
    try {
      await sendPlayerInvite(playerId, matchId);
      setInvitedPlayerIds((prev) => new Set(prev).add(playerId));
      showToast({ type: "success", message: "Invitation sent to player." });
    } catch (err) {
      showErrorToast(err, "Could not send invite");
    } finally { setInvitingPlayerId(null); }
  };

  const handleMessage = (playerId: string) => {
    router.push(`/chat/${playerId}` as any);
  };

  const handleViewProfile = (playerId: string) => {
    const p = players.find((x) => x.player.id === playerId);
    router.push({
      pathname: "/player/[id]",
      params: {
        id: playerId,
        ...(p ? { compatibilityScore: String(p.compatibilityScore), reasons: p.reasons.join(",") } : {}),
      },
    });
  };

  // Profile incomplete state
  if (!loading && !profileComplete) {
    return (
      <View style={styles.container}>
        <View style={styles.header}>
          <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
            <Ionicons name="arrow-back" size={22} color={theme.text} />
          </TouchableOpacity>
          <View style={{ flex: 1 }}>
            <Text style={styles.title}>Find Players</Text>
            <Text style={styles.subtitle}>AI-powered player recommendations</Text>
          </View>
        </View>
        <View style={styles.incompleteWrap}>
          <View style={styles.incompleteIcon}>
            <Ionicons name="person-outline" size={48} color={theme.warning} />
          </View>
          <Text style={styles.incompleteTitle}>Complete Your Profile</Text>
          <Text style={styles.incompleteSub}>
            To find compatible players, we need your {missingFields.map((f) => f.replace("_", " ")).join(", ")}.
          </Text>
          <TouchableOpacity style={styles.completeBtn} onPress={() => router.push("/profile/edit" as any)}>
            <Ionicons name="create-outline" size={18} color="#FFFFFF" />
            <Text style={styles.completeBtnText}>Complete Profile</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={22} color={theme.text} />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>Find Players</Text>
          <Text style={styles.subtitle}>AI-powered player recommendations</Text>
        </View>
        {matchId && (
          <View style={styles.matchBadge}>
            <Ionicons name="trophy" size={12} color="#FFFFFF" />
            <Text style={styles.matchBadgeText}>Match</Text>
          </View>
        )}
      </View>

      {matchId && matchContextLabel && (
        <View style={styles.contextBanner}>
          <Ionicons name="information-circle" size={16} color={isDark ? theme.primaryDark : theme.primary} />
          <Text style={styles.contextText}>Inviting for: {matchContextLabel}</Text>
        </View>
      )}

      <View style={styles.searchFilterRow}>
        <View style={styles.searchBox}>
          <Ionicons name="search-outline" size={18} color={theme.placeholder} />
          <TextInput placeholder="Search by name or city..." placeholderTextColor={theme.placeholder} style={styles.searchInput}
            value={searchQuery} onChangeText={setSearchQuery} onSubmitEditing={handleApplyFilters} returnKeyType="search" />
          {searchQuery.length > 0 && (
            <TouchableOpacity onPress={() => setSearchQuery("")}>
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
            <Text style={styles.filterLabel}>Distance</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.panelChipRow}>
              {radiusOptions.map((opt) => {
                const active = selectedRadius === opt.value;
                return (
                  <TouchableOpacity key={opt.value} style={[styles.chip, styles.radiusChip, active && styles.radiusChipActive]} onPress={() => setSelectedRadius(opt.value)}>
                    <Text style={[styles.chipText, styles.radiusChipText, active && styles.chipTextActive]}>{opt.label}</Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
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
            ? "Finding best matches..."
            : error
            ? error
            : usedBroadFallback
            ? `No exact matches found. Showing ${players.length} closest player${players.length !== 1 ? "s" : ""}.`
            : `${players.length} player${players.length !== 1 ? "s" : ""} found`}
        </Text>
        {loading && <ActivityIndicator color={theme.primary} size="small" />}
      </View>

      {!loading && !error && usedBroadFallback && (
        <View style={styles.fallbackBanner}>
          <Ionicons name="information-circle-outline" size={16} color={isDark ? theme.primaryDark : theme.primary} />
          <Text style={styles.fallbackText}>
            {exactMatchesCount === 0
              ? "No exact sport or skill matches were found for your current filters, so these are the closest compatible players instead."
              : "Showing closest compatible players."}
          </Text>
        </View>
      )}

      {/* Results */}
      <FlatList data={players} keyExtractor={(item) => item.player.id}
        contentContainerStyle={{ paddingBottom: 100 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => loadPlayers(true)} colors={[theme.primary]} tintColor={theme.primary} />}
        renderItem={({ item }) => (
          <RecommendedPlayerCard recommendation={item} matchId={matchId}
            onInvite={handleInvite} onMessage={handleMessage} onViewProfile={handleViewProfile}
            isInviting={invitingPlayerId === item.player.id} invitePending={invitedPlayerIds.has(item.player.id)} />
        )}
        ListEmptyComponent={!loading ? (
          <View style={styles.emptyContainer}>
            <Ionicons name="people-outline" size={48} color={theme.border} />
            <Text style={styles.emptyTitle}>
              {error ? "Could not load players" : hasActiveFilters ? "No exact matches found" : "No matching players found"}
            </Text>
            <Text style={styles.emptySub}>
              {error
                ? "Please retry loading player recommendations."
                : hasActiveFilters
                ? "Try clearing filters or broadening your search."
                : "There are no compatible players available right now."}
            </Text>
            <View style={styles.emptyActions}>
              {hasActiveFilters && (
                <TouchableOpacity style={styles.emptySecondaryBtn} onPress={handleClearFilters}>
                  <Text style={styles.emptySecondaryBtnText}>Clear Filters</Text>
                </TouchableOpacity>
              )}
              <TouchableOpacity style={styles.emptyPrimaryBtn} onPress={() => loadPlayers()}>
                <Text style={styles.emptyPrimaryBtnText}>Retry</Text>
              </TouchableOpacity>
            </View>
          </View>
        ) : null}
      />
    </View>
  );
}

const getStyles = (theme: typeof Colors.light, isDark: boolean) => StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.background },
  header: { flexDirection: "row", alignItems: "center", paddingHorizontal: 16, paddingTop: 14, paddingBottom: 10, gap: 10 },
  backBtn: { width: 36, height: 36, borderRadius: 18, backgroundColor: theme.chip, alignItems: "center", justifyContent: "center" },
  title: { fontSize: 22, fontWeight: "800", color: theme.text },
  subtitle: { fontSize: 12, color: theme.mutedText, marginTop: 2 },
  matchBadge: { flexDirection: "row", alignItems: "center", backgroundColor: theme.primary, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 14, gap: 4 },
  matchBadgeText: { color: "#FFFFFF", fontSize: 11, fontWeight: "800" },
  contextBanner: { flexDirection: "row", alignItems: "center", backgroundColor: theme.softGreen, marginHorizontal: 16, marginBottom: 10, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 10, gap: 8 },
  contextText: { fontSize: 12, fontWeight: "600", color: theme.primary, flex: 1 },
  searchFilterRow: { flexDirection: "row", alignItems: "center", paddingHorizontal: 16, marginBottom: 8, gap: 10 },
  searchBox: { flex: 1, minHeight: 44, flexDirection: "row", alignItems: "center", backgroundColor: theme.input, borderRadius: 12, borderWidth: 1.5, borderColor: theme.border, paddingHorizontal: 12, paddingVertical: 10 },
  searchInput: { flex: 1, marginLeft: 8, fontSize: 14, color: theme.text, padding: 0 },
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
  chip: { flexDirection: "row", alignItems: "center", backgroundColor: theme.softGreen, paddingHorizontal: 12, height: 34, borderRadius: 17, gap: 5 },
  chipActive: { backgroundColor: theme.primary },
  chipText: { fontSize: 12, fontWeight: "600", color: theme.primary },
  chipTextActive: { color: "#FFFFFF" },
  skillChip: { backgroundColor: theme.chip },
  skillChipText: { color: theme.mutedText },
  skillChipActive: { backgroundColor: theme.primary },
  radiusChip: { backgroundColor: theme.chip },
  radiusChipText: { color: theme.mutedText },
  radiusChipActive: { backgroundColor: theme.primaryDark },
  actionRow: { flexDirection: "row", gap: 10 },
  applyBtn: { flex: 2, minHeight: 44, backgroundColor: theme.primary, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  applyBtnText: { color: "#FFFFFF", fontWeight: "700", fontSize: 14 },
  clearBtn: { flex: 1, minHeight: 44, backgroundColor: theme.chip, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  clearBtnText: { color: theme.mutedText, fontWeight: "700", fontSize: 14 },
  statusBar: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 16, paddingBottom: 8 },
  statusText: { fontSize: 13, fontWeight: "500", color: theme.mutedText },
  fallbackBanner: { flexDirection: "row", alignItems: "flex-start", marginHorizontal: 16, marginBottom: 10, paddingHorizontal: 12, paddingVertical: 10, borderRadius: 10, backgroundColor: theme.softGreen, gap: 8 },
  fallbackText: { flex: 1, fontSize: 12, color: theme.primary, lineHeight: 18, fontWeight: "500" },
  emptyContainer: { alignItems: "center", paddingTop: 60 },
  emptyTitle: { fontSize: 16, fontWeight: "700", color: theme.placeholder, marginTop: 12 },
  emptySub: { fontSize: 13, color: theme.mutedText, marginTop: 4, textAlign: "center", paddingHorizontal: 40 },
  emptyActions: { flexDirection: "row", gap: 10, marginTop: 16 },
  emptyPrimaryBtn: { backgroundColor: theme.primary, paddingHorizontal: 18, paddingVertical: 10, borderRadius: 10 },
  emptyPrimaryBtnText: { color: "#FFFFFF", fontWeight: "700", fontSize: 13 },
  emptySecondaryBtn: { backgroundColor: theme.softGreen, paddingHorizontal: 18, paddingVertical: 10, borderRadius: 10 },
  emptySecondaryBtnText: { color: theme.primary, fontWeight: "700", fontSize: 13 },
  incompleteWrap: { flex: 1, justifyContent: "center", alignItems: "center", paddingHorizontal: 40 },
  incompleteIcon: { width: 80, height: 80, borderRadius: 40, backgroundColor: theme.chip, alignItems: "center", justifyContent: "center", marginBottom: 16 },
  incompleteTitle: { fontSize: 20, fontWeight: "800", color: theme.text, textAlign: "center" },
  incompleteSub: { fontSize: 14, color: theme.mutedText, textAlign: "center", marginTop: 8, lineHeight: 20 },
  completeBtn: { flexDirection: "row", alignItems: "center", backgroundColor: theme.primary, paddingHorizontal: 24, paddingVertical: 14, borderRadius: 14, marginTop: 20, gap: 8 },
  completeBtnText: { color: "#FFFFFF", fontSize: 16, fontWeight: "700" },
});
