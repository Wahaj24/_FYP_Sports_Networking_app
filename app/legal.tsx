import { Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useState, useEffect } from "react";
import { ActivityIndicator, ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { supabase } from "@/utils/supabase";
import { useTheme } from "@/constants/theme";

const PRIVACY_SECTIONS = [
  {
    title: "1. Information We Collect",
    body: "Sports Matchmaking & Networking Platform collects information you provide directly, such as your name, email address, city, favourite sport, and skill level. We also collect usage data such as matches created, matches joined, and venue bookings to improve your experience.",
  },
  {
    title: "2. How We Use Your Information",
    body: "Your information is used to: match you with compatible players; display your profile to other users within the app; send in-app notifications about match activity; and improve our matchmaking and recommendation systems.",
  },
  {
    title: "3. Data Sharing",
    body: "We do not sell your personal data to third parties. Your profile (name, sport, city, skill level) is visible to other platform users when matchmaking or browsing. You can control your visibility in Privacy Settings.",
  },
  {
    title: "4. Location Data",
    body: "Sports Matchmaking & Networking Platform does not track your precise GPS location. We only use the city you enter in your profile to suggest matches and players. You may update or remove your city at any time.",
  },
  {
    title: "5. Data Retention",
    body: "Your data is retained for as long as your account is active. If you delete your account, all your profile data, match history, and messages will be permanently removed from our systems.",
  },
  {
    title: "6. Security",
    body: "We use industry-standard security practices including encrypted connections (HTTPS/TLS) and secure authentication via Supabase. We regularly review our security practices to protect your information.",
  },
  {
    title: "7. Your Rights",
    body: "You have the right to access, update, and delete your personal data at any time through the app. For questions about your data or to request its removal, contact us at support@sportsmatchmaking.app.",
  },
  {
    title: "8. Children",
    body: "Sports Matchmaking & Networking Platform is intended for users aged 13 and older. We do not knowingly collect data from children under 13. If you believe a child has provided us with personal information, please contact our support team.",
  },
  {
    title: "9. Changes to This Policy",
    body: "We may update this Privacy Policy from time to time. When we make significant changes, we will notify you through the app. Continued use of the app after changes constitutes acceptance of the updated policy.",
  },
  {
    title: "10. Contact",
    body: "For any privacy-related questions or requests, please contact us at support@sportsmatchmaking.app.",
  },
];

const VENDOR_PRIVACY_SECTIONS = [
  {
    title: "1. Venue Data Collection",
    body: "We collect business and venue details you register, including ground/court names, facility addresses, operating hours, uploaded court gallery images, and custom hourly pricing.",
  },
  {
    title: "2. Customer Booking Management",
    body: "We track generated slot details, block/unblock actions, and reservation histories to facilitate correct bookings. Customer profile names and scheduled hours are shared with you solely to facilitate scheduling.",
  },
  {
    title: "3. Business Security & Credentials",
    body: "Your business dashboard logins and billing/revenue reports are protected using robust HTTPS/TLS encryption and secure Supabase token authentication. We do not sell your facility statistics or payouts information to any third parties.",
  },
  {
    title: "4. Venue Map Representation",
    body: "Your registered location addresses are used to present your sports facilities on the interactive player search map, helping nearby players discover and navigate to your venue.",
  },
  {
    title: "5. Data Ownership & Retention",
    body: "You retain full ownership of your venue information. If you close your vendor account, all grounds registries, photo listings, and slot schedules will be permanently wiped from our databases.",
  },
  {
    title: "6. Security Policies",
    body: "We apply regular database audits to ensure your dashboard control credentials and operating details remain completely private.",
  },
];

const TERMS_SECTIONS = [
  {
    title: "1. Acceptance of Terms",
    body: "By using Sports Matchmaking & Networking Platform, you agree to these Terms of Service. If you do not agree, please do not use the app.",
  },
  {
    title: "2. User Accounts",
    body: "You must provide accurate information when creating your account. You are responsible for maintaining the security of your account credentials. You may not use another person's account without permission.",
  },
  {
    title: "3. Acceptable Use",
    body: "You agree not to use Sports Matchmaking & Networking Platform to harass, abuse, or harm other users; post offensive or inappropriate content; misuse the reporting system; or engage in any fraudulent activity.",
  },
  {
    title: "4. Match Conduct",
    body: "Hosts are responsible for providing accurate match details. Players who join a match are expected to show up or cancel in advance. Repeated no-shows may result in account restrictions.",
  },
  {
    title: "5. Venue Bookings",
    body: "Venue booking slots are managed by registered vendors. Sports Matchmaking & Networking Platform is not responsible for venue cancellations, availability changes, or disputes between users and vendors.",
  },
  {
    title: "6. Ratings and Reviews",
    body: "Ratings should reflect honest experiences. Posting false or malicious reviews violates these terms and may result in account suspension.",
  },
  {
    title: "7. Account Termination",
    body: "Sports Matchmaking & Networking Platform reserves the right to suspend or terminate accounts that violate these terms. Users may also delete their own accounts at any time from the Settings screen.",
  },
  {
    title: "8. Disclaimer",
    body: "Sports Matchmaking & Networking Platform is provided as-is. We do not guarantee the accuracy of match listings, venue availability, or player profiles. Use the app at your own discretion.",
  },
  {
    title: "9. Governing Law",
    body: "These terms are governed by the laws of Pakistan. Any disputes will be resolved in accordance with applicable Pakistani law.",
  },
  {
    title: "10. Contact",
    body: "For questions about these terms, contact us at support@sportsmatchmaking.app.",
  },
];

const VENDOR_TERMS_SECTIONS = [
  {
    title: "1. Accuracy of Listings",
    body: "As a registered venue vendor, you are responsible for ensuring all published facility names, supported sport types, available amenities, precise location addresses, and hourly rates are accurate.",
  },
  {
    title: "2. Slot Availability & Integrity",
    body: "By making hourly slots available on the platform, you promise they are fully open for reservation. You may block slots for maintenance, holidays, or offline events, but already confirmed user bookings must be honored.",
  },
  {
    title: "3. Booking Cancellations",
    body: "To build player trust, booking cancellations should only occur under urgent or force majeure conditions. When cancelling, you must specify a valid reason which is visible to the affected player.",
  },
  {
    title: "4. Premise Safety & Upkeep",
    body: "You are solely responsible for keeping registered grounds, fields, and courts in a safe and playable condition. Sports Matchmaking & Networking Platform is not liable for premise injuries or disputes occurring on venue premises.",
  },
  {
    title: "5. Financial Compliance",
    body: "Deceptive pricing or trying to process standard slot bookings offline outside the platform is strictly prohibited and constitutes a violation of these terms.",
  },
  {
    title: "6. Suspensions & Terminations",
    body: "Sports Matchmaking & Networking Platform reserves the right to suspend or terminate vendor dashboard access for venues that consistently break slot availability, receive heavy negative user reports, or list fraudulent rates.",
  },
];

const VENDOR_ABOUT_SECTIONS = [
  {
    title: "Sports Matchmaking & Networking Platform",
    body: "Welcome to the Vendor Dashboard for the Sports Matchmaking & Networking Platform. This dashboard serves as your primary terminal to manage sport complexes, register grounds/courts, publish hourly booking slots, block slots for offline events, and monitor real-time customer reservations.",
  },
  {
    title: "Facilitating Local Sports",
    body: "Our mission is to bridge the gap between enthusiastic sports players and premium sports facilities. By providing a streamlined, automated scheduling system, we help you maximize venue utilization while offering players seamless booking access.",
  },
  {
    title: "Platform Features",
    body: "• Real-time Postgres sync for slot block/unblock actions.\n• Detailed booking log displaying customer info and cancellation reasons.\n• Comprehensive stats grid tracking venue counts and daily/total revenue.",
  },
];

const PLAYER_ABOUT_SECTIONS = [
  {
    title: "Sports Matchmaking & Networking Platform",
    body: "Sports Matchmaking & Networking Platform is your companion for finding players, hosting matches, and reserving sports venues. We make organizing a game as easy as a few taps.",
  },
  {
    title: "Matchmaking & AI Recommendation",
    body: "Discover active players in your city, evaluate skill levels, and invite compatible playmates. Our integrated AI helps match players of similar athletic interests and schedules.",
  },
  {
    title: "Seamless Venue Bookings",
    body: "Browse registered courts, check live hourly availability, and make instant secure reservations. No more back-and-forth phone calls or calendar conflicts.",
  },
];

export default function LegalScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { theme, isDark } = useTheme();
  const styles = getStyles(theme, isDark);
  const { type } = useLocalSearchParams<{ type?: string }>();
  const [role, setRole] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function loadRole() {
      try {
        const { data: { user } } = await supabase.auth.getUser();
        if (user) {
          const { data } = await supabase
            .from("profiles")
            .select("role")
            .eq("id", user.id)
            .single();
          if (data?.role) {
            setRole(data.role);
          }
        }
      } catch (err) {
        console.error(err);
      } finally {
        setLoading(false);
      }
    }
    loadRole();
  }, []);

  if (loading) {
    return (
      <View style={[styles.container, { justifyContent: "center", alignItems: "center", backgroundColor: theme.background }]}>
        <ActivityIndicator size="large" color={theme.primary} />
      </View>
    );
  }

  const isVendor = role === "vendor";
  const isAbout = type === "about";
  const isTerms = type === "terms";
  const isPrivacy = type === "privacy" || (!isTerms && !isAbout);

  let title = "Privacy Policy";
  let sections = isVendor ? VENDOR_PRIVACY_SECTIONS : PRIVACY_SECTIONS;
  let bannerIcon = "shield-checkmark";
  let bannerOutline = "lock-closed-outline";
  let bannerText = isVendor 
    ? "Your business privacy is secure. This policy outlines how your venue inventory and bookings are protected."
    : "Your privacy matters. This policy explains what data we collect and how we use it.";

  if (isTerms) {
    title = "Terms of Service";
    sections = isVendor ? VENDOR_TERMS_SECTIONS : TERMS_SECTIONS;
    bannerIcon = "document-text";
    bannerOutline = "reader-outline";
    bannerText = isVendor
      ? "These terms outline your responsibilities as a venue vendor on our platform."
      : "By using Sports Matchmaking & Networking Platform you agree to these terms. Please read them carefully.";
  } else if (isAbout) {
    title = isVendor ? "About Vendor Dashboard" : "About Sports Matchmaking & Networking Platform";
    sections = isVendor ? VENDOR_ABOUT_SECTIONS : PLAYER_ABOUT_SECTIONS;
    bannerIcon = "information-circle";
    bannerOutline = "information-circle-outline";
    bannerText = isVendor
      ? "Learn more about the Sports Matchmaking & Networking Platform business portal."
      : "Discover how Sports Matchmaking & Networking Platform brings sports enthusiasts and premium venues together.";
  }

  const lastUpdated = "May 2026";

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={() => router.back()}>
          <Ionicons name="arrow-back" size={22} color="#FFFFFF" />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={styles.headerTitle}>{title}</Text>
          <Text style={styles.headerSub}>Last updated: {lastUpdated}</Text>
        </View>
        <View style={styles.headerIcon}>
          <Ionicons name={isPrivacy ? "shield-checkmark" : "document-text"} size={22} color="#FFFFFF" />
        </View>
      </View>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scroll}>
        <View style={styles.introBanner}>
          <Ionicons name={bannerOutline as any} size={22} color={theme.primary} />
          <Text style={styles.introText}>
            {bannerText}
          </Text>
        </View>

        {sections.map((section) => (
          <View key={section.title} style={styles.section}>
            <Text style={styles.sectionTitle}>{section.title}</Text>
            <Text style={styles.sectionBody}>{section.body}</Text>
          </View>
        ))}

        <View style={styles.footer}>
          <Text style={styles.footerText}>
            Sports Matchmaking & Networking Platform © {new Date().getFullYear()} - Created by FYP Team
          </Text>
          <Text style={styles.footerContact}>support@sportsmatchmaking.app</Text>
        </View>

        <View style={{ height: 40 + insets.bottom }} />
      </ScrollView>
    </View>
  );
}

