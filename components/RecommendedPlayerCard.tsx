/**
 * components/RecommendedPlayerCard.tsx — Player recommendation card
 *
 * Displays a player's profile with compatibility score, reason chips,
 * and context-aware action buttons:
 * - With match_id: "Invite to Match" + "View Profile"
 * - Without match_id: "Message" + "View Profile"
 */

import React from "react";
import { Alert, Image, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import type { RecommendedPlayer } from "@/types/matchmaking";
import CompatibilityBadge from "./CompatibilityBadge";
import MatchReasonChips from "./MatchReasonChips";
import { useTheme, Colors } from "@/constants/theme";

interface RecommendedPlayerCardProps {
  recommendation: RecommendedPlayer;
  /** If provided, show "Invite to Match" button */
  matchId?: string | null;
  /** Callback when Invite button is pressed */
  onInvite?: (playerId: string) => void;
  /** Callback when Message button is pressed */
  onMessage?: (playerId: string) => void;
  /** Callback when View Profile button is pressed */
  onViewProfile?: (playerId: string) => void;
  /** Whether the invite is currently being sent */
  isInviting?: boolean;
  /** Whether this player has already been invited (pending) */
  invitePending?: boolean;
}

export default function RecommendedPlayerCard({
  recommendation,
  matchId,
  onInvite,
  onMessage,
  onViewProfile,
  isInviting = false,
  invitePending = false,
}: RecommendedPlayerCardProps) {
  const { theme, isDark } = useTheme();
  const styles = getStyles(theme, isDark);
  const { player, compatibilityScore, scoreBreakdown, reasons, warnings, distanceKm } =
    recommendation;

  return (
    <View style={styles.card}>
      {/* Top row: avatar + info + score */}
      <View style={styles.cardTop}>
        <Image
          source={{
            uri: player.avatar_url || "https://i.pravatar.cc/150?img=12",
          }}
          style={styles.avatar}
        />
        <View style={styles.cardInfo}>
          <Text style={styles.playerName}>
            {player.full_name || "Unknown Player"}
          </Text>
          <View style={styles.metaRow}>
            <Ionicons name="location-outline" size={13} color={theme.mutedText} />
            <Text style={styles.metaText}>
              {player.city || "Unknown city"}
              {distanceKm != null ? ` · ${distanceKm} km` : ""}
            </Text>
          </View>
          <View style={styles.metaRow}>
            <Ionicons name="star" size={13} color="#F59E0B" />
            <Text style={styles.metaText}>
              {(player.rating ?? 0).toFixed(1)} ·{" "}
              {player.total_matches ?? 0} matches
            </Text>
          </View>
        </View>

        <CompatibilityBadge score={compatibilityScore} />
      </View>

      {/* Sport & Skill tags */}
      <View style={styles.tagRow}>
        <View style={styles.sportTag}>
          <Text style={styles.sportTagText}>
            {player.favorite_sport || "General"}
          </Text>
        </View>
        <View style={styles.levelTag}>
          <Text style={styles.levelTagText}>
            {player.skill_level || "Intermediate"}
          </Text>
        </View>
      </View>

      {/* Reason chips */}
      <MatchReasonChips reasons={reasons} warnings={warnings} />

      {/* Score breakdown (compact) */}
      <View style={styles.breakdownRow}>
        <BreakdownPill label="Sport" value={scoreBreakdown.sportScore} max={40} />
        <BreakdownPill label="Skill" value={scoreBreakdown.skillScore} max={25} />
        <BreakdownPill label="Dist" value={scoreBreakdown.distanceScore} max={15} />
        <BreakdownPill label="Avail" value={scoreBreakdown.availabilityScore} max={10} />
        <BreakdownPill label="Rate" value={scoreBreakdown.ratingScore} max={5} />
      </View>

      {/* Action buttons */}
      <View style={styles.actionRow}>
        {matchId ? (
          // Match context: show Invite to Match
          <TouchableOpacity
            style={[
              styles.inviteBtn,
              (isInviting || invitePending || player.allow_invites === false) && styles.inviteBtnDisabled,
            ]}
            onPress={() => onInvite?.(player.id)}
            disabled={isInviting || invitePending || player.allow_invites === false}
          >
            <Ionicons
              name={
                player.allow_invites === false ? "close-circle" 
                : invitePending ? "checkmark-circle" 
                : "person-add-outline"
              }
              size={16}
              color="#FFFFFF"
            />
            <Text style={styles.inviteBtnText}>
              {player.allow_invites === false 
                ? "Invites Disabled"
                : invitePending
                ? "Invited"
                : isInviting
                ? "Sending..."
                : "Invite to Match"}
            </Text>
          </TouchableOpacity>
        ) : (
          // No match context: show Message
          <TouchableOpacity
            style={styles.messageBtn}
            onPress={() => onMessage?.(player.id)}
          >
            <Ionicons name="chatbubble-outline" size={16} color="#FFFFFF" />
            <Text style={styles.messageBtnText}>Message</Text>
          </TouchableOpacity>
        )}

        <TouchableOpacity
          style={styles.profileBtn}
          onPress={() => onViewProfile?.(player.id)}
        >
          <Ionicons name="person-outline" size={16} color={theme.primary} />
          <Text style={styles.profileBtnText}>View Profile</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

// ─── Score Breakdown Pill ────────────────────────────────────────────────────

function BreakdownPill({
  label,
  value,
  max,
}: {
  label: string;
  value: number;
  max: number;
}) {
  const { theme, isDark } = useTheme();
  const styles = getStyles(theme, isDark);
  const ratio = max > 0 ? value / max : 0;
  const color = ratio >= 0.7 ? theme.primary : ratio >= 0.4 ? theme.warning : theme.placeholder;

  return (
    <View style={styles.pillContainer}>
      <Text style={[styles.pillValue, { color }]}>
        {value}/{max}
      </Text>
      <Text style={styles.pillLabel}>{label}</Text>
    </View>
  );
}

// ─── Styles ──────────────────────────────────────────────────────────────────

const getStyles = (theme: typeof Colors.light, isDark: boolean) => StyleSheet.create({
  card: {
    backgroundColor: theme.card,
    marginHorizontal: 16,
    marginBottom: 12,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: theme.border,
  },
  cardTop: {
    flexDirection: "row",
    alignItems: "center",
  },
  avatar: {
    width: 52,
    height: 52,
    borderRadius: 26,
  },
  cardInfo: {
    flex: 1,
    marginLeft: 12,
  },
  playerName: {
    fontSize: 15,
    fontWeight: "700",
    color: theme.text,
  },
  metaRow: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 3,
    gap: 4,
  },
  metaText: {
    fontSize: 12,
    color: theme.mutedText,
  },

  // Tags
  tagRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    marginTop: 10,
    gap: 6,
  },
  sportTag: {
    backgroundColor: theme.softGreen,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  sportTagText: {
    fontSize: 11,
    fontWeight: "600",
    color: theme.primary,
  },
  levelTag: {
    backgroundColor: theme.chip,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  levelTagText: {
    fontSize: 11,
    fontWeight: "600",
    color: theme.mutedText,
  },

  // Score breakdown
  breakdownRow: {
    flexDirection: "row",
    justifyContent: "space-around",
    backgroundColor: theme.background,
    borderRadius: 10,
    paddingVertical: 8,
    paddingHorizontal: 4,
    marginTop: 10,
  },
  pillContainer: {
    alignItems: "center",
  },
  pillValue: {
    fontSize: 12,
    fontWeight: "700",
  },
  pillLabel: {
    fontSize: 9,
    color: theme.placeholder,
    fontWeight: "600",
    marginTop: 1,
  },

  // Actions
  actionRow: {
    flexDirection: "row",
    gap: 8,
    marginTop: 12,
  },
  inviteBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: theme.primary,
    borderRadius: 10,
    paddingVertical: 10,
    gap: 6,
  },
  inviteBtnDisabled: {
    backgroundColor: theme.border,
    opacity: 0.6,
  },
  inviteBtnText: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "700",
  },
  messageBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: theme.primary,
    borderRadius: 10,
    paddingVertical: 10,
    gap: 6,
  },
  messageBtnText: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "700",
  },
  profileBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: theme.softGreen,
    borderRadius: 10,
    paddingVertical: 10,
    gap: 6,
  },
  profileBtnText: {
    color: theme.primary,
    fontSize: 13,
    fontWeight: "700",
  },
});
