/**
 * components/RatingCard.tsx — Displays a single rating/review
 *
 * Shows rater name, overall + breakdown ratings, feedback text, and date.
 */

import React from "react";
import { Image, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import type { PlayerRatingWithDetails } from "@/services/ratings";

interface RatingCardProps {
  review: PlayerRatingWithDetails;
}

export default function RatingCard({ review }: RatingCardProps) {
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
    <View style={styles.card}>
      {/* Header: rater info */}
      <View style={styles.header}>
        <Image
          source={{ uri: raterAvatar || "https://i.pravatar.cc/150?img=5" }}
          style={styles.avatar}
        />
        <View style={styles.headerInfo}>
          <Text style={styles.raterName}>{raterName}</Text>
          <Text style={styles.date}>
            {date}
            {matchSport ? ` · ${matchSport}` : ""}
          </Text>
        </View>
        <View style={styles.overallBadge}>
          <Ionicons name="star" size={14} color="#F59E0B" />
          <Text style={styles.overallText}>
            {(review.overall_rating ?? 0).toFixed(1)}
          </Text>
        </View>
      </View>

      {/* Rating breakdown */}
      <View style={styles.breakdownRow}>
        <BreakdownItem label="Skill" value={review.skill_rating} />
        <BreakdownItem label="Sportsmanship" value={review.sportsmanship_rating} />
        <BreakdownItem label="Teamwork" value={review.teamwork_rating} />
      </View>

      {/* Feedback */}
      {review.feedback && (
        <Text style={styles.feedback}>"{review.feedback}"</Text>
      )}
    </View>
  );
}

function BreakdownItem({ label, value }: { label: string; value: number }) {
  return (
    <View style={styles.breakdownItem}>
      <Text style={styles.breakdownLabel}>{label}</Text>
      <View style={styles.miniStars}>
        {[1, 2, 3, 4, 5].map((s) => (
          <Ionicons
            key={s}
            name={s <= value ? "star" : "star-outline"}
            size={12}
            color={s <= value ? "#F59E0B" : "#E2E8F0"}
          />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: 14,
    padding: 14,
    marginHorizontal: 16,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: "#E5E7EB",
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
  },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
  },
  headerInfo: {
    flex: 1,
    marginLeft: 10,
  },
  raterName: {
    fontSize: 14,
    fontWeight: "700",
    color: "#0F172A",
  },
  date: {
    fontSize: 11,
    color: "#94A3B8",
    marginTop: 2,
  },
  overallBadge: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFFBEB",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 10,
    gap: 4,
  },
  overallText: {
    fontSize: 14,
    fontWeight: "800",
    color: "#92400E",
  },
  breakdownRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: 12,
    backgroundColor: "#F8FAFC",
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
    color: "#94A3B8",
    marginBottom: 4,
  },
  miniStars: {
    flexDirection: "row",
    gap: 1,
  },
  feedback: {
    marginTop: 10,
    fontSize: 13,
    color: "#475569",
    fontStyle: "italic",
    lineHeight: 18,
  },
});
