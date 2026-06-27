import { getProfileStats, isProfileComplete } from "@/services/profiles";
import { useAuth } from "@/components/AuthProvider";
import { getPlayerRatings, getPendingRatingsForUser, type PlayerRatingWithDetails } from "@/services/ratings";
import PendingRatingBanner from "@/components/PendingRatingBanner";
import RatingCard from "@/components/RatingCard";
import { supabase } from "@/utils/supabase";
import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import {
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { useTheme } from "@/constants/theme";
import AppContainer from "@/components/ui/AppContainer";
import SectionHeader from "@/components/ui/SectionHeader";
import { ProfileSkeleton } from "@/components/ui/LoadingState";

// ─────────────────────────────────────────────────────────────────
// Local Stat Box Component for Profile
// ─────────────────────────────────────────────────────────────────
function ProfileStatBox({ label, value, iconName, accentColor, isDark, theme, styles }: any) {
  return (
    <View style={styles.statBox}>
      <View style={styles.statIconWrapper}>
        <Ionicons name={iconName} size={18} color={accentColor} />
      </View>
      <Text style={styles.statLabel}>{label}</Text>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statSubLabel}>Matches</Text>
    </View>
  );
}

// ─────────────────────────────────────────────────────────────────
// Vendor Profile View
// ─────────────────────────────────────────────────────────────────

function VendorProfile({
  profile,
}: {
  profile: any;
}) {
  const router = useRouter();
  const { theme, isDark } = useTheme();
  const styles = getStyles(theme, isDark);

  const initials = useMemo(() => {
    const name = profile?.full_name || "Vendor";
    return name
      .split(" ")
      .map((p: string) => p.charAt(0).toUpperCase())
      .slice(0, 2)
      .join("");
  }, [profile?.full_name]);

  return (
    <AppContainer edges={['bottom']} scrollable={true} contentContainerStyle={{ paddingBottom: 90 }}>
      {/* Header */}
      <View style={styles.header}>
        {profile?.cover_image_url ? (
          <Image source={{ uri: profile.cover_image_url }} style={styles.headerCoverImage} contentFit="cover" />
        ) : (
          <View style={styles.headerCoverFallback}>
            <Ionicons name="business-outline" size={42} color="rgba(255,255,255,0.18)" />
          </View>
        )}
        <View style={styles.topRow}>
          <TouchableOpacity onPress={() => router.push("/profile/edit" as any)}>
            <Ionicons name="create-outline" size={24} color="#FFFFFF" />
          </TouchableOpacity>
          <TouchableOpacity onPress={() => router.push("/settings" as any)}>
            <Ionicons name="settings-outline" size={24} color="#FFFFFF" />
          </TouchableOpacity>
        </View>
        <View style={styles.avatar}>
          {profile?.avatar_url ? (
            <Image source={{ uri: profile.avatar_url }} style={styles.avatarImage} contentFit="cover" />
          ) : (
            <Text style={styles.avatarText}>{initials}</Text>
          )}
        </View>
        <Text style={styles.name}>{profile?.full_name || "Vendor"}</Text>
        <Text style={styles.profileHandle}>Vendor Account</Text>

        <View style={styles.locationRow}>
          <Ionicons name="location-outline" size={14} color={theme.primary} />
          <Text style={styles.location}>{profile?.email || ""}</Text>
        </View>

        <View style={styles.ratingBadge}>
          <Ionicons name="business" size={14} color={theme.primary} />
          <Text style={styles.ratingText}>Venue Vendor</Text>
        </View>
      </View>

      {/* Vendor Actions */}
      <SectionHeader title="Venue Management" style={{ marginHorizontal: 20, marginTop: 24, marginBottom: 8 }} />

      <TouchableOpacity
        style={styles.linkCard}
        onPress={() => router.push("/(tabs)/home" as any)}
      >
        <View style={styles.linkIcon}>
          <Ionicons name="stats-chart-outline" size={18} color={theme.primary} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.linkTitle}>Dashboard Overview</Text>
          <Text style={styles.linkSubtitle}>Stats, venues and quick actions</Text>
        </View>
        <Ionicons name="chevron-forward" size={18} color={theme.border} />
      </TouchableOpacity>

      <TouchableOpacity
        style={styles.linkCard}
        onPress={() => router.push("/vendor/bookings" as any)}
      >
        <View style={styles.linkIcon}>
          <Ionicons name="receipt-outline" size={18} color={theme.warning} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.linkTitle}>All Bookings</Text>
          <Text style={styles.linkSubtitle}>View and manage venue bookings</Text>
        </View>
        <Ionicons name="chevron-forward" size={18} color={theme.border} />
      </TouchableOpacity>

      <TouchableOpacity
        style={styles.linkCard}
        onPress={() => router.push("/vendor/dashboard" as any)}
      >
        <View style={styles.linkIcon}>
          <Ionicons name="location-outline" size={18} color={theme.success} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.linkTitle}>My Venues</Text>
          <Text style={styles.linkSubtitle}>View and manage your registered venues</Text>
        </View>
        <Ionicons name="chevron-forward" size={18} color={theme.border} />
      </TouchableOpacity>

      {/* Account */}
      <SectionHeader title="Account" style={{ marginHorizontal: 20, marginTop: 24, marginBottom: 8 }} />

      <TouchableOpacity
        style={styles.linkCard}
        onPress={() => router.push("/profile/edit" as any)}
      >
        <View style={styles.linkIcon}>
          <Ionicons name="person-outline" size={18} color="#7C3AED" />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.linkTitle}>Edit Profile</Text>
          <Text style={styles.linkSubtitle}>Update your name, contact info</Text>
        </View>
        <Ionicons name="chevron-forward" size={18} color={theme.border} />
      </TouchableOpacity>

      <TouchableOpacity
        style={styles.linkCard}
        onPress={() => router.push("/blocked-users" as any)}
      >
        <View style={styles.linkIcon}>
          <Ionicons name="shield-half-outline" size={18} color={theme.danger} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.linkTitle}>Blocked Users</Text>
          <Text style={styles.linkSubtitle}>Manage your blocked accounts</Text>
        </View>
        <Ionicons name="chevron-forward" size={18} color={theme.border} />
      </TouchableOpacity>
    </AppContainer>
  );
}

