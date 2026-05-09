// app/(tabs)/discover.tsx
import { getDiscoverProfiles } from "@/services/profiles";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Image,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View
} from "react-native";

/* ===== Categories ===== */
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
};

export default function Discover() {
  const [activeCategory, setActiveCategory] = useState("All");
  const [profiles, setProfiles] = useState<DiscoverProfile[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const loadProfiles = async () => {
      setLoading(true);
      const { data, error } = await getDiscoverProfiles(activeCategory);
      setLoading(false);

      if (error) {
        Alert.alert("Failed to load players", error.message);
        return;
      }

      setProfiles((data as DiscoverProfile[]) ?? []);
    };

    loadProfiles();
  }, [activeCategory]);

  const filteredPlayers = profiles;

  return (
    <View style={styles.container}>
      {/* ===== Header ===== */}
      <View style={styles.header}>
        <Text style={styles.title}>Discover Players</Text>
        <Ionicons name="filter-outline" size={22} color="#64748B" />
      </View>

      <View style={styles.statusContainer}>
        <Text style={styles.countText}>
          {loading ? "Loading players..." : `${filteredPlayers.length} players found`}
        </Text>
        {loading && <ActivityIndicator color="#16A34A" size="small" />}
      </View>

      {/* ===== Categories ===== */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.categoryRow}
      >
        {categories.map((item) => {
          const active = activeCategory === item.name;
          return (
            <TouchableOpacity
              key={item.name}
              style={[
                styles.categoryChip,
                active && styles.categoryChipActive,
              ]}
              onPress={() => setActiveCategory(item.name)}
            >
              <MaterialCommunityIcons
                name={item.icon as any}
                size={18}
                color={active ? "#FFFFFF" : "#16A34A"}
              />
              <Text
                style={[
                  styles.categoryText,
                  active && styles.categoryTextActive,
                ]}
              >
                {item.name}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      {/* ===== Player Cards ===== */}
      <FlatList
        data={filteredPlayers}
        keyExtractor={(item) => item.id}
        contentContainerStyle={{ paddingBottom: 120 }}
        showsVerticalScrollIndicator={false}
        renderItem={({ item }) => (
          <View style={styles.card}>
            <Image
              source={{ uri: item.avatar_url || "https://i.pravatar.cc/150?img=12" }}
              style={styles.avatar}
            />

            <View style={styles.info}>
              <Text style={styles.name}>{item.full_name || "Unknown Player"}</Text>

              <View style={styles.row}>
                <Ionicons name="location-outline" size={14} color="#64748B" />
                <Text style={styles.location}>{item.city || "Unknown city"}</Text>
              </View>

              <View style={styles.row}>
                <Ionicons name="star" size={14} color="#F59E0B" />
                <Text style={styles.rating}>
                  {(item.rating ?? 4.5).toFixed(1)} · {item.total_matches ?? 0} matches
                </Text>
              </View>

              {/* Tags */}
              <View style={styles.tagRow}>
                <View style={styles.tag}>
                  <Text style={styles.tagText}>{item.favorite_sport || "General"}</Text>
                </View>
                <View style={styles.levelTag}>
                  <Text style={styles.levelText}>{item.skill_level || "Intermediate"}</Text>
                </View>
              </View>

              {/* Invite */}
              <TouchableOpacity
                style={styles.inviteBtn}
                onPress={() =>
                  Alert.alert("Invite Sent", `Invite sent to ${item.full_name || "player"}`)
                }
              >
                <Text style={styles.inviteText}>Invite to Match</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}
      />
    </View>
  );
}

/* ================= STYLES ================= */

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#F8FAFC",
  },

  header: {
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 12,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },

  title: {
    fontSize: 24,
    fontWeight: "800",
    color: "#0F172A",
  },

  statusContainer: {
    paddingHorizontal: 20,
    paddingBottom: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },

  countText: {
    color: "#64748B",
    fontSize: 13,
    fontWeight: "500",
  },

  /* ===== Categories ===== */
  categoryRow: {
    paddingHorizontal: 20,
    paddingBottom: 14,
    gap: 8,
  },

  categoryChip: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#ECFDF5",
    paddingHorizontal: 14,
    height: 38,
    borderRadius: 20,
    marginRight: 0,
  },

  categoryChipActive: {
    backgroundColor: "#16A34A",
  },

  categoryText: {
    marginLeft: 6,
    fontSize: 13,
    fontWeight: "600",
    color: "#166534",
  },

  categoryTextActive: {
    color: "#FFFFFF",
  },

  /* ===== Cards ===== */
  card: {
    backgroundColor: "#FFFFFF",
    marginHorizontal: 20,
    marginBottom: 14,
    padding: 16,
    borderRadius: 16,
    flexDirection: "row",
    borderWidth: 1,
    borderColor: "#E5E7EB",
    shadowColor: "#000",
    shadowOpacity: 0.06,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },

  avatar: {
    width: 60,
    height: 60,
    borderRadius: 30,
  },

  info: {
    flex: 1,
    marginLeft: 12,
    justifyContent: "space-between",
  },

  name: {
    fontSize: 15,
    fontWeight: "700",
    color: "#0F172A",
    marginBottom: 4,
  },

  row: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 3,
  },

  location: {
    marginLeft: 4,
    fontSize: 12,
    color: "#64748B",
  },

  rating: {
    marginLeft: 4,
    fontSize: 12,
    color: "#64748B",
  },

  tagRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    marginTop: 8,
    gap: 6,
  },

  tag: {
    backgroundColor: "#DCFCE7",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },

  tagText: {
    fontSize: 11,
    fontWeight: "600",
    color: "#166534",
  },

  levelTag: {
    backgroundColor: "#E0E7FF",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },

  levelText: {
    fontSize: 11,
    fontWeight: "600",
    color: "#1E40AF",
  },

  inviteBtn: {
    marginTop: 10,
    backgroundColor: "#16A34A",
    paddingVertical: 10,
    borderRadius: 10,
    alignItems: "center",
  },

  inviteText: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "700",
  },
});
