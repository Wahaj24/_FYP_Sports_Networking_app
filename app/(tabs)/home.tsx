import { getUpcomingMatches } from "@/services/matches";
import { getUnreadNotificationCount } from "@/services/notifications";
import { supabase } from "@/utils/supabase";
import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Animated,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import VendorDashboard from "../vendor/dashboard";

const quickActions = [
  {
    id: "1",
    title: "Join Match",
    subtitle: "Browse active games",
    icon: "search-outline",
    route: "/(tabs)/discover",
    accent: "#0EA5E9",
  },
  {
    id: "2",
    title: "Host Match",
    subtitle: "Create your own game",
    icon: "add-circle-outline",
    route: "/(tabs)/create",
    accent: "#16A34A",
  },
  {
    id: "3",
    title: "Find Players",
    subtitle: "AI player matchmaking",
    icon: "people-outline",
    route: "/matchmaking/find-players",
    accent: "#16A34A",
  },
  {
    id: "3b",
    title: "Team Chat",
    subtitle: "Message players fast",
    icon: "chatbubbles-outline",
    route: "/(tabs)/chat",
    accent: "#6366F1",
  },
  {
    id: "4",
    title: "My Profile",
    subtitle: "Update stats and level",
    icon: "person-outline",
    route: "/(tabs)/profile",
    accent: "#F97316",
  },
  {
    id: "5",
    title: "Book Venue",
    subtitle: "Find & book sports courts",
    icon: "location-outline",
    route: "/venues",
    accent: "#EC4899",
  },
  {
    id: "club",
    title: "Join Club",
    subtitle: "Find academies & groups",
    icon: "business-outline",
    route: "/clubs",
    accent: "#14B8A6",
  },
  {
    id: "coach",
    title: "Find Coach",
    subtitle: "Book training sessions",
    icon: "person-outline",
    route: "/coaches",
    accent: "#F59E0B",
  },
  {
    id: "6",
    title: "My Bookings",
    subtitle: "View & cancel bookings",
    icon: "receipt-outline",
    route: "/my-bookings",
    accent: "#8B5CF6",
  },
  {
    id: "7",
    title: "Challenges",
    subtitle: "Earn points & compete",
    icon: "trophy-outline",
    route: "/challenges",
    accent: "#EAB308",
  },
];

const spotlightMatches = [
  {
    id: "1",
    sport: "Football",
    title: "Sunset Derby",
    time: "Today · 7:30 PM",
    players: "14 / 16 players",
    badge: "Almost Full",
    color: "#0F766E",
  },
  {
    id: "2",
    sport: "Tennis",
    title: "Singles Ladder",
    time: "Tomorrow · 5:00 PM",
    players: "6 / 8 players",
    badge: "Open",
    color: "#2563EB",
  },
  {
    id: "3",
    sport: "Cricket",
    title: "Weekend Knockout",
    time: "Sat · 4:30 PM",
    players: "18 / 22 players",
    badge: "Trending",
    color: "#9333EA",
  },
];

type LiveMatch = {
  id: string;
  sport: string;
  location: string;
  scheduled_at: string;
  current_players: number;
  max_players: number;
};

const venues = [
  { id: "1", name: "Lahore Gymkhana Club", distance: "3.2 km", surface: "Grass" },
  { id: "2", name: "Qaddafi Stadium Sports Complex", distance: "4.8 km", surface: "Synthetic" },
  { id: "3", name: "Jilani Park Sports Ground", distance: "5.5 km", surface: "Hard Court" },
];

const metrics = [
  { id: "1", label: "This Week", value: "4", icon: "flash-outline", color: "#16A34A" },
  { id: "2", label: "Nearby Players", value: "38", icon: "people-outline", color: "#0EA5E9" },
  { id: "3", label: "Win Rate", value: "65%", icon: "stats-chart-outline", color: "#9333EA" },
];

const displayFont = Platform.select({
  ios: "Palatino-Bold",
  android: "serif",
  default: "Rockwell",
});

