import { getUpcomingMatches, type MatchRow } from "@/services/matches";
import { getDiscoverProfilesWithScores } from "@/services/profiles";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, Alert, FlatList, Image, ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";

const categories = [
  { name: "All", icon: "apps" },
  { name: "Football", icon: "soccer" },
  { name: "Cricket", icon: "cricket" },
  { name: "Badminton", icon: "badminton" },
  { name: "Tennis", icon: "tennis" },
  { name: "Basketball", icon: "basketball" },
];

type DiscoverProfile = {
  id: string;
  full_name: string | null;
  city: string | null;
  favorite_sport: string | null;
  skill_level: string | null;
  rating: number | null;
  total_matches: number | null;
  avatar_url: string | null;
  compatibility: number;
};

export default function Discover() {
  const router = useRouter();
  const [activeCategory, setActiveCategory] = useState("All");
  const [profiles, setProfiles] = useState<DiscoverProfile[]>([]);
  const [matches, setMatches] = useState<MatchRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      const [{ data, error }, { data: matchData }] = await Promise.all([
        getDiscoverProfilesWithScores(activeCategory),
        getUpcomingMatches(20),
      ]);
      setLoading(false);

      if (error) {
        Alert.alert("Failed to load players", error.message);
        return;
      }

      setProfiles((data as DiscoverProfile[]) ?? []);
      setMatches((matchData as MatchRow[]) ?? []);
    };

    load();
  }, [activeCategory]);

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>Discover</Text>
        <Ionicons name="sparkles-outline" size={22} color="#16A34A" />
      </View>

      <View style={styles.statusContainer}>
        <Text style={styles.countText}>
          {loading ? "Loading recommendations..." : `${profiles.length} players and ${matches.length} matches found`}
        </Text>
        {loading && <ActivityIndicator color="#16A34A" size="small" />}
      </View>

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

      <FlatList
        data={profiles}
        keyExtractor={(item) => item.id}
        contentContainerStyle={{ paddingBottom: 120 }}
        ListHeaderComponent={
          <View>
            <Text style={styles.sectionTitle}>Available Matches</Text>
            {matches.length === 0 ? (
              <Text style={styles.emptyText}>No open matches yet. Create one from the Create tab.</Text>
            ) : (
              matches.map((match) => (
                <TouchableOpacity
                  key={match.id}
                  style={styles.matchCard}
                  onPress={() => router.push(`/match/${match.id}` as any)}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={styles.matchTitle}>{match.sport} Match</Text>
                    <Text style={styles.matchMeta}>{match.level || "Open level"} at {match.location}</Text>
                    <Text style={styles.matchMeta}>
                      {new Date(match.scheduled_at).toLocaleString()} | {match.current_players}/{match.max_players} players
                    </Text>
                  </View>
                  <Ionicons name="chevron-forward" size={20} color="#94A3B8" />
                </TouchableOpacity>
              ))
            )}
            <Text style={styles.sectionTitle}>AI-Inspired Player Matches</Text>
          </View>
        }
        renderItem={({ item }) => (
          <View style={styles.card}>
            <Image source={{ uri: item.avatar_url || "https://i.pravatar.cc/150?img=12" }} style={styles.avatar} />
            <View style={styles.info}>
              <Text style={styles.name}>{item.full_name || "Unknown Player"}</Text>
              <Text style={styles.compatibility}>{item.compatibility}% compatible</Text>
              <View style={styles.row}>
                <Ionicons name="location-outline" size={14} color="#64748B" />
                <Text style={styles.location}>{item.city || "Unknown city"}</Text>
              </View>
              <View style={styles.row}>
                <Ionicons name="star" size={14} color="#F59E0B" />
                <Text style={styles.rating}>{(item.rating ?? 4.5).toFixed(1)} | {item.total_matches ?? 0} matches</Text>
              </View>
              <View style={styles.tagRow}>
                <View style={styles.tag}><Text style={styles.tagText}>{item.favorite_sport || "General"}</Text></View>
                <View style={styles.levelTag}><Text style={styles.levelText}>{item.skill_level || "Intermediate"}</Text></View>
              </View>
              <TouchableOpacity
                style={styles.inviteBtn}
                onPress={() => router.push(`/chat/${item.id}`)}
              >
                <Text style={styles.inviteText}>Start Chat</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#F8FAFC" },
  header: {
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 12,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  title: { fontSize: 24, fontWeight: "800", color: "#0F172A" },
  statusContainer: {
    paddingHorizontal: 20,
    paddingBottom: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  countText: { color: "#64748B", fontSize: 13, fontWeight: "500" },
  categoryRow: { paddingHorizontal: 20, paddingBottom: 14, gap: 8 },
  categoryChip: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#ECFDF5",
    paddingHorizontal: 14,
    height: 38,
    borderRadius: 20,
  },
  categoryChipActive: { backgroundColor: "#16A34A" },
  categoryText: { marginLeft: 6, fontSize: 13, fontWeight: "600", color: "#166534" },
  categoryTextActive: { color: "#FFFFFF" },
  sectionTitle: {
    marginHorizontal: 20,
    marginTop: 10,
    marginBottom: 10,
    fontSize: 16,
    fontWeight: "800",
    color: "#0F172A",
  },
  emptyText: { marginHorizontal: 20, marginBottom: 12, color: "#64748B" },
  matchCard: {
    marginHorizontal: 20,
    marginBottom: 10,
    padding: 14,
    borderRadius: 14,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E5E7EB",
    flexDirection: "row",
    alignItems: "center",
  },
  matchTitle: { fontSize: 15, fontWeight: "800", color: "#0F172A" },
  matchMeta: { color: "#64748B", fontSize: 12, marginTop: 3 },
  card: {
    backgroundColor: "#FFFFFF",
    marginHorizontal: 20,
    marginBottom: 14,
    padding: 16,
    borderRadius: 16,
    flexDirection: "row",
    borderWidth: 1,
    borderColor: "#E5E7EB",
  },
  avatar: { width: 60, height: 60, borderRadius: 30 },
  info: { flex: 1, marginLeft: 12 },
  name: { fontSize: 15, fontWeight: "700", color: "#0F172A", marginBottom: 4 },
  compatibility: {
    alignSelf: "flex-start",
    backgroundColor: "#ECFDF5",
    color: "#15803D",
    fontSize: 11,
    fontWeight: "800",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
    marginBottom: 5,
  },
  row: { flexDirection: "row", alignItems: "center", marginTop: 3 },
  location: { marginLeft: 4, fontSize: 12, color: "#64748B" },
  rating: { marginLeft: 4, fontSize: 12, color: "#64748B" },
  tagRow: { flexDirection: "row", flexWrap: "wrap", marginTop: 8, gap: 6 },
  tag: { backgroundColor: "#DCFCE7", paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12 },
  tagText: { fontSize: 11, fontWeight: "600", color: "#166534" },
  levelTag: { backgroundColor: "#E0E7FF", paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12 },
  levelText: { fontSize: 11, fontWeight: "600", color: "#1E40AF" },
  inviteBtn: {
    marginTop: 10,
    backgroundColor: "#16A34A",
    paddingVertical: 10,
    borderRadius: 10,
    alignItems: "center",
  },
  inviteText: { color: "#FFFFFF", fontSize: 13, fontWeight: "700" },
});
