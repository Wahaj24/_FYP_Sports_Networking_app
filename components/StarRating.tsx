/**
 * components/StarRating.tsx — Interactive star rating input
 *
 * Renders a row of tappable stars for rating selection (1–5).
 * Supports both interactive mode (for input) and display mode (read-only).
 */

import React from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";

interface StarRatingProps {
  /** Current rating value (1–5) */
  rating: number;
  /** Callback when a star is tapped (omit for read-only) */
  onRatingChange?: (value: number) => void;
  /** Star size in pixels */
  size?: number;
  /** Color for filled stars */
  color?: string;
  /** Label to display above the stars */
  label?: string;
  /** Whether to show the numeric value */
  showValue?: boolean;
}

export default function StarRating({
  rating,
  onRatingChange,
  size = 28,
  color = "#F59E0B",
  label,
  showValue = false,
}: StarRatingProps) {
  const isInteractive = !!onRatingChange;

  return (
    <View style={styles.container}>
      {label && <Text style={styles.label}>{label}</Text>}
      <View style={styles.starRow}>
        {[1, 2, 3, 4, 5].map((star) => {
          const filled = star <= rating;
          return isInteractive ? (
            <TouchableOpacity
              key={star}
              onPress={() => onRatingChange(star)}
              activeOpacity={0.7}
              hitSlop={{ top: 8, bottom: 8, left: 4, right: 4 }}
            >
              <Ionicons
                name={filled ? "star" : "star-outline"}
                size={size}
                color={filled ? color : "#CBD5E1"}
              />
            </TouchableOpacity>
          ) : (
            <Ionicons
              key={star}
              name={filled ? "star" : "star-outline"}
              size={size}
              color={filled ? color : "#CBD5E1"}
            />
          );
        })}
        {showValue && (
          <Text style={[styles.valueText, { fontSize: size * 0.6 }]}>
            {rating}/5
          </Text>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginVertical: 4,
  },
  label: {
    fontSize: 13,
    fontWeight: "700",
    color: "#334155",
    marginBottom: 6,
  },
  starRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  valueText: {
    marginLeft: 8,
    fontWeight: "700",
    color: "#64748B",
  },
});