const headingFont = Platform.select({
  ios: "AvenirNext-DemiBold",
  android: "sans-serif-medium",
  default: "Trebuchet MS",
});

const bodyFont = Platform.select({
  ios: "AvenirNext-Regular",
  android: "sans-serif",
  default: "Gill Sans",
});

export default function Home() {
  const router = useRouter();
  const [role, setRole] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [liveMatches, setLiveMatches] = useState<LiveMatch[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const { width } = useWindowDimensions();
  const isDesktop = width >= 980;
  const isTablet = width >= 680;
  const compactCards = width < 390;
  const sectionAnimations = useRef(
    Array.from({ length: 6 }, () => new Animated.Value(0))
  ).current;

  const lastUserIdRef = useRef<string | null>(null);

  // Optimized initialization: Parallelize user, profile, and initial matches fetch
  useFocusEffect(
    useCallback(() => {
      let active = true;
      const init = async () => {
        try {
          // 1. Get user from cached session (avoids a network round-trip)
          const { data: { session } } = await supabase.auth.getSession();
          const user = session?.user;
          if (!user) {
            // Session not available yet; stay on loading spinner
            return;
          }

          if (!active) return;

          // If the logged-in user has changed, reset state to avoid showing stale UI from previous session
          if (user.id !== lastUserIdRef.current) {
            lastUserIdRef.current = user.id;
            setRole(null);
            setLoading(true);
          }

          // 2. Fetch profile role first (fast primary key lookup)
          const { data: profileRes, error: profileError } = await supabase
            .from('profiles')
            .select('role')
            .eq('id', user.id)
            .single();

          if (!active) return;

          if (profileError) {
            console.error("[Home] Error fetching profile role:", profileError);
            setRole('user');
            setLoading(false);
            return;
          }

          const userRole = profileRes?.role || 'user';
          setRole(userRole);

          if (userRole === 'vendor') {
            // Vendors don't need player matches, so resolve loading immediately
            setLoading(false);
            return;
          }

          // Players need matches and notification count
          const [matchesRes] = await Promise.all([
            getUpcomingMatches(4),
            getUnreadNotificationCount().then((count) => {
              if (active) setUnreadCount(count);
            }),
          ]);

          if (!active) return;

          setLiveMatches((matchesRes.data as LiveMatch[]) ?? []);
          setLoading(false);
        } catch (err) {
          console.error("[Home] Init error:", err);
          if (active) {
            setRole('user');
            setLoading(false);
          }
        }
      };

      init();
      return () => { active = false; };
    }, [])
  );

  // Trigger animations when loading finishes
  useEffect(() => {
    if (!loading) {
      Animated.stagger(100,
        sectionAnimations.map(anim =>
          Animated.timing(anim, {
            toValue: 1,
            duration: 600,
            useNativeDriver: true,
          })
        )
      ).start();
    }
  }, [loading, sectionAnimations]);

  if (loading || role === null) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#F0FDF4' }}>
        <ActivityIndicator size="large" color="#16A34A" />
      </View>
    );
  }

  if (role === 'vendor') {
    return <VendorDashboard />;
  }

  const animatedSectionStyle = (index: number) => ({
    opacity: sectionAnimations[index],
    transform: [
      {
        translateY: sectionAnimations[index].interpolate({
          inputRange: [0, 1],
          outputRange: [22, 0],
        }),
      },
    ],
  });

  const quickCardWidth = compactCards ? "100%" : isDesktop ? "23.8%" : "48.4%";

  return (
    <View style={styles.screen}>
      <View style={styles.bgOrbTop} />
      <View style={styles.bgOrbSide} />

      <ScrollView
        style={styles.container}
        contentContainerStyle={[styles.content, isDesktop && styles.contentDesktop]}
        showsVerticalScrollIndicator={false}
      >
        <Animated.View style={[styles.headerSection, animatedSectionStyle(0)]}>
          <View style={styles.headerTextBlock}>
            <Text style={styles.kicker}>SportsMatch Dashboard</Text>
            <Text style={styles.greeting}>Ready To Own Today?</Text>
            <Text style={styles.subtitle}>
              {liveMatches.length > 0
                ? `${liveMatches.length} upcoming matches available near you.`
                : "Create your first match and invite nearby players."}
            </Text>
          </View>

          <Pressable style={styles.notificationButton} onPress={() => router.push("/notifications" as any)}>
            <Ionicons name="notifications-outline" size={20} color="#0F172A" />
            {unreadCount > 0 && (
              <View style={styles.bellBadge}>
                <Text style={styles.bellBadgeText}>{unreadCount > 9 ? "9+" : unreadCount}</Text>
              </View>
            )}
          </Pressable>
        </Animated.View>

        <Animated.View style={[styles.heroCard, animatedSectionStyle(1)]}>
          <Text style={styles.heroBadge}>Featured Tonight</Text>
          <Text style={styles.heroTitle}>Lahore Legends vs Model Town Mavericks</Text>
          <Text style={styles.heroMeta}>7:30 PM · Football · 6.2 km away · 2 spots left</Text>

          <View style={styles.heroActions}>
            <Pressable
              style={({ pressed }) => [
                styles.heroPrimaryButton,
                pressed && styles.buttonPressed,
              ]}
              onPress={() => router.push("/(tabs)/discover")}
            >
              <Ionicons name="compass-outline" size={16} color="#FFFFFF" />
              <Text style={styles.heroPrimaryText}>Join Match</Text>
            </Pressable>

            <Pressable
              style={({ pressed }) => [
                styles.heroGhostButton,
                pressed && styles.buttonPressed,
              ]}
              onPress={() => router.push("/(tabs)/chat")}
            >
              <Ionicons name="chatbox-ellipses-outline" size={16} color="#0F172A" />
              <Text style={styles.heroGhostText}>Invite Team</Text>
            </Pressable>
          </View>
        </Animated.View>

        <Animated.View style={[styles.metricRow, animatedSectionStyle(2)]}>
          {metrics.map((metric) => (
            <View
              key={metric.id}
              style={[
                styles.metricCard,
                isTablet ? styles.metricCardTablet : styles.metricCardMobile,
              ]}
            >
              <View style={[styles.metricIcon, { backgroundColor: `${metric.color}22` }]}>
                <Ionicons name={metric.icon as any} size={16} color={metric.color} />
              </View>
              <Text style={styles.metricValue}>{metric.value}</Text>
              <Text style={styles.metricLabel}>{metric.label}</Text>
            </View>
          ))}
        </Animated.View>

        <Animated.View style={animatedSectionStyle(3)}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Quick Actions</Text>
            <Text style={styles.sectionHint}>One tap shortcuts</Text>
          </View>

          <View style={styles.quickGrid}>
            {quickActions.map((action) => (
              <Pressable
                key={action.id}
                style={({ pressed }) => [
                  styles.quickCard,
                  { width: quickCardWidth },
                  pressed && styles.quickCardPressed,
                ]}
                onPress={() => router.push(action.route as any)}
              >
                <View style={[styles.quickIconWrap, { backgroundColor: `${action.accent}1E` }]}>
                  <Ionicons name={action.icon as any} size={20} color={action.accent} />
                </View>
                <Text style={styles.quickTitle}>{action.title}</Text>
                <Text style={styles.quickSubtitle}>{action.subtitle}</Text>
              </Pressable>
            ))}
          </View>
        </Animated.View>

        <Animated.View style={animatedSectionStyle(4)}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Spotlight Matches</Text>
            <Text style={styles.sectionHint}>High energy games</Text>
          </View>

          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            {(liveMatches.length > 0
              ? liveMatches.map((match, index) => ({
                id: match.id,
                sport: match.sport,
                title: `${match.sport} Match`,
                time: new Date(match.scheduled_at).toLocaleString(),
                players: `${match.current_players} / ${match.max_players} players`,
                badge: "Open",
                color: ["#0F766E", "#2563EB", "#9333EA", "#F97316"][index % 4],
              }))
              : spotlightMatches
            ).map((match) => (
              <View key={match.id} style={[styles.matchCard, { borderColor: `${match.color}44` }]}>
                <View style={[styles.matchPill, { backgroundColor: `${match.color}1F` }]}>
                  <Text style={[styles.matchPillText, { color: match.color }]}>{match.sport}</Text>
                </View>
                <Text style={styles.matchTitle}>{match.title}</Text>
                <Text style={styles.matchMeta}>{match.time}</Text>
                <Text style={styles.matchPlayers}>{match.players}</Text>
                <Text style={[styles.matchBadge, { color: match.color }]}>{match.badge}</Text>
              </View>
            ))}
          </ScrollView>
        </Animated.View>

        <Animated.View style={[styles.venueSection, animatedSectionStyle(5)]}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Nearby Venues</Text>
            <Text style={styles.sectionHint}>Best places around you</Text>
          </View>

          {venues.map((venue) => (
            <Pressable
              key={venue.id}
              style={({ pressed }) => [
                styles.venueItem,
                pressed && styles.quickCardPressed,
              ]}
              onPress={() => router.push('/venues' as any)}
            >
              <View style={styles.venueMarker}>
                <Ionicons name="location" size={14} color="#0F766E" />
              </View>
              <View style={styles.venueContent}>
                <Text style={styles.venueName}>{venue.name}</Text>
                <Text style={styles.venueMeta}>
                  {venue.distance} away · {venue.surface}
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color="#94A3B8" />
            </Pressable>
          ))}
        </Animated.View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: "#EEF8F0",
  },

  bgOrbTop: {
    position: "absolute",
    top: -130,
    right: -40,
    width: 280,
    height: 280,
    borderRadius: 140,
    backgroundColor: "#D9FBE5",
  },

  bgOrbSide: {
    position: "absolute",
    bottom: 200,
    left: -110,
    width: 220,
    height: 220,
    borderRadius: 110,
    backgroundColor: "#D9ECFF",
  },

  container: {
    flex: 1,
  },

  content: {
    paddingHorizontal: 18,
    paddingTop: 18,
    paddingBottom: 120,
  },

  contentDesktop: {
    maxWidth: 1120,
    alignSelf: "center",
    width: "100%",
  },

  headerSection: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    marginBottom: 16,
  },

  headerTextBlock: {
    flex: 1,
    paddingRight: 12,
  },

  kicker: {
    color: "#166534",
    fontSize: 12,
    letterSpacing: 1,
    textTransform: "uppercase",
    fontFamily: headingFont,
  },

  greeting: {
    color: "#0F172A",
    fontSize: 32,
    lineHeight: 36,
    marginTop: 6,
    fontFamily: displayFont,
  },

  subtitle: {
    color: "#3F5B4A",
    fontSize: 14,
    marginTop: 8,
    maxWidth: 280,
    fontFamily: bodyFont,
  },

  notificationButton: {
    width: 42,
    height: 42,
    flexShrink: 0,
    alignSelf: "flex-start",
    marginTop: 2,
    borderRadius: 21,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "#D1E7D8",
    shadowColor: "#0F172A",
    shadowOpacity: 0.08,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 3,
  },

  heroCard: {
    backgroundColor: "#113A2D",
    borderRadius: 24,
    padding: 18,
    marginBottom: 18,
    borderWidth: 1,
    borderColor: "#1E5D48",
  },

  heroBadge: {
    alignSelf: "flex-start",
    fontSize: 11,
    color: "#FDF4C8",
    backgroundColor: "#1D5C47",
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 4,
    fontFamily: headingFont,
    overflow: "hidden",
  },

  heroTitle: {
    color: "#FFFFFF",
    fontSize: 24,
    lineHeight: 28,
    marginTop: 12,
    fontFamily: displayFont,
  },

  heroMeta: {
    color: "#BEE9D4",
    marginTop: 8,
    fontSize: 13,
    fontFamily: bodyFont,
  },

  heroActions: {
    flexDirection: "row",
    marginTop: 16,
  },

  heroPrimaryButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    flex: 1,
    backgroundColor: "#16A34A",
    borderRadius: 12,
    paddingVertical: 12,
    marginRight: 8,
  },

  heroPrimaryText: {
    color: "#FFFFFF",
    fontSize: 14,
    marginLeft: 6,
    fontFamily: headingFont,
  },

  heroGhostButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    flex: 1,
    backgroundColor: "#ECFDF5",
    borderRadius: 12,
    paddingVertical: 12,
    marginLeft: 8,
  },

  heroGhostText: {
    color: "#0F172A",
    fontSize: 14,
    marginLeft: 6,
    fontFamily: headingFont,
  },

  metricRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 22,
  },

  metricCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    paddingVertical: 14,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: "#DDEAE0",
  },

  metricCardTablet: {
    width: "32%",
  },

  metricCardMobile: {
    width: "32%",
  },

  metricIcon: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },

  metricValue: {
    fontSize: 22,
    color: "#0F172A",
    marginTop: 10,
    fontFamily: displayFont,
  },

  metricLabel: {
    fontSize: 12,
    color: "#64748B",
    marginTop: 2,
    fontFamily: bodyFont,
  },

  sectionHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 10,
  },

  sectionTitle: {
    fontSize: 19,
    color: "#0F172A",
    fontFamily: headingFont,
  },

  sectionHint: {
    fontSize: 12,
    color: "#64748B",
    fontFamily: bodyFont,
  },

  quickGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    marginBottom: 18,
  },

  quickCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#DDEAE0",
    padding: 14,
    marginBottom: 10,
  },

  quickCardPressed: {
    opacity: 0.88,
    transform: [{ scale: 0.99 }],
  },

  quickIconWrap: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
  },

  quickTitle: {
    marginTop: 10,
    fontSize: 15,
    color: "#0F172A",
    fontFamily: headingFont,
  },

  quickSubtitle: {
    marginTop: 4,
    fontSize: 12,
    color: "#64748B",
    fontFamily: bodyFont,
  },

  matchCard: {
    width: 196,
    backgroundColor: "#FFFFFF",
    borderRadius: 18,
    padding: 14,
    marginRight: 10,
    borderWidth: 1,
  },

  matchPill: {
    alignSelf: "flex-start",
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },

  matchPillText: {
    fontSize: 11,
    fontFamily: headingFont,
  },

  matchTitle: {
    fontSize: 17,
    marginTop: 12,
    color: "#0F172A",
    fontFamily: headingFont,
  },

  matchMeta: {
    fontSize: 12,
    color: "#64748B",
    marginTop: 6,
    fontFamily: bodyFont,
  },

  matchPlayers: {
    marginTop: 10,
    fontSize: 13,
    color: "#0F172A",
    fontFamily: bodyFont,
  },

  matchBadge: {
    marginTop: 7,
    fontSize: 12,
    fontFamily: headingFont,
  },

  venueSection: {
    marginTop: 18,
  },

  venueItem: {
    backgroundColor: "#FFFFFF",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#DDEAE0",
    padding: 12,
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 10,
  },

  venueMarker: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: "#CCFBF1",
    alignItems: "center",
    justifyContent: "center",
    marginRight: 10,
  },

  venueContent: {
    flex: 1,
  },

  venueName: {
    fontSize: 14,
    color: "#0F172A",
    fontFamily: headingFont,
  },

  venueMeta: {
    marginTop: 2,
    fontSize: 12,
    color: "#64748B",
    fontFamily: bodyFont,
  },

  buttonPressed: {
    opacity: 0.9,
  },

  bellBadge: {
    position: "absolute",
    top: -4,
    right: -4,
    backgroundColor: "#DC2626",
    borderRadius: 10,
    minWidth: 18,
    height: 18,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 4,
    borderWidth: 2,
    borderColor: "#FFFFFF",
  },
  bellBadgeText: {
    color: "#FFFFFF",
    fontSize: 10,
    fontWeight: "800",
  },
});
