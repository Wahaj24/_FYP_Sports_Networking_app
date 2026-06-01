import React from "react";
import { Image, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import type { PlayerRatingWithDetails } from "@/services/ratings";
import { useTheme } from "@/constants/theme";
import CardWrapper from "./ui/CardWrapper";

interface RatingCardProps {
  review: PlayerRatingWithDetails;
}

export default function RatingCard({ review }: RatingCardProps) {
  const { theme, spacing, typography, isDark } = useTheme();
  const rater = review.profiles;
  const match = review.matches;

  const raterName = (rater as any)?.full_name || "Anonymous";
  const raterAvatar = (rater as any)?.avatar_url || null;
  const matchSport = (match as any)?.sport || null;
  const date = review.created_at
    ? new Date(review.created_at).toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
      })
    : "";

  return (
    <CardWrapper style={styles.card}>
      {/* Header: rater info */}
      <View style={styles.header}>
        <Image
          source={{ uri: raterAvatar || "https://i.pravatar.cc/150?img=5" }}
          style={[styles.avatar, { borderColor: theme.border }]}
        />
        <View style={styles.headerInfo}>
          <Text style={[typography.bodyMD, { color: theme.text, fontWeight: "700" }]}>{raterName}</Text>
          <Text style={[typography.caption, { color: theme.mutedText, marginTop: 2 }]}>
            {date}
            {matchSport ? ` · ${matchSport}` : ""}
          </Text>
        </View>
        <View style={[styles.overallBadge, { backgroundColor: isDark ? "rgba(250, 204, 21, 0.15)" : "#FEF3C7" }]}>
          <Ionicons name="star" size={14} color={isDark ? theme.warning : "#D97706"} />
          <Text style={[typography.bodyMD, { color: isDark ? theme.warning : "#B45309", fontWeight: "800" }]}>
            {(review.overall_rating ?? 0).toFixed(1)}
          </Text>
        </View>
      </View>

      {/* Rating breakdown */}
      <View style={[styles.breakdownRow, { backgroundColor: theme.background }]}>
        <BreakdownItem label="Skill" value={review.skill_rating} />
        <BreakdownItem label="Sportsmanship" value={review.sportsmanship_rating} />
        <BreakdownItem label="Teamwork" value={review.teamwork_rating} />
      </View>

      {/* Feedback */}
      {review.feedback && (
        <Text style={[typography.bodyMD, { color: theme.text, fontStyle: "italic", marginTop: spacing.sm, lineHeight: 18 }]}>
          {`"${review.feedback}"`}
        </Text>
      )}
    </CardWrapper>
  );
}

function BreakdownItem({ label, value }: { label: string; value: number }) {
  const { theme, isDark } = useTheme();
  return (
    <View style={styles.breakdownItem}>
      <Text style={styles.breakdownLabel}>{label}</Text>
      <View style={styles.miniStars}>
        {[1, 2, 3, 4, 5].map((s) => (
          <Ionicons
            key={s}
            name={s <= value ? "star" : "star-outline"}
            size={12}
            color={s <= value ? (isDark ? theme.warning : "#D97706") : theme.border}
          />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    marginHorizontal: 16,
    marginBottom: 10,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
  },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 1,
  },
  headerInfo: {
    flex: 1,
    marginLeft: 10,
  },
  overallBadge: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 10,
    gap: 4,
  },
  breakdownRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: 12,
    borderRadius: 10,
    paddingVertical: 8,
    paddingHorizontal: 12,
  },
  breakdownItem: {
    alignItems: "center",
  },
  breakdownLabel: {
    fontSize: 10,
    fontWeight: "600",
    color: "#64748B",
    marginBottom: 4,
  },
  miniStars: {
    flexDirection: "row",
    gap: 1,
  },
});
