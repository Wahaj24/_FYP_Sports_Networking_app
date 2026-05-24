import { getUpcomingMatches } from "@/services/matches";
import { getUnreadNotificationCount } from "@/services/notifications";
import { getVenues, type Venue } from "@/services/venues";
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
import { useTheme, Colors } from "@/constants/theme";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import VendorDashboard from "../vendor/dashboard";

const quickActions = [
  {
    id: "1",
    title: "Join Match",
    subtitle: "Browse active games",
    icon: "search-outline",
    route: "/(tabs)/discover",
    accent: "#00A86B",
  },
  {
    id: "2",
    title: "Host Match",
    subtitle: "Create your own game",
    icon: "add-circle-outline",
    route: "/(tabs)/create",
    accent: "#00A86B",
  },
  {
    id: "3",
    title: "Find Players",
    subtitle: "AI player matchmaking",
    icon: "people-outline",
    route: "/matchmaking/find-players",
    accent: "#00A86B",
  },
  {
    id: "5",
    title: "Book Venue",
    subtitle: "Find & book courts",
    icon: "location-outline",
    route: "/venues",
    accent: "#00A86B",
  },
  {
    id: "3b",
    title: "Team Chat",
    subtitle: "Message players fast",
    icon: "chatbubbles-outline",
    route: "/(tabs)/chat",
    accent: "#064E3B",
  },
  {
    id: "6",
    title: "My Bookings",
    subtitle: "View & cancel bookings",
    icon: "receipt-outline",
    route: "/my-bookings",
    accent: "#064E3B",
  },
  {
    id: "club",
    title: "Join Club",
    subtitle: "Find academies & groups",
    icon: "business-outline",
    route: "/clubs",
    accent: "#064E3B",
  },
  {
    id: "coach",
    title: "Find Coach",
    subtitle: "Book training sessions",
    icon: "person-outline",
    route: "/coaches",
    accent: "#FACC15",
  },
  {
    id: "7",
    title: "Challenges",
    subtitle: "Earn points & compete",
    icon: "trophy-outline",
    route: "/challenges",
    accent: "#FACC15",
  },
  {
    id: "4",
    title: "My Profile",
    subtitle: "Update stats and level",
    icon: "person-outline",
    route: "/(tabs)/profile",
    accent: "#064E3B",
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

const displayFont = Platform.select({
  ios: "System",
  android: "sans-serif-medium",
  default: "System",
});

const headingFont = Platform.select({
  ios: "System",
  android: "sans-serif-medium",
  default: "System",
});

const bodyFont = Platform.select({
  ios: "System",
  android: "sans-serif",
  default: "System",
});

const getSportIcon = (sport: string): any => {
  const s = sport.toLowerCase();
  if (s.includes("football") || s.includes("soccer")) return "football-outline";
  if (s.includes("cricket")) return "tennisball-outline";
  if (s.includes("tennis")) return "tennisball-outline";
  if (s.includes("basketball")) return "basketball-outline";
  if (s.includes("badminton")) return "stats-chart-outline";
  if (s.includes("volleyball")) return "football-outline";
  return "play-circle-outline";
};

export default function Home() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { theme, isDark } = useTheme();
  const styles = getStyles(theme, isDark);
  const [role, setRole] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [liveMatches, setLiveMatches] = useState<LiveMatch[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [userName, setUserName] = useState<string | null>(null);
  const [realVenues, setRealVenues] = useState<Venue[]>([]);
  const { width } = useWindowDimensions();
  const isDesktop = width >= 980;
  const isTablet = width >= 680;
  const sectionAnimations = useRef(
    Array.from({ length: 4 }, () => new Animated.Value(0))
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

          // 2. Fetch profile role and name first (fast primary key lookup)
          const { data: profileRes, error: profileError } = await supabase
            .from('profiles')
            .select('role, full_name, username')
            .eq('id', user.id)
            .single();

          if (!active) return;

          if (profileError) {
            console.error("[Home] Error fetching profile role:", profileError);
            setRole('user');
            setLoading(false);
            return;
          }

          if (profileRes) {
            setUserName(profileRes.full_name || profileRes.username || 'Player');
          }

          const userRole = profileRes?.role || 'user';
          setRole(userRole);

          if (userRole === 'vendor') {
            // Vendors don't need player matches, so resolve loading immediately
            setLoading(false);
            return;
          }

          // Players need matches, venues, and notification count
          const [matchesRes, venuesRes] = await Promise.all([
            getUpcomingMatches(4),
            getVenues(),
            getUnreadNotificationCount().then((count) => {
              if (active) setUnreadCount(count);
            }),
          ]);

          if (!active) return;

          setLiveMatches((matchesRes.data as LiveMatch[]) ?? []);
          setRealVenues(venuesRes.slice(0, 3));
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
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: theme.background }}>
        <ActivityIndicator size="large" color={theme.primary} />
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

  const quickCardWidth = isDesktop ? "23.8%" : isTablet ? "31.5%" : "48.5%";

  return (
    <View style={styles.screen}>
      <View style={styles.bgOrbTop} />
      <View style={styles.bgOrbSide} />

      <ScrollView
        style={styles.container}
        contentContainerStyle={[styles.content, { paddingTop: Math.max(20, insets.top) }, isDesktop && styles.contentDesktop]}
        showsVerticalScrollIndicator={false}
      >
        {/* COMPACT BRAND HEADER ROW */}
        <Animated.View style={[styles.headerRow, animatedSectionStyle(0)]}>
          <View style={styles.brandContainer}>
            <Ionicons name="football-outline" size={24} color={theme.primary} style={{ marginRight: 6 }} />
            <Text
              allowFontScaling={false}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.82}
              style={styles.brandText}
            >
              Sports Matchmaking & Networking
            </Text>
          </View>
          <Pressable style={styles.notificationButton} onPress={() => router.push("/notifications" as any)}>
            <Ionicons name="notifications-outline" size={22} color={theme.text} />
            {unreadCount > 0 && (
              <View style={styles.bellBadge}>
                <Text allowFontScaling={false} style={styles.bellBadgeText}>{unreadCount > 9 ? "9+" : unreadCount}</Text>
              </View>
            )}
          </Pressable>
        </Animated.View>

        {/* 1. PREMIUM HERO SECTION */}
        <Animated.View style={[styles.heroCard, animatedSectionStyle(0)]}>
          <View style={styles.heroTextContainer}>
            <View style={styles.heroGreetingRow}>
              <Text allowFontScaling={false} style={styles.heroGreeting}>Hi, {userName || "Player"}! 👋</Text>
              <View style={styles.liveIndicatorContainer}>
                <View style={styles.liveIndicatorDot} />
                <Text allowFontScaling={false} style={styles.liveIndicatorText}>
                  {liveMatches.length > 0 ? `${liveMatches.length} open` : "No matches"}
                </Text>
              </View>
            </View>
            <Text allowFontScaling={false} style={styles.heroHeading}>Ready for your next match?</Text>
            <Text allowFontScaling={false} style={styles.heroSubtitle}>
              Join games, connect with players, and book venues from one place.
            </Text>
          </View>
          
          <View style={styles.heroActions}>
            <Pressable 
              style={({ pressed }) => [
                styles.heroButtonPrimary,
                pressed && styles.buttonPressed
              ]}
              onPress={() => router.push("/(tabs)/discover")}
            >
              <Ionicons name="people" size={16} color="#FFFFFF" style={{ marginRight: 6 }} />
              <Text allowFontScaling={false} style={styles.heroButtonTextPrimary}>Find Players</Text>
            </Pressable>
            
            <Pressable 
              style={({ pressed }) => [
                styles.heroButtonSecondary,
                pressed && styles.buttonPressed
              ]}
              onPress={() => router.push("/(tabs)/create")}
            >
              <Ionicons name="add-circle" size={16} color={isDark ? '#86EFAC' : '#00A86B'} style={{ marginRight: 6 }} />
              <Text allowFontScaling={false} style={styles.heroButtonTextSecondary}>Create Match</Text>
            </Pressable>
          </View>
        </Animated.View>

        {/* 2. SMART QUICK ACTIONS */}
        <Animated.View style={animatedSectionStyle(1)}>
          <View style={styles.sectionHeader}>
            <Text allowFontScaling={false} style={styles.sectionTitle}>What would you like to do?</Text>
          </View>

          <View style={styles.quickGrid}>
            {quickActions.map((action) => {
              const activeAccent = isDark
                ? (action.accent === "#00A86B" ? theme.primary : action.accent === "#064E3B" ? theme.primaryDark : action.accent)
                : action.accent;
              return (
                <Pressable
                  key={action.id}
                  style={({ pressed }) => [
                    styles.quickCard,
                    { width: quickCardWidth },
                    pressed && styles.quickCardPressed,
                  ]}
                  onPress={() => router.push(action.route as any)}
                >
                  <View style={[styles.quickIconWrap, { backgroundColor: `${activeAccent}14` }]}>
                    <Ionicons name={action.icon as any} size={18} color={activeAccent} />
                  </View>
                  <Text allowFontScaling={false} style={styles.quickTitle}>{action.title}</Text>
                  <Text allowFontScaling={false} style={styles.quickSubtitle}>{action.subtitle}</Text>
                </Pressable>
              );
            })}
          </View>
        </Animated.View>

        {/* 3. OPEN MATCHES SECTION */}
        <Animated.View style={[styles.matchesSection, animatedSectionStyle(2)]}>
          <View style={styles.sectionHeader}>
            <Text allowFontScaling={false} style={styles.sectionTitle}>Open Matches</Text>
          </View>

          {liveMatches.length > 0 ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.matchesScrollContent}>
              {liveMatches.map((match) => {
                const dateObj = new Date(match.scheduled_at);
                const formattedDate = dateObj.toLocaleDateString('en-US', {
                  weekday: 'short',
                  month: 'short',
                  day: 'numeric',
                });
                const formattedTime = dateObj.toLocaleTimeString('en-US', {
                  hour: '2-digit',
                  minute: '2-digit',
                });

                return (
                  <Pressable
                    key={match.id}
                    style={({ pressed }) => [
                      styles.matchCard,
                      pressed && styles.quickCardPressed
                    ]}
                    onPress={() => router.push(`/match/${match.id}` as any)}
                  >
                    <View style={styles.matchCardHeader}>
                      <View style={[styles.sportBadge, { backgroundColor: isDark ? 'rgba(34, 197, 94, 0.15)' : '#E8F8EF' }]}>
                        <Ionicons name={getSportIcon(match.sport)} size={12} color={theme.primary} style={{ marginRight: 4 }} />
                        <Text allowFontScaling={false} style={[styles.sportBadgeText, { color: isDark ? '#86EFAC' : '#00A86B' }]}>{match.sport}</Text>
                      </View>
                      <View style={[styles.statusBadge, { backgroundColor: isDark ? 'rgba(34, 197, 94, 0.1)' : '#EBF2EE' }]}>
                        <Text allowFontScaling={false} style={[styles.statusBadgeText, { color: theme.primary }]}>Open</Text>
                      </View>
                    </View>

                    <Text allowFontScaling={false} style={styles.matchCardTitle} numberOfLines={1}>
                      {match.sport} Match
                    </Text>

                    <View style={styles.matchMetaRow}>
                      <Ionicons name="time-outline" size={14} color={theme.mutedText} style={{ marginRight: 4 }} />
                      <Text allowFontScaling={false} style={styles.matchMetaText}>{`${formattedDate} · ${formattedTime}`}</Text>
                    </View>

                    <View style={styles.matchPlayersRow}>
                      <Ionicons name="people-outline" size={14} color={theme.mutedText} style={{ marginRight: 4 }} />
                      <Text allowFontScaling={false} style={styles.matchPlayersText}>
                        {match.current_players} / {match.max_players} players
                      </Text>
                    </View>

                    <View style={styles.matchCardDivider} />

                    <View style={styles.matchCardFooter}>
                      <Text allowFontScaling={false} style={styles.matchCardCtaText}>View Match</Text>
                      <Ionicons name="chevron-forward" size={14} color={theme.primary} />
                    </View>
                  </Pressable>
                );
              })}
            </ScrollView>
          ) : (
            <View style={styles.emptyStateCard}>
              <Ionicons name="calendar-outline" size={32} color={theme.mutedText} style={{ marginBottom: 8 }} />
              <Text allowFontScaling={false} style={styles.emptyStateText}>
                No open matches yet. Host a match and invite players.
              </Text>
            </View>
          )}
        </Animated.View>

        {/* 4. AVAILABLE VENUES SECTION */}
        <Animated.View style={[styles.venueSection, animatedSectionStyle(3)]}>
          <View style={styles.sectionHeader}>
            <View>
              <Text allowFontScaling={false} style={styles.sectionTitle}>Available Venues</Text>
              <Text allowFontScaling={false} style={styles.sectionSubtitle}>Book courts and grounds</Text>
            </View>
          </View>

          {realVenues.length > 0 ? (
            realVenues.map((venue) => {
              const detailsArray = [];
              if (venue.sports && venue.sports.length > 0) {
                detailsArray.push(venue.sports.slice(0, 2).join(', '));
              }
              if (venue.surface_type) {
                detailsArray.push(venue.surface_type);
              }
              const detailsText = detailsArray.join(' · ');

              return (
                <Pressable
                  key={venue.id}
                  style={({ pressed }) => [
                    styles.venueItem,
                    pressed && styles.quickCardPressed,
                  ]}
                  onPress={() => router.push(`/venues/${venue.id}` as any)}
                >
                  <View style={styles.venueMarker}>
                    <Ionicons name="location" size={16} color={theme.primary} />
                  </View>
                  <View style={styles.venueContent}>
                    <Text allowFontScaling={false} style={styles.venueName}>{venue.name}</Text>
                    <Text allowFontScaling={false} style={styles.venueMeta}>
                      {venue.city}{detailsText ? ` · ${detailsText}` : ''}
                      {venue.price_per_hour ? ` · $${venue.price_per_hour}/hr` : ''}
                    </Text>
                  </View>
                  <View style={styles.venueArrowWrap}>
                    <Ionicons name="chevron-forward" size={18} color={theme.primary} />
                  </View>
                </Pressable>
              );
            })
          ) : (
            <View style={styles.emptyStateCard}>
              <Ionicons name="business-outline" size={32} color={theme.mutedText} style={{ marginBottom: 8 }} />
              <Text allowFontScaling={false} style={styles.emptyStateText}>No venues available yet.</Text>
            </View>
          )}
        </Animated.View>
      </ScrollView>
    </View>
  );
}

