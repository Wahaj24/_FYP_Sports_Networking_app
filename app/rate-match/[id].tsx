/**
 * RateMatchScreen — /rate-match/[id]
 *
 * Rate players from a completed match.
 * Rules enforced:
 * 1. Only completed matches can be rated
 * 2. Only participants can rate
 * 3. Cannot rate yourself
 * 4. Cannot rate same player twice per match
 * 5. Ratings 1–5 for Skill, Sportsmanship, Teamwork
 * 6. Feedback is optional
 */

import {
  checkUserCanRate,
  getRateablePlayers,
  submitPlayerRating,
  type RateablePlayer,
} from "@/services/ratings";
import StarRating from "@/components/StarRating";
import { Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator, Alert, Image, ScrollView, StyleSheet,
  Text, TextInput, TouchableOpacity, View,
} from "react-native";

type PlayerRatingState = {
  skill: number;
  sportsmanship: number;
  teamwork: number;
  feedback: string;
};

export default function RateMatchScreen() {
  const router = useRouter();
  const { id: matchId } = useLocalSearchParams<{ id: string }>();

  const [canRate, setCanRate] = useState(true);
  const [denyReason, setDenyReason] = useState<string | null>(null);
  const [players, setPlayers] = useState<RateablePlayer[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState<string | null>(null);

  // Rating state per player
  const [ratings, setRatings] = useState<Map<string, PlayerRatingState>>(new Map());

  const load = useCallback(async () => {
    if (!matchId) return;
    setLoading(true);

    // Check if user can rate
    const { canRate: ok, reason } = await checkUserCanRate(matchId);
    setCanRate(ok);
    setDenyReason(reason);

    if (ok) {
      const { players: p, error } = await getRateablePlayers(matchId);
      if (error) Alert.alert("Error", error);
      setPlayers(p);

      // Initialize rating state for unrated players
      const map = new Map<string, PlayerRatingState>();
      p.forEach((player) => {
        if (!player.alreadyRated) {
          map.set(player.user_id, { skill: 0, sportsmanship: 0, teamwork: 0, feedback: "" });
        }
      });
      setRatings(map);
    }

    setLoading(false);
  }, [matchId]);

  useEffect(() => { load(); }, [load]);

  const updateRating = (
    playerId: string,
    field: keyof PlayerRatingState,
    value: number | string
  ) => {
    setRatings((prev) => {
      const next = new Map(prev);
      const current = next.get(playerId);
      if (current) {
        next.set(playerId, { ...current, [field]: value });
      }
      return next;
    });
  };

  const handleSubmit = async (playerId: string) => {
    if (!matchId) return;
    const state = ratings.get(playerId);
    if (!state) return;

    if (state.skill === 0 || state.sportsmanship === 0 || state.teamwork === 0) {
      Alert.alert("Incomplete", "Please rate all three categories before submitting.");
      return;
    }

    setSubmitting(playerId);
    const { success, error } = await submitPlayerRating({
      matchId,
      ratedUserId: playerId,
      skillRating: state.skill,
      sportsmanshipRating: state.sportsmanship,
      teamworkRating: state.teamwork,
      feedback: state.feedback,
    });

    setSubmitting(null);

    if (!success) {
      Alert.alert("Rating Failed", error || "Could not submit rating");
      return;
    }

    // Mark as rated
    setPlayers((prev) =>
      prev.map((p) => (p.user_id === playerId ? { ...p, alreadyRated: true } : p))
    );
    setRatings((prev) => {
      const next = new Map(prev);
      next.delete(playerId);
      return next;
    });

    Alert.alert("Rating Submitted", "Thank you for your feedback!");

    // If all rated, navigate back
    const remaining = players.filter((p) => !p.alreadyRated && p.user_id !== playerId);
    if (remaining.length === 0) {
      setTimeout(() => router.back(), 500);
    }
  };

  // ─── Loading ───────────────────────────────────────────────────────────
  if (loading) {
    return (
      <View style={s.center}>
        <ActivityIndicator size="large" color="#16A34A" />
        <Text style={s.loadingText}>Loading match players...</Text>
      </View>
    );
  }

  // ─── Cannot Rate ───────────────────────────────────────────────────────
  if (!canRate) {
    return (
      <View style={s.container}>
        <View style={s.header}>
          <TouchableOpacity onPress={() => router.back()} style={s.backBtn}>
            <Ionicons name="arrow-back" size={22} color="#0F172A" />
          </TouchableOpacity>
          <Text style={s.title}>Rate Players</Text>
        </View>
        <View style={s.center}>
          <Ionicons name="alert-circle-outline" size={48} color="#D97706" />
          <Text style={s.denyTitle}>{denyReason || "Cannot rate"}</Text>
          <TouchableOpacity style={s.goBackBtn} onPress={() => router.back()}>
            <Text style={s.goBackText}>Go Back</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  const unrated = players.filter((p) => !p.alreadyRated);
  const rated = players.filter((p) => p.alreadyRated);

  return (
    <View style={s.container}>
      <View style={s.header}>
        <TouchableOpacity onPress={() => router.back()} style={s.backBtn}>
          <Ionicons name="arrow-back" size={22} color="#0F172A" />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={s.title}>Rate Players</Text>
          <Text style={s.subtitle}>
            {unrated.length > 0
              ? `${unrated.length} player${unrated.length > 1 ? "s" : ""} to rate`
              : "All players rated!"}
          </Text>
        </View>
      </View>

      <ScrollView contentContainerStyle={{ paddingBottom: 100 }} showsVerticalScrollIndicator={false}>
        {/* Unrated players */}
        {unrated.map((player) => {
          const state = ratings.get(player.user_id);
          const isSubmitting = submitting === player.user_id;
          return (
            <View key={player.user_id} style={s.playerCard}>
              <View style={s.playerHeader}>
                <Image
                  source={{ uri: player.avatar_url || "https://i.pravatar.cc/150?img=12" }}
                  style={s.avatar}
                />
                <View style={s.playerInfo}>
                  <Text style={s.playerName}>{player.full_name || "Unknown Player"}</Text>
                  <Text style={s.playerMeta}>
                    {player.skill_level || "—"} · ⭐ {(player.rating ?? 0).toFixed(1)}
                  </Text>
                </View>
              </View>

              {/* Rating inputs */}
              <StarRating
                label="Skill"
                rating={state?.skill ?? 0}
                onRatingChange={(v) => updateRating(player.user_id, "skill", v)}
                size={30}
              />
              <StarRating
                label="Sportsmanship"
                rating={state?.sportsmanship ?? 0}
                onRatingChange={(v) => updateRating(player.user_id, "sportsmanship", v)}
                size={30}
              />
              <StarRating
                label="Teamwork"
                rating={state?.teamwork ?? 0}
                onRatingChange={(v) => updateRating(player.user_id, "teamwork", v)}
                size={30}
              />

              {/* Feedback */}
              <Text style={s.feedbackLabel}>Feedback (optional)</Text>
              <TextInput
                style={s.feedbackInput}
                placeholder="Share your experience..."
                placeholderTextColor="#94A3B8"
                value={state?.feedback ?? ""}
                onChangeText={(v) => updateRating(player.user_id, "feedback", v)}
                multiline
                numberOfLines={3}
              />

              {/* Submit */}
              <TouchableOpacity
                style={[s.submitBtn, isSubmitting && s.submitBtnDisabled]}
                onPress={() => handleSubmit(player.user_id)}
                disabled={isSubmitting}
              >
                <Ionicons name="star" size={16} color="#FFFFFF" />
                <Text style={s.submitBtnText}>
                  {isSubmitting ? "Submitting..." : "Submit Rating"}
                </Text>
              </TouchableOpacity>
            </View>
          );
        })}

        {/* Already rated players */}
        {rated.length > 0 && (
          <>
            <Text style={s.sectionTitle}>Already Rated</Text>
            {rated.map((player) => (
              <View key={player.user_id} style={s.ratedCard}>
                <Image
                  source={{ uri: player.avatar_url || "https://i.pravatar.cc/150?img=12" }}
                  style={s.smallAvatar}
                />
                <Text style={s.ratedName}>{player.full_name || "Unknown"}</Text>
                <View style={s.ratedBadge}>
                  <Ionicons name="checkmark-circle" size={16} color="#16A34A" />
                  <Text style={s.ratedText}>Rated</Text>
                </View>
              </View>
            ))}
          </>
        )}

        {/* All rated state */}
        {unrated.length === 0 && rated.length > 0 && (
          <View style={s.allDoneWrap}>
            <Ionicons name="checkmark-circle" size={48} color="#16A34A" />
            <Text style={s.allDoneTitle}>All Players Rated!</Text>
            <Text style={s.allDoneSub}>Thank you for your feedback.</Text>
            <TouchableOpacity style={s.goBackBtn} onPress={() => router.back()}>
              <Text style={s.goBackText}>Back to Match</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* No players to rate */}
        {players.length === 0 && (
          <View style={s.center}>
            <Ionicons name="people-outline" size={48} color="#CBD5E1" />
            <Text style={s.denyTitle}>No other players to rate</Text>
          </View>
        )}
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#F8FAFC" },
  center: { flex: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: 40 },
  loadingText: { marginTop: 12, color: "#64748B" },

  header: { flexDirection: "row", alignItems: "center", paddingHorizontal: 16, paddingTop: 14, paddingBottom: 10, gap: 10 },
  backBtn: { width: 36, height: 36, borderRadius: 18, backgroundColor: "#F1F5F9", alignItems: "center", justifyContent: "center" },
  title: { fontSize: 22, fontWeight: "800", color: "#0F172A" },
  subtitle: { fontSize: 12, color: "#64748B", marginTop: 2 },

  denyTitle: { fontSize: 16, fontWeight: "700", color: "#94A3B8", marginTop: 12, textAlign: "center" },
  goBackBtn: { marginTop: 20, backgroundColor: "#16A34A", paddingHorizontal: 24, paddingVertical: 12, borderRadius: 12 },
  goBackText: { color: "#FFFFFF", fontWeight: "700" },

  playerCard: {
    backgroundColor: "#FFFFFF", marginHorizontal: 16, marginBottom: 14, borderRadius: 16,
    padding: 16, borderWidth: 1, borderColor: "#E5E7EB",
  },
  playerHeader: { flexDirection: "row", alignItems: "center", marginBottom: 14 },
  avatar: { width: 48, height: 48, borderRadius: 24 },
  playerInfo: { flex: 1, marginLeft: 12 },
  playerName: { fontSize: 15, fontWeight: "700", color: "#0F172A" },
  playerMeta: { fontSize: 12, color: "#64748B", marginTop: 2 },

  feedbackLabel: { fontSize: 13, fontWeight: "700", color: "#334155", marginTop: 10, marginBottom: 6 },
  feedbackInput: {
    backgroundColor: "#F8FAFC", borderRadius: 10, borderWidth: 1, borderColor: "#E2E8F0",
    paddingHorizontal: 12, paddingVertical: 10, fontSize: 13, color: "#0F172A",
    textAlignVertical: "top", minHeight: 60,
  },

  submitBtn: {
    flexDirection: "row", alignItems: "center", justifyContent: "center",
    backgroundColor: "#16A34A", borderRadius: 12, paddingVertical: 12, marginTop: 14, gap: 6,
  },
  submitBtnDisabled: { backgroundColor: "#94A3B8" },
  submitBtnText: { color: "#FFFFFF", fontSize: 14, fontWeight: "700" },

  sectionTitle: { fontSize: 14, fontWeight: "800", color: "#334155", marginHorizontal: 16, marginTop: 10, marginBottom: 8 },

  ratedCard: {
    flexDirection: "row", alignItems: "center", marginHorizontal: 16, marginBottom: 8,
    backgroundColor: "#ECFDF5", borderRadius: 12, padding: 12, gap: 10,
  },
  smallAvatar: { width: 36, height: 36, borderRadius: 18 },
  ratedName: { flex: 1, fontSize: 14, fontWeight: "600", color: "#0F172A" },
  ratedBadge: { flexDirection: "row", alignItems: "center", gap: 4 },
  ratedText: { fontSize: 12, fontWeight: "700", color: "#16A34A" },

  allDoneWrap: { alignItems: "center", paddingTop: 30 },
  allDoneTitle: { fontSize: 18, fontWeight: "800", color: "#16A34A", marginTop: 12 },
  allDoneSub: { fontSize: 13, color: "#64748B", marginTop: 4 },
});