// ─────────────────────────────────────────────────────────────────
// Main Profile Screen (role-aware)
// ─────────────────────────────────────────────────────────────────

export default function Profile() {
  const router = useRouter();
  const { theme, isDark } = useTheme();
  const { isSetupSkipped } = useAuth();
  const styles = getStyles(theme, isDark);

  const [profile, setProfile] = useState<any>(null);
  const [stats, setStats] = useState({
    hosted: 0,
    joined: 0,
    completed: 0,
    cancelled: 0,
    completedChallenges: 0,
    reviewCount: 0,
    averageRating: 0,
    winRate: null as number | null,
    sportsmanship: null as number | null,
  });
  const [loading, setLoading] = useState(true);
  const [recentReviews, setRecentReviews] = useState<PlayerRatingWithDetails[]>([]);
  const [pendingRatingCount, setPendingRatingCount] = useState(0);
  const [firstPendingMatchId, setFirstPendingMatchId] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      const load = async () => {
        try {
          setLoading(true);

          // Fetch role directly from Supabase
          const { data: { user } } = await supabase.auth.getUser();
          if (!user) return;

          const { data: profileData } = await supabase
            .from("profiles")
            .select(
              "id, full_name, username, email, phone, city, favorite_sport, skill_level, bio, avatar_url, cover_image_url, rating, total_matches, wins, role, gender"
            )
            .eq("id", user.id)
            .single();

          setProfile(profileData);

          // Only load player stats for non-vendor users
          if (profileData?.role !== "vendor") {
            const { data: statsData } = await getProfileStats();
            if (statsData) {
              setStats({
                hosted: statsData.hosted,
                joined: statsData.joined,
                completed: statsData.completed,
                cancelled: statsData.cancelled,
                completedChallenges: statsData.completedChallenges,
                reviewCount: statsData.reviewCount,
                averageRating: statsData.averageRating,
                winRate: statsData.winRate,
                sportsmanship: statsData.sportsmanship,
              });
            }

            // Load recent reviews for current user
            const { ratings } = await getPlayerRatings(user.id);
            setRecentReviews(ratings.slice(0, 2));

            // Load pending ratings
            const { pendingMatches } = await getPendingRatingsForUser();
            setPendingRatingCount(pendingMatches.length);
            setFirstPendingMatchId(pendingMatches.length > 0 ? pendingMatches[0].matchId : null);
          }
        } catch (err) {
          if (__DEV__) {
            console.error("[Profile] Load error:", err);
          }
        } finally {
          setLoading(false);
        }
      };
      load();
    }, [])
  );

  if (loading) {
    return <ProfileSkeleton />;
  }

  // ── Vendor gets vendor-specific profile ──
  if (profile?.role === "vendor") {
    return <VendorProfile profile={profile} />;
  }

  // ── Player profile ──
  const initials = (profile?.full_name || "Player")
    .split(" ")
    .map((part: string) => part.charAt(0).toUpperCase())
    .slice(0, 2)
    .join("");

  const winRateAvailable = stats.winRate !== null && stats.completed > 0;
  const winRate = winRateAvailable ? stats.winRate : null;

  return (
    <AppContainer edges={['bottom']} scrollable={true} contentContainerStyle={{ paddingBottom: 90 }}>
      <View style={styles.header}>
        {profile?.cover_image_url ? (
          <Image source={{ uri: profile.cover_image_url }} style={styles.headerCoverImage} contentFit="cover" />
        ) : (
          <View style={styles.headerCoverFallback}>
            <Ionicons name="football-outline" size={46} color="rgba(255,255,255,0.18)" />
          </View>
        )}
        <View style={styles.topRow}>
          <TouchableOpacity onPress={() => router.push("/profile/edit" as any)}>
            <Ionicons name="create-outline" size={24} color="#FFFFFF" />
          </TouchableOpacity>
          <TouchableOpacity onPress={() => router.push("/settings" as any)}>
            <Ionicons name="settings-outline" size={24} color="#FFFFFF" />
          </TouchableOpacity>
        </View>

        <View style={styles.avatar}>
          {profile?.avatar_url ? (
            <Image source={{ uri: profile.avatar_url }} style={styles.avatarImage} contentFit="cover" />
          ) : (
            <Text style={styles.avatarText}>{initials}</Text>
          )}
        </View>

        <Text style={styles.name}>{profile?.full_name || "Sports Player"}</Text>

        {profile?.username ? (
          <Text style={styles.profileHandle}>@{profile.username}</Text>
        ) : null}

        <View style={styles.locationRow}>
          <Ionicons name="location-outline" size={14} color={theme.primary} />
          <Text style={styles.location}>{profile?.city || "Unknown city"}</Text>
        </View>

        <View style={styles.ratingBadge}>
          <Ionicons name="star" size={14} color="#FACC15" />
          <Text style={styles.ratingText}>
            {stats.averageRating.toFixed(1)} ({stats.reviewCount} reviews)
          </Text>
        </View>
      </View>

      <Text style={styles.bioText}>
        {profile?.bio || "Sports enthusiast, always up for a great match!"}
      </Text>

      {isSetupSkipped && !isProfileComplete(profile) && (
        <View style={styles.setupBanner}>
          <View style={styles.setupBannerTextWrap}>
            <Text style={styles.setupBannerTitle}>Complete Your Profile 🏆</Text>
            <Text style={styles.setupBannerSubtitle}>
              Finish setting up your sport and preferred times so others can find you.
            </Text>
          </View>
          <TouchableOpacity
            style={styles.setupBannerBtn}
            onPress={() => router.push("/profile-setup" as any)}
          >
            <Text style={styles.setupBannerBtnText}>Set Up</Text>
          </TouchableOpacity>
        </View>
      )}

      <SectionHeader title="Sports Profile" style={{ marginHorizontal: 20, marginTop: 24, marginBottom: 12 }} />
      <View style={styles.chipRow}>
        <View style={[styles.chipContainer, { backgroundColor: theme.primary, borderColor: theme.primary }]}>
          <Text style={[styles.chipText, { color: "#FFFFFF" }]}>{profile?.favorite_sport || "General"}</Text>
        </View>
        <View style={styles.chipContainer}>
          <Text style={styles.chipText}>{profile?.skill_level || "Intermediate"}</Text>
        </View>
        {profile?.gender && profile.gender !== "Prefer not to say" && (
          <View style={styles.chipContainer}>
            <Text style={styles.chipText}>🧑‍🤝‍🧑 {profile.gender}</Text>
          </View>
        )}
      </View>

      <View style={styles.statsRow}>
        <ProfileStatBox label="Joined" value={stats.joined} iconName="calendar-outline" accentColor="#3B82F6" isDark={isDark} theme={theme} styles={styles} />
        <ProfileStatBox label="Hosted" value={stats.hosted} iconName="ribbon-outline" accentColor="#F59E0B" isDark={isDark} theme={theme} styles={styles} />
        <ProfileStatBox label="Done" value={stats.completed} iconName="checkmark-circle-outline" accentColor="#9333EA" isDark={isDark} theme={theme} styles={styles} />
        <ProfileStatBox label="Cancelled" value={stats.cancelled} iconName="close-circle-outline" accentColor="#EF4444" isDark={isDark} theme={theme} styles={styles} />
      </View>

      <SectionHeader title="Statistics" style={{ marginHorizontal: 20, marginTop: 24, marginBottom: 8 }} />
      {winRateAvailable ? (
        <View style={styles.cardBase}>
          <Text style={styles.progressLabel}>Win Rate</Text>
          <View style={styles.progressBar}>
            <View
              style={[
                styles.progressFill,
                { width: `${Math.min(100, Math.max(5, winRate!))}%`, backgroundColor: "#22C55E" },
              ]}
            />
          </View>
          <Text style={styles.progressValue}>{winRate}%</Text>
        </View>
      ) : (
        <View style={styles.cardBase}>
          <Text style={styles.progressLabel}>Win Rate</Text>
          <Text style={{ fontSize: 13, color: theme.mutedText, marginTop: 4, fontStyle: "italic" }}>
            Coming soon — win tracking will be enabled after matches
          </Text>
        </View>
      )}
      <View style={styles.cardBase}>
        <Text style={styles.progressLabel}>Sportsmanship</Text>
        {stats.sportsmanship !== null ? (
          <>
            <View style={styles.progressBar}>
              <View
                style={[
                  styles.progressFill,
                  { width: `${Math.min(100, (stats.sportsmanship ?? 0) * 20)}%`, backgroundColor: "#9333EA" },
                ]}
              />
            </View>
            <Text style={styles.progressValue}>{(stats.sportsmanship ?? 0).toFixed(1)} / 5</Text>
          </>
        ) : (
          <Text style={{ fontSize: 13, color: theme.mutedText, marginTop: 4, fontStyle: "italic" }}>
            No ratings yet — play matches to earn reviews
          </Text>
        )}
      </View>

      <SectionHeader title="Quick Links" style={{ marginHorizontal: 20, marginTop: 24, marginBottom: 8 }} />
      <TouchableOpacity
        style={styles.linkCard}
        onPress={() => router.push("/notifications" as any)}
      >
        <View style={styles.linkIcon}>
          <Ionicons name="notifications-outline" size={18} color={theme.warning} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.linkTitle}>Notifications</Text>
          <Text style={styles.linkSubtitle}>Join requests for your matches</Text>
        </View>
        <Ionicons name="chevron-forward" size={18} color={theme.border} />
      </TouchableOpacity>

      <TouchableOpacity
        style={styles.linkCard}
        onPress={() => router.push("/match-activity" as any)}
      >
        <View style={styles.linkIcon}>
          <Ionicons name="analytics-outline" size={18} color="#7C3AED" />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.linkTitle}>Match Activity</Text>
          <Text style={styles.linkSubtitle}>History, stats & pending requests</Text>
        </View>
        <Ionicons name="chevron-forward" size={18} color={theme.border} />
      </TouchableOpacity>

      <TouchableOpacity
        style={styles.linkCard}
        onPress={() => router.push("/my-bookings" as any)}
      >
        <View style={styles.linkIcon}>
          <Ionicons name="receipt-outline" size={18} color={theme.success} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.linkTitle}>My Bookings</Text>
          <Text style={styles.linkSubtitle}>View and cancel venue bookings</Text>
        </View>
        <Ionicons name="chevron-forward" size={18} color={theme.border} />
      </TouchableOpacity>

      <TouchableOpacity
        style={styles.linkCard}
        onPress={() => router.push("/my-challenges" as any)}
      >
        <View style={styles.linkIcon}>
          <Ionicons name="trophy-outline" size={18} color="#EAB308" />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.linkTitle}>My Challenges</Text>
          <Text style={styles.linkSubtitle}>View your active and completed challenges</Text>
        </View>
        <Ionicons name="chevron-forward" size={18} color={theme.border} />
      </TouchableOpacity>

      <TouchableOpacity
        style={styles.linkCard}
        onPress={() => router.push("/matchmaking/find-players" as any)}
      >
        <View style={styles.linkIcon}>
          <Ionicons name="sparkles-outline" size={18} color={theme.success} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.linkTitle}>AI Matchmaking</Text>
          <Text style={styles.linkSubtitle}>Find compatible players</Text>
        </View>
        <Ionicons name="chevron-forward" size={18} color={theme.border} />
      </TouchableOpacity>

      {/* Pending Ratings Banner */}
      <PendingRatingBanner
        pendingCount={pendingRatingCount}
        onPress={() => firstPendingMatchId && router.push(`/rate-match/${firstPendingMatchId}` as any)}
      />

      {/* Rating & Reviews Section */}
      <SectionHeader title="Ratings & Reviews" style={{ marginHorizontal: 20, marginTop: 24, marginBottom: 8 }} />
      <TouchableOpacity
        style={styles.linkCard}
        onPress={() => router.push(`/player-reviews/${profile?.id}` as any)}
      >
        <View style={styles.linkIcon}>
          <Ionicons name="star" size={18} color={theme.warning} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.linkTitle}>
            {stats.averageRating > 0
              ? `${stats.averageRating.toFixed(1)} ⭐ — ${stats.reviewCount} review${stats.reviewCount !== 1 ? "s" : ""}`
              : "No ratings yet"}
          </Text>
          <Text style={styles.linkSubtitle}>View all reviews and feedback</Text>
        </View>
        <Ionicons name="chevron-forward" size={18} color={theme.border} />
      </TouchableOpacity>

      {/* Recent Reviews Preview */}
      {recentReviews.length > 0 ? (
        <>
          {recentReviews.map((review) => (
            <RatingCard key={review.id} review={review} />
          ))}
          <TouchableOpacity
            style={{ alignItems: "center", marginVertical: 12, paddingVertical: 8 }}
            onPress={() => router.push(`/player-reviews/${profile?.id}` as any)}
          >
            <Text style={{ color: theme.success, fontWeight: "800", fontSize: 14 }}>
              View all {stats.reviewCount} reviews →
            </Text>
          </TouchableOpacity>
        </>
      ) : (
        <View style={[styles.cardBase, { alignItems: "center", paddingVertical: 20 }]}>
          <Text style={{ color: theme.mutedText, fontSize: 13, fontStyle: "italic" }}>No ratings yet — play matches to earn reviews</Text>
        </View>
      )}

      {/* Account & Security Section */}
      <SectionHeader title="Account & Security" style={{ marginHorizontal: 20, marginTop: 24, marginBottom: 8 }} />
      <TouchableOpacity
        style={styles.linkCard}
        onPress={() => router.push("/blocked-users" as any)}
      >
        <View style={styles.linkIcon}>
          <Ionicons name="shield-half-outline" size={18} color={theme.danger} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.linkTitle}>Blocked Users</Text>
          <Text style={styles.linkSubtitle}>Manage your blocked accounts</Text>
        </View>
        <Ionicons name="chevron-forward" size={18} color={theme.border} />
      </TouchableOpacity>

      <TouchableOpacity
        style={styles.linkCard}
        onPress={() => router.push("/help-support" as any)}
      >
        <View style={styles.linkIcon}>
          <Ionicons name="help-buoy-outline" size={18} color={theme.mutedText} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.linkTitle}>Help & Support</Text>
          <Text style={styles.linkSubtitle}>FAQs and contact options</Text>
        </View>
        <Ionicons name="chevron-forward" size={18} color={theme.border} />
      </TouchableOpacity>

      <TouchableOpacity
        style={styles.linkCard}
        onPress={() => router.push("/legal" as any)}
      >
        <View style={styles.linkIcon}>
          <Ionicons name="document-text-outline" size={18} color="#3B82F6" />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.linkTitle}>Privacy Policy</Text>
          <Text style={styles.linkSubtitle}>How we handle your data</Text>
        </View>
        <Ionicons name="chevron-forward" size={18} color={theme.border} />
      </TouchableOpacity>
    </AppContainer>
  );
}