const getStyles = (theme: typeof Colors.light, isDark: boolean) => StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: theme.background,
  },

  bgOrbTop: {
    position: "absolute",
    top: -130,
    right: -40,
    width: 280,
    height: 280,
    borderRadius: 140,
    backgroundColor: theme.softGreen,
  },

  bgOrbSide: {
    position: "absolute",
    bottom: 200,
    left: -110,
    width: 220,
    height: 220,
    borderRadius: 110,
    backgroundColor: isDark ? "rgba(34, 197, 94, 0.03)" : "#E0F2FE",
  },

  container: {
    flex: 1,
  },

  content: {
    paddingHorizontal: 18,
    paddingTop: 18,
    paddingBottom: 140,
  },

  contentDesktop: {
    maxWidth: 1120,
    alignSelf: "center",
    width: "100%",
  },

  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 20,
  },

  brandContainer: {
    flexDirection: "row",
    alignItems: "center",
    flex: 1,
    minWidth: 0,
    marginRight: 12,
  },

  brandText: {
    flexShrink: 1,
    fontSize: 16,
    fontWeight: "800",
    color: theme.text,
    fontFamily: displayFont,
    letterSpacing: 0,
  },

  notificationButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: theme.card,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: theme.border,
    shadowColor: isDark ? "#000000" : "#111827",
    shadowOpacity: isDark ? 0.2 : 0.05,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },

  bellBadge: {
    position: "absolute",
    top: -2,
    right: -2,
    backgroundColor: theme.danger,
    borderRadius: 9,
    minWidth: 18,
    height: 18,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 4,
    borderWidth: 2,
    borderColor: theme.card,
  },

  bellBadgeText: {
    color: "#FFFFFF",
    fontSize: 9,
    fontWeight: "800",
  },

  // 1. PREMIUM HERO SECTION STYLES
  heroCard: {
    backgroundColor: theme.softGreen,
    borderRadius: 20,
    padding: 16,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: isDark ? "rgba(34, 197, 94, 0.2)" : "#C2ECD4",
    shadowColor: theme.primary,
    shadowOpacity: isDark ? 0.15 : 0.06,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
    elevation: 4,
  },

  heroTextContainer: {
    marginBottom: 16,
  },

  heroGreetingRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    flexWrap: "wrap",
    marginBottom: 6,
  },

  liveIndicatorContainer: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: isDark ? "rgba(34, 197, 94, 0.2)" : "rgba(0, 168, 107, 0.12)",
    borderRadius: 99,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderWidth: 1,
    borderColor: isDark ? "rgba(34, 197, 94, 0.3)" : "rgba(0, 168, 107, 0.2)",
  },

  liveIndicatorDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: isDark ? "#86EFAC" : "#00A86B",
    marginRight: 4,
  },

  liveIndicatorText: {
    fontSize: 10,
    fontWeight: "700",
    color: isDark ? "#86EFAC" : "#00A86B",
    fontFamily: headingFont,
  },

  heroGreeting: {
    fontSize: 13,
    fontWeight: "700",
    color: isDark ? "#86EFAC" : "#047857",
    fontFamily: headingFont,
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },

  heroHeading: {
    fontSize: 22,
    lineHeight: 28,
    fontWeight: "800",
    color: isDark ? "#FFFFFF" : "#064E3B",
    marginTop: 6,
    fontFamily: displayFont,
  },

  heroSubtitle: {
    fontSize: 12,
    lineHeight: 16,
    color: isDark ? "#A7F3D0" : "#047857",
    marginTop: 6,
    fontFamily: bodyFont,
  },

  heroActions: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    marginHorizontal: -4,
  },

  heroButtonPrimary: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    flex: 1,
    minWidth: 110,
    backgroundColor: theme.primary,
    borderRadius: 12,
    paddingVertical: 12,
    marginHorizontal: 4,
    marginBottom: 8,
    shadowColor: theme.primary,
    shadowOpacity: 0.2,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
    elevation: 3,
  },

  heroButtonTextPrimary: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "700",
    fontFamily: headingFont,
  },

  heroButtonSecondary: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    flex: 1,
    minWidth: 110,
    backgroundColor: isDark ? "rgba(34, 197, 94, 0.15)" : "#FFFFFF",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: isDark ? "rgba(34, 197, 94, 0.3)" : "#A7F3D0",
    paddingVertical: 12,
    marginHorizontal: 4,
    marginBottom: 8,
  },

  heroButtonTextSecondary: {
    color: isDark ? '#86EFAC' : '#00A86B',
    fontSize: 13,
    fontWeight: "700",
    fontFamily: headingFont,
  },

  buttonPressed: {
    opacity: 0.85,
    transform: [{ scale: 0.98 }],
  },

  // 2. SMART QUICK ACTIONS STYLES
  sectionHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 12,
    marginTop: 4,
  },

  sectionTitle: {
    fontSize: 16,
    fontWeight: "800",
    color: theme.text,
    fontFamily: headingFont,
  },

  sectionSubtitle: {
    fontSize: 12,
    color: theme.mutedText,
    fontFamily: bodyFont,
    marginTop: 2,
  },

  quickGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    marginBottom: 20,
  },

  quickCard: {
    backgroundColor: theme.card,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: theme.border,
    padding: 12,
    marginBottom: 12,
    shadowColor: isDark ? "#000000" : "#111827",
    shadowOpacity: isDark ? 0.08 : 0.03,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
    elevation: 2,
  },

  quickCardPressed: {
    opacity: 0.9,
    transform: [{ scale: 0.98 }],
  },

  quickIconWrap: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
  },

  quickTitle: {
    marginTop: 8,
    fontSize: 13,
    fontWeight: "700",
    color: theme.text,
    fontFamily: headingFont,
  },

  quickSubtitle: {
    marginTop: 4,
    fontSize: 10,
    color: theme.mutedText,
    fontFamily: bodyFont,
    lineHeight: 12,
  },

  // 4. OPEN MATCHES STYLES
  matchesSection: {
    marginTop: 16,
  },

  matchesScrollContent: {
    paddingRight: 18,
    paddingBottom: 8,
  },

  matchCard: {
    width: 240,
    backgroundColor: theme.card,
    borderRadius: 20,
    padding: 18,
    marginRight: 14,
    borderWidth: 1,
    borderColor: theme.border,
    shadowColor: isDark ? "#000000" : "#111827",
    shadowOpacity: isDark ? 0.12 : 0.04,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 3,
    marginBottom: 12,
  },

  matchCardHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 12,
  },

  sportBadge: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: 99,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },

  sportBadgeText: {
    fontSize: 11,
    fontWeight: "700",
    fontFamily: headingFont,
    textTransform: "capitalize",
  },

  statusBadge: {
    borderRadius: 99,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },

  statusBadgeText: {
    fontSize: 10,
    fontWeight: "700",
    fontFamily: headingFont,
  },

  matchCardTitle: {
    fontSize: 16,
    fontWeight: "800",
    color: theme.text,
    fontFamily: headingFont,
    marginBottom: 8,
  },

  matchMetaRow: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 6,
  },

  matchMetaText: {
    fontSize: 12,
    color: theme.mutedText,
    fontFamily: bodyFont,
  },

  matchPlayersRow: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 14,
  },

  matchPlayersText: {
    fontSize: 12,
    color: theme.mutedText,
    fontFamily: bodyFont,
  },

  matchCardDivider: {
    height: 1,
    backgroundColor: theme.border,
    marginBottom: 12,
  },

  matchCardFooter: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },

  matchCardCtaText: {
    fontSize: 13,
    fontWeight: "700",
    color: theme.primary,
    fontFamily: headingFont,
  },

  // 5. AVAILABLE VENUES STYLES
  venueSection: {
    marginTop: 16,
  },

  venueItem: {
    backgroundColor: theme.card,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: theme.border,
    padding: 16,
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 12,
    shadowColor: isDark ? "#000000" : "#111827",
    shadowOpacity: isDark ? 0.08 : 0.02,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
    elevation: 2,
  },

  venueMarker: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: isDark ? "rgba(34, 197, 94, 0.15)" : "#E8F8EF",
    alignItems: "center",
    justifyContent: "center",
    marginRight: 14,
  },

  venueContent: {
    flex: 1,
  },

  venueName: {
    fontSize: 15,
    fontWeight: "700",
    color: theme.text,
    fontFamily: headingFont,
  },

  venueMeta: {
    marginTop: 4,
    fontSize: 12,
    color: theme.mutedText,
    fontFamily: bodyFont,
  },

  venueArrowWrap: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: isDark ? "rgba(255,255,255,0.03)" : "#F3F4F6",
    alignItems: "center",
    justifyContent: "center",
  },

  // EMPTY STATE STYLES
  emptyStateCard: {
    padding: 24,
    backgroundColor: theme.card,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    borderColor: theme.border,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    marginVertical: 4,
  },

  emptyStateText: {
    color: theme.mutedText,
    fontFamily: bodyFont,
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 18,
  },
});
