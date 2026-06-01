import React, { useEffect, useState, useCallback } from "react";
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  ActivityIndicator,
  TouchableOpacity,
  RefreshControl,
} from "react-native";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import ChallengeCard from "@/components/ChallengeCard";
import { Challenge, getActiveChallenges } from "@/services/challenges";
import { useTheme } from "@/constants/theme";

export default function ChallengesScreen() {
  const router = useRouter();
  const { theme, isDark } = useTheme();
  const styles = getStyles(theme, isDark);
  const [challenges, setChallenges] = useState<Challenge[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [activeFilter, setActiveFilter] = useState<string>("All");

  const filters = ["All", "Football", "Cricket", "Badminton", "Tennis", "Basketball"];

  const loadChallenges = useCallback(async () => {
    try {
      const data = await getActiveChallenges();
      setChallenges(data);
    } catch (error) {
      if (__DEV__) {
        console.error("Failed to load challenges:", error);
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadChallenges();
  }, [loadChallenges]);

  const onRefresh = () => {
    setRefreshing(true);
    loadChallenges();
  };

  const filteredChallenges = challenges.filter((c) =>
    activeFilter === "All" ? true : c.sport.toLowerCase() === activeFilter.toLowerCase()
  );

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
          <Ionicons name="arrow-back" size={24} color="#FFFFFF" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Sports Challenges</Text>
        <TouchableOpacity onPress={() => router.push("/my-challenges")} style={styles.myChallengesBtn}>
          <Text style={styles.myChallengesText}>My Challenges</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.filterContainer}>
        <FlatList
          horizontal
          showsHorizontalScrollIndicator={false}
          data={filters}
          keyExtractor={(item) => item}
          contentContainerStyle={styles.filterList}
          renderItem={({ item }) => (
            <TouchableOpacity
              style={[
                styles.filterChip,
                activeFilter === item && styles.filterChipActive,
              ]}
              onPress={() => setActiveFilter(item)}
            >
              <Text
                style={[
                  styles.filterText,
                  activeFilter === item && styles.filterTextActive,
                ]}
              >
                {item}
              </Text>
            </TouchableOpacity>
          )}
        />
      </View>

      {loading ? (
        <View style={styles.centerContainer}>
          <ActivityIndicator size="large" color={theme.primary} />
        </View>
      ) : filteredChallenges.length === 0 ? (
        <View style={styles.centerContainer}>
          <Ionicons name="trophy-outline" size={64} color={theme.border} />
          <Text style={styles.emptyText}>No active challenges found</Text>
          <Text style={styles.emptySubtext}>Check back later for new events!</Text>
        </View>
      ) : (
        <FlatList
          data={filteredChallenges}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContainer}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              tintColor={theme.primary}
              colors={[theme.primary]}
            />
          }
          renderItem={({ item }) => (
            <ChallengeCard
              challenge={item}
              onPress={() => router.push(`/challenges/${item.id}`)}
            />
          )}
        />
      )}
    </View>
  );
}

const getStyles = (theme: any, isDark: boolean) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.background,
  },
  header: {
    backgroundColor: theme.primary,
    paddingTop: 60,
    paddingBottom: 20,
    paddingHorizontal: 20,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  backButton: {
    padding: 4,
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: "800",
    color: "#FFFFFF",
  },
  myChallengesBtn: {
    backgroundColor: "rgba(255,255,255,0.2)",
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
  },
  myChallengesText: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "700",
  },
  filterContainer: {
    backgroundColor: theme.card,
    borderBottomWidth: 1,
    borderBottomColor: theme.border,
    paddingVertical: 12,
  },
  filterList: {
    paddingHorizontal: 16,
    gap: 8,
  },
  filterChip: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: theme.chip,
    marginRight: 8,
  },
  filterChipActive: {
    backgroundColor: theme.primary,
  },
  filterText: {
    fontSize: 14,
    fontWeight: "600",
    color: theme.mutedText,
  },
  filterTextActive: {
    color: isDark ? theme.background : "#FFFFFF",
  },
  listContainer: {
    padding: 16,
    paddingBottom: 40,
  },
  centerContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    padding: 20,
    backgroundColor: theme.background,
  },
  emptyText: {
    fontSize: 18,
    fontWeight: "700",
    color: theme.text,
    marginTop: 16,
  },
  emptySubtext: {
    fontSize: 14,
    color: theme.mutedText,
    marginTop: 8,
    textAlign: "center",
  },
});