const getStyles = (theme: any, isDark: boolean) => StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.background },
  header: {
    backgroundColor: theme.primary,
    paddingHorizontal: 16,
    paddingBottom: 20,
    paddingTop: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  backBtn: {
    width: 38, height: 38, borderRadius: 19,
    backgroundColor: "rgba(255,255,255,0.2)",
    alignItems: "center", justifyContent: "center",
  },
  headerTitle: { color: "#FFFFFF", fontSize: 18, fontWeight: "800" },
  headerSub: { color: "rgba(255,255,255,0.75)", fontSize: 12, marginTop: 1 },
  headerIcon: {
    width: 38, height: 38, borderRadius: 19,
    backgroundColor: "rgba(255,255,255,0.2)",
    alignItems: "center", justifyContent: "center",
  },

  scroll: { padding: 20 },

  introBanner: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
    backgroundColor: theme.softGreen,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: theme.border,
    padding: 16,
    marginBottom: 20,
  },
  introText: { flex: 1, fontSize: 14, color: theme.text, lineHeight: 20 },

  section: {
    marginBottom: 20,
    backgroundColor: theme.card,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: theme.border,
    padding: 16,
  },
  sectionTitle: {
    fontSize: 14, fontWeight: "800", color: theme.text, marginBottom: 8,
  },
  sectionBody: { fontSize: 14, color: theme.mutedText, lineHeight: 22 },

  footer: {
    marginTop: 12, alignItems: "center", paddingTop: 20,
    borderTopWidth: 1, borderTopColor: theme.border,
  },
  footerText: { fontSize: 12, color: theme.mutedText, fontWeight: "600" },
  footerContact: { fontSize: 12, color: theme.primary, marginTop: 4 },
});

