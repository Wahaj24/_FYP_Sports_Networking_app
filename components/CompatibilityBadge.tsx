/**
 * components/CompatibilityBadge.tsx — Circular compatibility score indicator
 *
 * Displays a percentage badge with color coding:
 * - Green (#16A34A) for ≥75%
 * - Amber (#D97706) for ≥50%
 * - Gray (#94A3B8) for <50%
 */

import React from "react";
import { StyleSheet, Text, View } from "react-native";

interface CompatibilityBadgeProps {
  /** Compatibility score (0–100) */
  score: number;
  /** Size variant */
  size?: "small" | "medium" | "large";
}

function getScoreColor(score: number): string {
  if (score >= 75) return "#16A34A";
  if (score >= 50) return "#D97706";
  return "#94A3B8";
}

function getScoreBgColor(score: number): string {
  if (score >= 75) return "#DCFCE7";
  if (score >= 50) return "#FEF3C7";
  return "#F1F5F9";
}

function getScoreLabel(score: number): string {
  if (score >= 85) return "Excellent";
  if (score >= 70) return "Great";
  if (score >= 50) return "Good";
  return "Fair";
}

export default function CompatibilityBadge({
  score,
  size = "medium",
}: CompatibilityBadgeProps) {
  const color = getScoreColor(score);
  const bgColor = getScoreBgColor(score);
  const label = getScoreLabel(score);

  const sizeStyles = {
    small: { paddingH: 8, paddingV: 4, fontSize: 12, labelSize: 9 },
    medium: { paddingH: 10, paddingV: 6, fontSize: 14, labelSize: 10 },
    large: { paddingH: 14, paddingV: 8, fontSize: 18, labelSize: 11 },
  };

  const s = sizeStyles[size];

  return (
    <View
      style={[
        styles.badge,
        {
          backgroundColor: bgColor,
          paddingHorizontal: s.paddingH,
          paddingVertical: s.paddingV,
        },
      ]}
    >
      <Text style={[styles.scoreText, { color, fontSize: s.fontSize }]}>
        {score}%
      </Text>
      <Text style={[styles.labelText, { color, fontSize: s.labelSize }]}>
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  scoreText: {
    fontWeight: "800",
  },
  labelText: {
    fontWeight: "600",
    marginTop: 1,
  },
});
