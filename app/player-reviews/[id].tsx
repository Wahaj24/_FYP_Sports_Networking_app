import { getPlayerRatings, getPlayerAverageRating, type PlayerRatingWithDetails } from "@/services/ratings";
import { supabase } from "@/utils/supabase";
import RatingCard from "@/components/RatingCard";
import { Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import {
  ActivityIndicator, Image, ScrollView, StyleSheet, Text,
  TouchableOpacity, View,
} from "react-native";
import { useTheme } from "@/constants/theme";

export default function PlayerReviews() {
  const router = useRouter();
  const { theme, isDark } = useTheme();
  const s = getStyles(theme, isDark);
  const { id } = useLocalSearchParams<{ id: string }>();

  const [profile, setProfile] = useState<any>(null);
  const [ratings, setRatings] = useState<PlayerRatingWithDetails[]>([]);
  const [avgRating, setAvgRating] = useState(0);
  const [ratingCount, setRatingCount] = useState(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const load = async () => {
      if (!id) return;

      // Load profile
      const { data: profileData } = await supabase
        .from("profiles")
        .select("full_name, avatar_url, favorite_sport, skill_level")
        .eq("id", id)
        .single();
      setProfile(profileData);

      // Load ratings
      const [ratingsResult, avgResult] = await Promise.all([
        getPlayerRatings(id),
        getPlayerAverageRating(id),
      ]);

      setRatings(ratingsResult.ratings);
      setAvgRating(avgResult.averageRating);
      setRatingCount(avgResult.ratingCount);
      setLoading(false);
    };
    load();
  }, [id]);

  if (loading) {
    return (
      <View style={[s.center, { backgroundColor: theme.background }]}>
        <ActivityIndicator size="large" color={theme.primary} />
      </View>
    );
  }

  return (
    <View style={s.container}>
      {/* Header */}
      <View style={s.header}>
        <TouchableOpacity onPress={() => router.back()} style={s.backBtn}>
          <Ionicons name="arrow-back" size={22} color={theme.text} />
        </TouchableOpacity>
        <Text style={s.title}>Player Reviews</Text>
      </View>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 40 }}>
        {/* Player summary */}
        <View style={s.profileCard}>
          <Image
            source={{ uri: profile?.avatar_url || "https://i.pravatar.cc/150?img=12" }}
            style={s.avatar}
          />
          <Text style={s.name}>{profile?.full_name || "Unknown Player"}</Text>
          <Text style={s.meta}>
            {profile?.favorite_sport || "General"} · {profile?.skill_level || "—"}
          </Text>

          {/* Rating summary */}
          <View style={s.ratingRow}>
            <Ionicons name="star" size={24} color="#F59E0B" />
            <Text style={s.avgRating}>{avgRating.toFixed(1)}</Text>
            <Text style={s.ratingCount}>
              ({ratingCount} review{ratingCount !== 1 ? "s" : ""})
            </Text>
          </View>

          {/* Rating breakdown bars */}
          {ratingCount > 0 && <RatingDistribution ratings={ratings} />}
        </View>

        {/* Reviews list */}
        {ratings.length > 0 ? (
          <>
            <Text style={s.sectionTitle}>All Reviews</Text>
            {ratings.map((review) => (
              <RatingCard key={review.id} review={review} />
            ))}
          </>
        ) : (
          <View style={s.emptyWrap}>
            <Ionicons name="chatbubble-outline" size={48} color={theme.placeholder} />
            <Text style={s.emptyTitle}>No reviews yet</Text>
            <Text style={s.emptySub}>{"This player hasn't been rated yet."}</Text>
          </View>
        )}
      </ScrollView>
    </View>
  );
}

/** Shows the 5→1 star distribution bars */
function RatingDistribution({ ratings }: { ratings: PlayerRatingWithDetails[] }) {
  const total = ratings.length;
  const { theme, isDark } = useTheme();
  const s = getStyles(theme, isDark);
  const counts = [0, 0, 0, 0, 0]; // index 0 = 5 stars, index 4 = 1 star
  ratings.forEach((r) => {
    const rounded = Math.round(r.overall_rating);
    if (rounded >= 1 && rounded <= 5) {
      counts[5 - rounded]++;
    }
  });

  return (
    <View style={s.distContainer}>
      {[5, 4, 3, 2, 1].map((star, i) => {
        const pct = total > 0 ? (counts[i] / total) * 100 : 0;
        return (
          <View key={star} style={s.distRow}>
            <Text style={s.distLabel}>{star}★</Text>
            <View style={s.distBarBg}>
              <View style={[s.distBarFill, { width: `${Math.max(2, pct)}%` }]} />
            </View>
            <Text style={s.distCount}>{counts[i]}</Text>
          </View>
        );
      })}
    </View>
  );
}

const getStyles = (theme: any, isDark: boolean) => StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.background },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },

  header: { flexDirection: "row", alignItems: "center", paddingHorizontal: 16, paddingTop: 14, paddingBottom: 10, gap: 10 },
  backBtn: { width: 36, height: 36, borderRadius: 18, backgroundColor: theme.chip, alignItems: "center", justifyContent: "center" },
  title: { fontSize: 22, fontWeight: "800", color: theme.text },

  profileCard: {
    alignItems: "center", backgroundColor: theme.card, marginHorizontal: 16,
    borderRadius: 16, padding: 20, marginBottom: 16,
    borderWidth: 1, borderColor: theme.border,
  },
  avatar: { width: 72, height: 72, borderRadius: 36, borderWidth: 2, borderColor: theme.primary },
  name: { fontSize: 18, fontWeight: "800", color: theme.text, marginTop: 10 },
  meta: { fontSize: 13, color: theme.mutedText, marginTop: 4 },

  ratingRow: { flexDirection: "row", alignItems: "center", marginTop: 12, gap: 6 },
  avgRating: { fontSize: 28, fontWeight: "800", color: theme.text },
  ratingCount: { fontSize: 14, color: theme.mutedText },

  distContainer: { width: "100%", marginTop: 14 },
  distRow: { flexDirection: "row", alignItems: "center", marginBottom: 4, gap: 6 },
  distLabel: { fontSize: 11, fontWeight: "600", color: theme.mutedText, width: 24, textAlign: "right" },
  distBarBg: { flex: 1, height: 8, backgroundColor: theme.chip, borderRadius: 4, overflow: "hidden" },
  distBarFill: { height: "100%", backgroundColor: "#F59E0B", borderRadius: 4 },
  distCount: { fontSize: 11, color: theme.mutedText, width: 20 },

  sectionTitle: { fontSize: 14, fontWeight: "800", color: theme.text, marginHorizontal: 16, marginBottom: 10 },

  emptyWrap: { alignItems: "center", paddingTop: 40 },
  emptyTitle: { fontSize: 16, fontWeight: "700", color: theme.text, marginTop: 12 },
  emptySub: { fontSize: 13, color: theme.mutedText, marginTop: 4 },
});