const getStyles = (theme: any, isDark: boolean) => StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.background },
  header: {
    paddingTop: 50,
    alignItems: "center",
    position: "relative",
  },
  headerCoverImage: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    width: "100%",
    height: 200,
  },
  headerCoverFallback: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    height: 200,
    backgroundColor: isDark ? "#12402A" : theme.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  headerGradient: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    height: 200,
  },
  topRow: {
    width: "100%",
    flexDirection: "row",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    zIndex: 1
  },
  avatar: {
    width: 96,
    height: 96,
    borderRadius: 48,
    backgroundColor: isDark ? "#10281F" : theme.card,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 64,
    overflow: "hidden",
    borderWidth: 4,
    borderColor: theme.background,
    zIndex: 2,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: isDark ? 0.3 : 0.1,
    shadowRadius: 12,
    elevation: 4,
  },
  avatarImage: { width: "100%", height: "100%" },
  avatarText: { fontSize: 28, fontWeight: "900", color: theme.primary },
  name: {
    color: theme.text,
    fontSize: 24,
    fontWeight: "800",
    marginTop: 12,
    zIndex: 1
  },
  profileHandle: {
    color: theme.mutedText,
    fontSize: 14,
    marginTop: 2,
    zIndex: 1,
    fontWeight: "500"
  },
  locationRow: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 8,
    zIndex: 1,
    gap: 4
  },
  location: {
    color: theme.mutedText,
    fontSize: 13,
    fontWeight: "500"
  },
  ratingBadge: {
    flexDirection: "row",
    marginTop: 10,
    alignItems: "center",
    zIndex: 1,
  },
  ratingText: {
    color: theme.text,
    fontSize: 13,
    marginLeft: 4,
    fontWeight: "600"
  },
  bioText: {
    fontSize: 15,
    color: theme.text,
    textAlign: "center",
    marginHorizontal: 32,
    marginTop: 16,
    lineHeight: 22,
  },
  chipRow: {
    flexDirection: "row",
    marginHorizontal: 20,
    gap: 10,
  },
  chipContainer: {
    paddingHorizontal: 16,
    height: 36,
    justifyContent: "center",
    borderRadius: 18,
    borderWidth: 1,
    borderColor: isDark ? "#1F2937" : theme.border,
    backgroundColor: isDark ? "#10281F" : theme.card,
  },
  chipText: {
    fontSize: 13,
    fontWeight: "600",
    color: isDark ? "#E5E7EB" : theme.text,
  },
  statsRow: {
    flexDirection: "row",
    marginHorizontal: 20,
    marginTop: 24,
    justifyContent: "space-between",
    gap: 10,
  },
  statBox: {
    flex: 1,
    backgroundColor: isDark ? "#10281F" : theme.card,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: isDark ? "#1F2937" : theme.border,
    paddingVertical: 16,
    alignItems: "center",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: isDark ? 0.2 : 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  statIconWrapper: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 10,
    backgroundColor: isDark ? "rgba(255,255,255,0.03)" : "#F8FAFC",
    borderWidth: 1,
    borderColor: isDark ? "#1F2937" : theme.border,
  },
  statLabel: {
    fontSize: 12,
    color: theme.mutedText,
    fontWeight: "600",
    marginBottom: 4,
  },
  statValue: {
    fontSize: 20,
    fontWeight: "800",
    color: theme.text,
  },
  statSubLabel: {
    fontSize: 11,
    color: theme.mutedText,
    marginTop: 2,
    fontWeight: "500",
  },
  cardBase: {
    backgroundColor: isDark ? "#10281F" : theme.card,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: isDark ? "#1F2937" : theme.border,
    padding: 16,
    marginHorizontal: 20,
    marginTop: 12,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: isDark ? 0.2 : 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  progressLabel: { fontSize: 13, color: theme.text, marginBottom: 8, fontWeight: "600" },
  progressBar: {
    height: 8,
    backgroundColor: isDark ? "rgba(255,255,255,0.1)" : theme.border,
    borderRadius: 6,
    overflow: "hidden",
  },
  progressFill: { height: "100%", borderRadius: 6 },
  progressValue: {
    alignSelf: "flex-end",
    marginTop: 6,
    fontSize: 12,
    color: theme.mutedText,
    fontWeight: "600",
  },
  linkCard: {
    marginHorizontal: 20,
    marginTop: 10,
    backgroundColor: isDark ? "#10281F" : theme.card,
    borderRadius: 16,
    padding: 16,
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderColor: isDark ? "#1F2937" : theme.border,
    gap: 14,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: isDark ? 0.2 : 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  linkIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: isDark ? "rgba(255,255,255,0.03)" : "#F8FAFC",
    borderWidth: 1,
    borderColor: isDark ? "#1F2937" : theme.border,
  },
  linkTitle: { fontSize: 14, fontWeight: "700", color: theme.text },
  linkSubtitle: { fontSize: 12, color: theme.mutedText, marginTop: 2 },

  setupBanner: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: isDark ? "rgba(245, 158, 11, 0.15)" : "#FEF3C7",
    borderWidth: 1,
    borderColor: isDark ? "rgba(245, 158, 11, 0.3)" : "#FDE68A",
    borderRadius: 16,
    padding: 16,
    marginHorizontal: 20,
    marginTop: 20,
    gap: 12,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: isDark ? 0.2 : 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  setupBannerTextWrap: {
    flex: 1,
  },
  setupBannerTitle: {
    color: isDark ? "#FBBF24" : "#B45309",
    fontSize: 14,
    fontWeight: "700",
  },
  setupBannerSubtitle: {
    color: isDark ? "#FDE68A" : "#D97706",
    fontSize: 12,
    marginTop: 4,
    lineHeight: 16,
  },
  setupBannerBtn: {
    backgroundColor: isDark ? "#D97706" : "#F59E0B",
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 8,
  },
  setupBannerBtnText: {
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "700",
  },
});
