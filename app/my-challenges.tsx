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
import { getMyParticipations, ChallengeParticipant, Challenge } from "@/services/challenges";
import { useTheme } from "@/constants/theme";

export default function MyChallengesScreen() {
  const router = useRouter();
  const { theme, isDark } = useTheme();
  const styles = getStyles(theme, isDark);
  const [participations, setParticipations] = useState<(ChallengeParticipant & { challenges: Challenge })[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [tab, setTab] = useState<"active" | "completed">("active");

  const loadMyChallenges = useCallback(async () => {
    try {
      const data = await getMyParticipations();
      setParticipations(data);
    } catch (error) {
      if (__DEV__) {
        console.error("Failed to load my challenges:", error);
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadMyChallenges();
  }, [loadMyChallenges]);

  const onRefresh = () => {
    setRefreshing(true);
    loadMyChallenges();
  };

  const filteredParticipations = participations.filter((p) => {
    if (tab === "active") {
      return p.status === "joined" || p.status === "submitted";
    } else {
      return p.status === "completed";
    }
  });

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
          <Ionicons name="arrow-back" size={24} color="#FFFFFF" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>My Challenges</Text>
        <View style={{ width: 32 }} />
      </View>

      <View style={styles.tabRow}>
        <TouchableOpacity
          style={[styles.tab, tab === 'active' && styles.tabActive]}
          onPress={() => setTab('active')}
        >
          <Text style={[styles.tabText, tab === 'active' && styles.tabTextActive]}>
            Active
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.tab, tab === 'completed' && styles.tabActive]}
          onPress={() => setTab('completed')}
        >
          <Text style={[styles.tabText, tab === 'completed' && styles.tabTextActive]}>
            Completed
          </Text>
        </TouchableOpacity>
      </View>

      {loading ? (
        <View style={styles.centerContainer}>
          <ActivityIndicator size="large" color={theme.primary} />
        </View>
      ) : filteredParticipations.length === 0 ? (
        <View style={styles.centerContainer}>
          <Ionicons name="trophy-outline" size={64} color={theme.border} />
          <Text style={styles.emptyText}>
            {tab === "active" ? "No active challenges" : "No completed challenges"}
          </Text>
          <Text style={styles.emptySubtext}>
            {tab === "active" 
              ? "Join some challenges to see them here!" 
              : "Complete challenges to earn points!"}
          </Text>
          {tab === "active" && (
            <TouchableOpacity 
              style={styles.browseButton}
              onPress={() => router.push("/challenges")}
            >
              <Text style={styles.browseButtonText}>Browse Challenges</Text>
            </TouchableOpacity>
          )}
        </View>
      ) : (
        <FlatList
          data={filteredParticipations}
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
              challenge={item.challenges}
              participantStatus={item.status}
              onPress={() => router.push(`/challenges/${item.challenge_id}`)}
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
  tabRow: {
    flexDirection: 'row',
    backgroundColor: theme.card,
    borderBottomWidth: 1,
    borderBottomColor: theme.border,
  },
  tab: { 
    flex: 1, 
    paddingVertical: 14, 
    alignItems: 'center' 
  },
  tabActive: { 
    borderBottomWidth: 3, 
    borderBottomColor: theme.primary 
  },
  tabText: { 
    fontSize: 15, 
    color: theme.mutedText, 
    fontWeight: '600' 
  },
  tabTextActive: { 
    color: theme.primary,
    fontWeight: '700'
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
  browseButton: {
    marginTop: 20,
    backgroundColor: theme.primary,
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 8,
  },
  browseButtonText: {
    color: isDark ? theme.background : "#FFFFFF",
    fontSize: 15,
    fontWeight: "700",
  },
});
