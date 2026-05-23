/**
 * components/MatchReasonChips.tsx — Horizontal reason/warning chip row
 *
 * Displays matchmaking reasons as small green chips and
 * warnings as amber chips in a horizontal wrapping row.
 */

import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";

interface MatchReasonChipsProps {
  /** Positive match reasons (e.g. "Same sport", "Nearby player") */
  reasons: string[];
  /** Warning reasons (e.g. "Location unavailable") */
  warnings?: string[];
}

export default function MatchReasonChips({
  reasons,
  warnings = [],
}: MatchReasonChipsProps) {
  if (reasons.length === 0 && warnings.length === 0) return null;

  return (
    <View style={styles.container}>
      {reasons.map((reason, index) => (
        <View key={`reason-${index}`} style={styles.reasonChip}>
          <Ionicons name="checkmark-circle" size={12} color="#166534" />
          <Text style={styles.reasonText}>{reason}</Text>
        </View>
      ))}
      {warnings.map((warning, index) => (
        <View key={`warning-${index}`} style={styles.warningChip}>
          <Ionicons name="alert-circle" size={12} color="#92400E" />
          <Text style={styles.warningText}>{warning}</Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
    marginTop: 8,
  },
  reasonChip: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#DCFCE7",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 10,
    gap: 4,
  },
  reasonText: {
    fontSize: 11,
    fontWeight: "600",
    color: "#166534",
  },
  warningChip: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FEF3C7",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 10,
    gap: 4,
  },
  warningText: {
    fontSize: 11,
    fontWeight: "600",
    color: "#92400E",
  },
});
