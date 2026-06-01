import { Ionicons } from "@expo/vector-icons";
import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { Challenge } from "@/services/challenges";
import { useTheme } from "@/constants/theme";
import CardWrapper from "./ui/CardWrapper";

interface ChallengeCardProps {
  challenge: Challenge;
  onPress: () => void;
  participantStatus?: string;
}

export default function ChallengeCard({ challenge, onPress, participantStatus }: ChallengeCardProps) {
  const { theme, spacing, typography, isDark } = useTheme();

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
    <CardWrapper onPress={onPress} style={styles.card}>
      <View style={styles.header}>
        <View style={[styles.sportBadge, { backgroundColor: isDark ? "rgba(34, 197, 94, 0.15)" : "#F0FDF4" }]}>
          <Ionicons name="trophy-outline" size={12} color={theme.primary} />
          <Text style={[typography.chip, { color: theme.primary, fontWeight: "700" }]}>{challenge.sport}</Text>
        </View>
        
        {badge && (
          <View style={[styles.statusBadge, { backgroundColor: badge.bg }]}>
            <Text style={[typography.chip, { color: badge.color, fontWeight: "700" }]}>{badge.text}</Text>
          </View>
        )}
      </View>

      <Text style={[typography.headingMD, { color: theme.text, fontWeight: "800", marginBottom: spacing.md, lineHeight: 24 }]} numberOfLines={2}>
        {challenge.title}
      </Text>

      <View style={styles.footer}>
        <View style={styles.infoRow}>
          <Ionicons name="flame" size={14} color={difficultyColor} />
          <Text style={[typography.bodyMD, { color: difficultyColor, fontWeight: "700", textTransform: "capitalize" }]}>
            {challenge.difficulty}
          </Text>
        </View>

        <View style={styles.infoRow}>
          <Ionicons name="star" size={14} color={isDark ? theme.warning : "#D97706"} />
          <Text style={[typography.bodyMD, { color: theme.text, fontWeight: "700" }]}>
            {challenge.reward_points} pts
          </Text>
        </View>

        <View style={styles.infoRow}>
          <Ionicons name="time-outline" size={14} color={theme.mutedText} />
          <Text style={[typography.bodyMD, { color: theme.mutedText, fontWeight: "600" }]}>
            {new Date(challenge.end_date).toLocaleDateString()}
          </Text>
        </View>
      </View>
    </CardWrapper>
  );
}

const styles = StyleSheet.create({
  card: {
    marginBottom: 12,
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
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    gap: 4,
  },
  statusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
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
});
