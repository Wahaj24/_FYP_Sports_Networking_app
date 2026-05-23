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
  ActivityIndicator, Alert, FlatList, RefreshControl, ScrollView,
  StyleSheet, Text, TextInput, TouchableOpacity, View,
} from "react-native";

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
      Alert.alert("Invited!", "Invitation sent to player.");
    } catch (err) {
      Alert.alert(
        "Invite Failed",
        err instanceof Error ? err.message : "Could not send invite"
      );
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
      <View style={s.container}>
        <View style={s.header}>
          <TouchableOpacity onPress={() => router.back()} style={s.backBtn}>
            <Ionicons name="arrow-back" size={22} color="#0F172A" />
          </TouchableOpacity>
          <View style={{ flex: 1 }}>
            <Text style={s.title}>Find Players</Text>
            <Text style={s.subtitle}>AI-powered player recommendations</Text>
          </View>
        </View>
        <View style={s.incompleteWrap}>
          <View style={s.incompleteIcon}>
            <Ionicons name="person-outline" size={48} color="#D97706" />
          </View>
          <Text style={s.incompleteTitle}>Complete Your Profile</Text>
          <Text style={s.incompleteSub}>
            To find compatible players, we need your {missingFields.map((f) => f.replace("_", " ")).join(", ")}.
          </Text>
          <TouchableOpacity style={s.completeBtn} onPress={() => router.push("/profile/edit" as any)}>
            <Ionicons name="create-outline" size={18} color="#FFFFFF" />
            <Text style={s.completeBtnText}>Complete Profile</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  return (
    <View style={s.container}>
      {/* Header */}
      <View style={s.header}>
        <TouchableOpacity onPress={() => router.back()} style={s.backBtn}>
          <Ionicons name="arrow-back" size={22} color="#0F172A" />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={s.title}>Find Players</Text>
          <Text style={s.subtitle}>AI-powered player recommendations</Text>
        </View>
        {matchId && (
          <View style={s.matchBadge}>
            <Ionicons name="trophy" size={12} color="#FFFFFF" />
            <Text style={s.matchBadgeText}>Match</Text>
          </View>
        )}
      </View>

      {matchId && matchContextLabel && (
        <View style={s.contextBanner}>
          <Ionicons name="information-circle" size={16} color="#166534" />
          <Text style={s.contextText}>Inviting for: {matchContextLabel}</Text>
        </View>
      )}

      <View style={s.searchFilterRow}>
        <View style={s.searchBox}>
          <Ionicons name="search-outline" size={18} color="#64748B" />
          <TextInput placeholder="Search by name or city..." placeholderTextColor="#94A3B8" style={s.searchInput}
            value={searchQuery} onChangeText={setSearchQuery} onSubmitEditing={handleApplyFilters} returnKeyType="search" />
          {searchQuery.length > 0 && (
            <TouchableOpacity onPress={() => setSearchQuery("")}>
              <Ionicons name="close-circle" size={18} color="#94A3B8" />
            </TouchableOpacity>
          )}
        </View>
        <TouchableOpacity style={[s.filterBtn, filtersOpen && s.filterBtnActive]} onPress={() => setFiltersOpen((open) => !open)}>
          <Ionicons name="options-outline" size={18} color={filtersOpen ? "#FFFFFF" : "#16A34A"} />
          <Text style={[s.filterBtnText, filtersOpen && s.filterBtnTextActive]}>Filters</Text>
          {activeFilterCount > 0 && (
            <View style={[s.filterCount, filtersOpen && s.filterCountActive]}>
              <Text style={[s.filterCountText, filtersOpen && s.filterCountTextActive]}>{activeFilterCount}</Text>
            </View>
          )}
        </TouchableOpacity>
      </View>

      {visibleFilterChips.length > 0 && !filtersOpen && (
        <View style={s.activeChipRow}>
          {visibleFilterChips.map((chip) => (
            <View key={chip} style={s.activeChip}>
              <Text style={s.activeChipText}>{chip}</Text>
            </View>
          ))}
          <TouchableOpacity onPress={handleClearFilters}>
            <Text style={s.activeClearText}>Clear</Text>
          </TouchableOpacity>
        </View>
      )}

      {filtersOpen && (
        <View style={s.filterPanel}>
          <View style={s.filterSection}>
            <Text style={s.filterLabel}>Sports</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.panelChipRow}>
              {sports.map((item) => {
                const active = selectedSport === item.name;
                return (
                  <TouchableOpacity key={item.name} style={[s.chip, active && s.chipActive]} onPress={() => setSelectedSport(item.name)}>
                    <MaterialCommunityIcons name={item.icon as any} size={16} color={active ? "#FFFFFF" : "#16A34A"} />
                    <Text style={[s.chipText, active && s.chipTextActive]}>{item.name}</Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </View>

          <View style={s.filterSection}>
            <Text style={s.filterLabel}>Skill level</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.panelChipRow}>
              {skillLevels.map((level) => {
                const active = selectedSkill === level;
                return (
                  <TouchableOpacity key={level} style={[s.chip, s.skillChip, active && s.skillChipActive]} onPress={() => setSelectedSkill(level)}>
                    <Text style={[s.chipText, s.skillChipText, active && s.chipTextActive]}>{level}</Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </View>

          <View style={s.filterSection}>
            <Text style={s.filterLabel}>Distance</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.panelChipRow}>
              {radiusOptions.map((opt) => {
                const active = selectedRadius === opt.value;
                return (
                  <TouchableOpacity key={opt.value} style={[s.chip, s.radiusChip, active && s.radiusChipActive]} onPress={() => setSelectedRadius(opt.value)}>
                    <Text style={[s.chipText, s.radiusChipText, active && s.chipTextActive]}>{opt.label}</Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </View>

          <View style={s.actionRow}>
            <TouchableOpacity style={s.clearBtn} onPress={handleClearFilters}>
              <Text style={s.clearBtnText}>Clear</Text>
            </TouchableOpacity>
            <TouchableOpacity style={s.applyBtn} onPress={handleApplyFilters}>
              <Text style={s.applyBtnText}>Apply Filters</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

      {/* Status */}
      <View style={s.statusBar}>
        <Text style={s.statusText}>
          {loading
            ? "Finding best matches..."
            : error
            ? error
            : usedBroadFallback
            ? `No exact matches found. Showing ${players.length} closest player${players.length !== 1 ? "s" : ""}.`
            : `${players.length} player${players.length !== 1 ? "s" : ""} found`}
        </Text>
        {loading && <ActivityIndicator color="#16A34A" size="small" />}
      </View>

      {!loading && !error && usedBroadFallback && (
        <View style={s.fallbackBanner}>
          <Ionicons name="information-circle-outline" size={16} color="#166534" />
          <Text style={s.fallbackText}>
            {exactMatchesCount === 0
              ? "No exact sport or skill matches were found for your current filters, so these are the closest compatible players instead."
              : "Showing closest compatible players."}
          </Text>
        </View>
      )}

      {/* Results */}
      <FlatList data={players} keyExtractor={(item) => item.player.id}
        contentContainerStyle={{ paddingBottom: 100 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => loadPlayers(true)} colors={["#16A34A"]} tintColor="#16A34A" />}
        renderItem={({ item }) => (
          <RecommendedPlayerCard recommendation={item} matchId={matchId}
            onInvite={handleInvite} onMessage={handleMessage} onViewProfile={handleViewProfile}
            isInviting={invitingPlayerId === item.player.id} invitePending={invitedPlayerIds.has(item.player.id)} />
        )}
        ListEmptyComponent={!loading ? (
          <View style={s.emptyContainer}>
            <Ionicons name="people-outline" size={48} color="#CBD5E1" />
            <Text style={s.emptyTitle}>
              {error ? "Could not load players" : hasActiveFilters ? "No exact matches found" : "No matching players found"}
            </Text>
            <Text style={s.emptySub}>
              {error
                ? "Please retry loading player recommendations."
                : hasActiveFilters
                ? "Try clearing filters or broadening your search."
                : "There are no compatible players available right now."}
            </Text>
            <View style={s.emptyActions}>
              {hasActiveFilters && (
                <TouchableOpacity style={s.emptySecondaryBtn} onPress={handleClearFilters}>
                  <Text style={s.emptySecondaryBtnText}>Clear Filters</Text>
                </TouchableOpacity>
              )}
              <TouchableOpacity style={s.emptyPrimaryBtn} onPress={() => loadPlayers()}>
                <Text style={s.emptyPrimaryBtnText}>Retry</Text>
              </TouchableOpacity>
            </View>
          </View>
        ) : null}
      />
    </View>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#F8FAFC" },
  header: { flexDirection: "row", alignItems: "center", paddingHorizontal: 16, paddingTop: 14, paddingBottom: 10, gap: 10 },
  backBtn: { width: 36, height: 36, borderRadius: 18, backgroundColor: "#F1F5F9", alignItems: "center", justifyContent: "center" },
  title: { fontSize: 22, fontWeight: "800", color: "#0F172A" },
  subtitle: { fontSize: 12, color: "#64748B", marginTop: 2 },
  matchBadge: { flexDirection: "row", alignItems: "center", backgroundColor: "#16A34A", paddingHorizontal: 10, paddingVertical: 5, borderRadius: 14, gap: 4 },
  matchBadgeText: { color: "#FFFFFF", fontSize: 11, fontWeight: "800" },
  contextBanner: { flexDirection: "row", alignItems: "center", backgroundColor: "#DCFCE7", marginHorizontal: 16, marginBottom: 10, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 10, gap: 8 },
  contextText: { fontSize: 12, fontWeight: "600", color: "#166534", flex: 1 },
  searchFilterRow: { flexDirection: "row", alignItems: "center", paddingHorizontal: 16, marginBottom: 8, gap: 10 },
  searchBox: { flex: 1, minHeight: 44, flexDirection: "row", alignItems: "center", backgroundColor: "#FFFFFF", borderRadius: 12, borderWidth: 1.5, borderColor: "#E2E8F0", paddingHorizontal: 12, paddingVertical: 10 },
  searchInput: { flex: 1, marginLeft: 8, fontSize: 14, color: "#0F172A", padding: 0 },
  filterBtn: { minHeight: 44, flexDirection: "row", alignItems: "center", justifyContent: "center", backgroundColor: "#ECFDF5", borderWidth: 1, borderColor: "#BBF7D0", paddingHorizontal: 12, borderRadius: 12, gap: 6 },
  filterBtnActive: { backgroundColor: "#16A34A", borderColor: "#16A34A" },
  filterBtnText: { color: "#16A34A", fontSize: 13, fontWeight: "800" },
  filterBtnTextActive: { color: "#FFFFFF" },
  filterCount: { minWidth: 18, height: 18, borderRadius: 9, backgroundColor: "#16A34A", alignItems: "center", justifyContent: "center", paddingHorizontal: 5 },
  filterCountActive: { backgroundColor: "#FFFFFF" },
  filterCountText: { color: "#FFFFFF", fontSize: 10, fontWeight: "900" },
  filterCountTextActive: { color: "#16A34A" },
  activeChipRow: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", paddingHorizontal: 16, marginBottom: 8, gap: 6 },
  activeChip: { backgroundColor: "#E0F2FE", paddingHorizontal: 9, paddingVertical: 5, borderRadius: 999 },
  activeChipText: { color: "#0369A1", fontSize: 11, fontWeight: "800" },
  activeClearText: { color: "#64748B", fontSize: 12, fontWeight: "800", paddingHorizontal: 4, paddingVertical: 5 },
  filterPanel: { marginHorizontal: 16, marginBottom: 10, padding: 12, backgroundColor: "#FFFFFF", borderRadius: 16, borderWidth: 1, borderColor: "#E2E8F0" },
  filterSection: { marginBottom: 12 },
  filterLabel: { marginBottom: 8, color: "#334155", fontSize: 12, fontWeight: "900", textTransform: "uppercase" },
  panelChipRow: { gap: 8, paddingRight: 4 },
  chip: { flexDirection: "row", alignItems: "center", backgroundColor: "#ECFDF5", paddingHorizontal: 12, height: 34, borderRadius: 17, gap: 5 },
  chipActive: { backgroundColor: "#16A34A" },
  chipText: { fontSize: 12, fontWeight: "600", color: "#166534" },
  chipTextActive: { color: "#FFFFFF" },
  skillChip: { backgroundColor: "#EEF2FF" },
  skillChipText: { color: "#3730A3" },
  skillChipActive: { backgroundColor: "#4F46E5" },
  radiusChip: { backgroundColor: "#FFF7ED" },
  radiusChipText: { color: "#9A3412" },
  radiusChipActive: { backgroundColor: "#EA580C" },
  actionRow: { flexDirection: "row", gap: 10 },
  applyBtn: { flex: 2, minHeight: 44, backgroundColor: "#16A34A", borderRadius: 12, alignItems: "center", justifyContent: "center" },
  applyBtnText: { color: "#FFFFFF", fontWeight: "700", fontSize: 14 },
  clearBtn: { flex: 1, minHeight: 44, backgroundColor: "#F1F5F9", borderRadius: 12, alignItems: "center", justifyContent: "center" },
  clearBtnText: { color: "#64748B", fontWeight: "700", fontSize: 14 },
  statusBar: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 16, paddingBottom: 8 },
  statusText: { fontSize: 13, fontWeight: "500", color: "#64748B" },
  fallbackBanner: { flexDirection: "row", alignItems: "flex-start", marginHorizontal: 16, marginBottom: 10, paddingHorizontal: 12, paddingVertical: 10, borderRadius: 10, backgroundColor: "#DCFCE7", gap: 8 },
  fallbackText: { flex: 1, fontSize: 12, color: "#166534", lineHeight: 18, fontWeight: "500" },
  emptyContainer: { alignItems: "center", paddingTop: 60 },
  emptyTitle: { fontSize: 16, fontWeight: "700", color: "#94A3B8", marginTop: 12 },
  emptySub: { fontSize: 13, color: "#CBD5E1", marginTop: 4, textAlign: "center", paddingHorizontal: 40 },
  emptyActions: { flexDirection: "row", gap: 10, marginTop: 16 },
  emptyPrimaryBtn: { backgroundColor: "#16A34A", paddingHorizontal: 18, paddingVertical: 10, borderRadius: 10 },
  emptyPrimaryBtnText: { color: "#FFFFFF", fontWeight: "700", fontSize: 13 },
  emptySecondaryBtn: { backgroundColor: "#ECFDF5", paddingHorizontal: 18, paddingVertical: 10, borderRadius: 10 },
  emptySecondaryBtnText: { color: "#16A34A", fontWeight: "700", fontSize: 13 },
  incompleteWrap: { flex: 1, justifyContent: "center", alignItems: "center", paddingHorizontal: 40 },
  incompleteIcon: { width: 80, height: 80, borderRadius: 40, backgroundColor: "#FEF3C7", alignItems: "center", justifyContent: "center", marginBottom: 16 },
  incompleteTitle: { fontSize: 20, fontWeight: "800", color: "#0F172A", textAlign: "center" },
  incompleteSub: { fontSize: 14, color: "#64748B", textAlign: "center", marginTop: 8, lineHeight: 20 },
  completeBtn: { flexDirection: "row", alignItems: "center", backgroundColor: "#16A34A", paddingHorizontal: 24, paddingVertical: 14, borderRadius: 14, marginTop: 20, gap: 8 },
  completeBtnText: { color: "#FFFFFF", fontSize: 16, fontWeight: "700" },
});
