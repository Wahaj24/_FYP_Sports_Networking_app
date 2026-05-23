/**
 * components/PendingRatingBanner.tsx — "You have players to rate" banner
 *
 * Shown on My Matches / Match Activity for completed matches
 * where the user has pending ratings.
 */

import React from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";

interface PendingRatingBannerProps {
  /** Number of pending matches to rate */
  pendingCount: number;
  /** Callback when banner is tapped */
  onPress: () => void;
}

export default function PendingRatingBanner({
  pendingCount,
  onPress,
}: PendingRatingBannerProps) {
  if (pendingCount <= 0) return null;

  return (
    <TouchableOpacity style={styles.banner} onPress={onPress} activeOpacity={0.8}>
      <View style={styles.iconWrap}>
        <Ionicons name="star-half-outline" size={20} color="#92400E" />
      </View>
      <View style={styles.textWrap}>
        <Text style={styles.title}>Rate Players</Text>
        <Text style={styles.subtitle}>
          {pendingCount} completed match{pendingCount > 1 ? "es" : ""} awaiting your ratings
        </Text>
      </View>
      <Ionicons name="chevron-forward" size={18} color="#92400E" />
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  banner: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FEF3C7",
    marginHorizontal: 16,
    marginBottom: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#FDE68A",
    gap: 10,
  },
  iconWrap: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "#FDE68A",
    alignItems: "center",
    justifyContent: "center",
  },
  textWrap: {
    flex: 1,
  },
  title: {
    fontSize: 14,
    fontWeight: "700",
    color: "#92400E",
  },
  subtitle: {
    fontSize: 12,
    color: "#B45309",
    marginTop: 2,
  },
});
