import { Ionicons } from "@expo/vector-icons";
import React from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Challenge } from "@/services/challenges";
import { useTheme } from "@/constants/theme";

interface ChallengeCardProps {
  challenge: Challenge;
  onPress: () => void;
  participantStatus?: string;
}

export default function ChallengeCard({ challenge, onPress, participantStatus }: ChallengeCardProps) {
  const { theme, isDark } = useTheme();
  const styles = getStyles(theme, isDark);

  const getDifficultyColor = (diff: string) => {
    switch (diff) {
      case "easy": return theme.primary;
      case "medium": return isDark ? "#FBBF24" : "#D97706";
      case "hard": return theme.danger;
      default: return theme.mutedText;
    }
  };

  const difficultyColor = getDifficultyColor(challenge.difficulty);

  const getStatusBadge = () => {
    if (participantStatus) {
      switch (participantStatus) {
        case "joined": return { text: "Joined", color: "#3B82F6", bg: isDark ? "rgba(59, 130, 246, 0.15)" : "#EFF6FF" };
        case "submitted": return { text: "Under Review", color: isDark ? theme.warning : "#B45309", bg: isDark ? "rgba(250, 204, 21, 0.15)" : "#FEF3C7" };
        case "completed": return { text: "Completed", color: theme.primary, bg: isDark ? "rgba(34, 197, 94, 0.15)" : "#E8F8EF" };
      }
    }
    
    switch (challenge.status) {
      case "active": return { text: "Active", color: theme.primary, bg: isDark ? "rgba(34, 197, 94, 0.15)" : "#E8F8EF" };
      case "completed": return { text: "Ended", color: theme.mutedText, bg: theme.chip };
      case "cancelled": return { text: "Cancelled", color: theme.danger, bg: isDark ? "rgba(239, 68, 68, 0.15)" : "#FEE2E2" };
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
          <Ionicons name="trophy-outline" size={12} color={theme.primary} />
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
          <Ionicons name="star" size={14} color={isDark ? theme.warning : "#D97706"} />
          <Text style={styles.infoText}>
            {challenge.reward_points} pts
          </Text>
        </View>

        <View style={styles.infoRow}>
          <Ionicons name="time-outline" size={14} color={theme.mutedText} />
          <Text style={styles.infoText}>
            {new Date(challenge.end_date).toLocaleDateString()}
          </Text>
        </View>
      </View>
    </TouchableOpacity>
  );
}

const getStyles = (theme: any, isDark: boolean) => StyleSheet.create({
  card: {
    backgroundColor: theme.card,
    borderRadius: 16,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: theme.border,
    shadowColor: theme.shadow,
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
    backgroundColor: isDark ? "rgba(34, 197, 94, 0.15)" : "#F0FDF4",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    gap: 4,
  },
  sportText: {
    fontSize: 12,
    fontWeight: "700",
    color: theme.primary,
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
    color: theme.text,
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
    color: theme.mutedText,
  },
});
