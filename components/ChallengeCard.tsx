import { Ionicons } from "@expo/vector-icons";
import React from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Challenge } from "@/services/challenges";

interface ChallengeCardProps {
  challenge: Challenge;
  onPress: () => void;
  participantStatus?: string;
}

export default function ChallengeCard({ challenge, onPress, participantStatus }: ChallengeCardProps) {
  const getDifficultyColor = (diff: string) => {
    switch (diff) {
      case "easy": return "#10B981"; // Emerald
      case "medium": return "#F59E0B"; // Amber
      case "hard": return "#EF4444"; // Red
      default: return "#64748B";
    }
  };

  const difficultyColor = getDifficultyColor(challenge.difficulty);

  const getStatusBadge = () => {
    if (participantStatus) {
      switch (participantStatus) {
        case "joined": return { text: "Joined", color: "#3B82F6", bg: "#EFF6FF" }; // Blue
        case "submitted": return { text: "Under Review", color: "#F59E0B", bg: "#FEF3C7" }; // Amber
        case "completed": return { text: "Completed", color: "#16A34A", bg: "#DCFCE7" }; // Green
      }
    }
    
    switch (challenge.status) {
      case "active": return { text: "Active", color: "#16A34A", bg: "#DCFCE7" };
      case "completed": return { text: "Ended", color: "#64748B", bg: "#F1F5F9" };
      case "cancelled": return { text: "Cancelled", color: "#EF4444", bg: "#FEE2E2" };
      default: return null;
    }
  };

  const badge = getStatusBadge();

  return (
    <TouchableOpacity
      style={styles.card}
      activeOpacity={0.7}
      onPress={onPress}
    >
      <View style={styles.header}>
        <View style={styles.sportBadge}>
          <Ionicons name="trophy-outline" size={12} color="#16A34A" />
          <Text style={styles.sportText}>{challenge.sport}</Text>
        </View>
        
        {badge && (
          <View style={[styles.statusBadge, { backgroundColor: badge.bg }]}>
            <Text style={[styles.statusText, { color: badge.color }]}>{badge.text}</Text>
          </View>
        )}
      </View>

      <Text style={styles.title} numberOfLines={2}>
        {challenge.title}
      </Text>

      <View style={styles.footer}>
        <View style={styles.infoRow}>
          <Ionicons name="flame" size={14} color={difficultyColor} />
          <Text style={[styles.infoText, { color: difficultyColor, textTransform: "capitalize" }]}>
            {challenge.difficulty}
          </Text>
        </View>

        <View style={styles.infoRow}>
          <Ionicons name="star" size={14} color="#F59E0B" />
          <Text style={styles.infoText}>
            {challenge.reward_points} pts
          </Text>
        </View>

        <View style={styles.infoRow}>
          <Ionicons name="time-outline" size={14} color="#64748B" />
          <Text style={styles.infoText}>
            {new Date(challenge.end_date).toLocaleDateString()}
          </Text>
        </View>
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 10,
  },
  sportBadge: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F0FDF4",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    gap: 4,
  },
  sportText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#16A34A",
  },
  statusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  statusText: {
    fontSize: 11,
    fontWeight: "700",
  },
  title: {
    fontSize: 17,
    fontWeight: "800",
    color: "#0F172A",
    marginBottom: 12,
    lineHeight: 22,
  },
  footer: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  infoRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  infoText: {
    fontSize: 13,
    fontWeight: "600",
    color: "#64748B",
  },
});
