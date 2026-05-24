import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useState, useEffect } from "react";
import {
  ActivityIndicator,
  Linking,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { supabase } from "@/utils/supabase";
import { useTheme } from "@/constants/theme";

const SUPPORT_EMAIL = "support@sportsmatchmaking.app";

type FAQ = { q: string; a: string };

const FAQS: FAQ[] = [
  {
    q: "How do I create a match?",
    a: "Tap the + Create tab at the bottom of the screen. Fill in the sport, location, date, time, skill level, and number of players. Tap Publish to make the match visible to other players.",
  },
  {
    q: "How do I join a match?",
    a: "Go to the Discover tab and browse available matches. Tap on any match card to view details and tap Join Match to send a join request. The host will accept or decline your request.",
  },
  {
    q: "How do I book a venue?",
    a: "Go to Venues from the Home screen. Find a venue and tap it to view available time slots. Select a slot and tap Book to confirm your booking.",
  },
  {
    q: "How do I find players to invite?",
    a: "Open any match you are hosting and tap Find Players or use the AI Matchmaking feature from the Messages tab. You can also search players by name or city in the Messages tab.",
  },
  {
    q: "How do I accept or reject a join request?",
    a: "Go to the Notifications screen. Any pending join requests will appear there. Tap Accept to add the player to your match or Reject to decline.",
  },
  {
    q: "How do I cancel a match?",
    a: "Open the match from the Home or Match Activity screen. Scroll down and tap Cancel Match. You will be asked to provide a reason which is shared with all participants.",
  },
  {
    q: "Why is my profile not showing in Discover?",
    a: "Make sure your profile is complete with a city, sport, and skill level. Also check Privacy Settings to ensure your profile visibility is turned on.",
  },
  {
    q: "How do I report a player or message?",
    a: "Long-press on a message in chat to report it. On a player's profile, tap the menu icon and select Report User. All reports are reviewed by our team.",
  },
  {
    q: "How do I change my password?",
    a: "Go to Settings > Change Password. Enter your current password and a new password to update it.",
  },
  {
    q: "How do I delete my account?",
    a: "Go to Settings and scroll to the Danger Zone section. Tap Delete Account and type DELETE to confirm. This action is permanent and cannot be undone.",
  },
];

const VENDOR_FAQS: FAQ[] = [
  {
    q: "How do I add a new venue?",
    a: "Go to the quick action buttons on your dashboard or your Settings page and tap 'Add Venue'. Fill in the venue name, address, sports supported, price per hour, and upload photos. Click Save to publish your venue.",
  },
  {
    q: "How do I manage or generate slots?",
    a: "On your Vendor Dashboard, tap 'Manage Slots' for the desired venue. Choose a target date from the horizontal date selector strip and tap 'Generate Daily Slots' to initialize the hourly slots for that day.",
  },
  {
    q: "How do I block or unblock booking slots?",
    a: "Go to the 'Manage Slots' screen for a venue, select a date, and find the slot in the list. Tap 'Block' to prevent players from booking it (e.g. for maintenance or offline events). Tap 'Unblock' to make it available again.",
  },
  {
    q: "How can I view my venue's bookings?",
    a: "Tap the receipt icon in the top header or 'All Bookings' on your dashboard. You can view all live, pending, completed, or cancelled bookings, including details about the customer and earnings.",
  },
  {
    q: "How do cancelled bookings and statuses work?",
    a: "If a booking is cancelled, the slot automatically becomes 'available' for other players. Cancelled bookings display the reason clearly in your bookings log to ensure transparency.",
  },
  {
    q: "How are my earnings and payout calculated?",
    a: "Hourly slot pricing is set by you inside 'Edit Venue'. Total earnings are updated dynamically on your dashboard stats based on successfully completed and paid bookings.",
  },
  {
    q: "Can I edit my business contact details?",
    a: "Yes. Go to Settings > Edit Vendor Profile to update your business name, contact phone, and operating location.",
  },
];

function FaqItem({ item }: { item: FAQ }) {
  const [open, setOpen] = useState(false);
  const { theme } = useTheme();
  const styles = getStyles(theme, false); // helper styles are same
  return (
    <TouchableOpacity style={styles.faqItem} onPress={() => setOpen((v) => !v)} activeOpacity={0.8}>
      <View style={styles.faqRow}>
        <Text style={[styles.faqQ, { color: theme.text }]}>{item.q}</Text>
        <Ionicons name={open ? "chevron-up" : "chevron-down"} size={18} color={theme.mutedText} />
      </View>
      {open && <Text style={[styles.faqA, { color: theme.mutedText }]}>{item.a}</Text>}
    </TouchableOpacity>
  );
}

export default function HelpSupportScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { theme, isDark } = useTheme();
  const styles = getStyles(theme, isDark);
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

  const openEmail = () => {
    const subject = encodeURIComponent("Sports Matchmaking & Networking Platform Support Request");
    Linking.openURL(`mailto:${SUPPORT_EMAIL}?subject=${subject}`).catch(() => {});
  };

  const isVendor = role === "vendor";
  const activeFaqs = isVendor ? VENDOR_FAQS : FAQS;
  const activeGuides = isVendor
    ? [
        { icon: "business-outline", color: isDark ? theme.primary : "#16A34A", bg: isDark ? "rgba(16,185,129,0.15)" : "#DCFCE7", text: "Register Venues", detail: "Go to your dashboard and tap Add Venue. Upload photos and set hourly rates." },
        { icon: "grid-outline", color: "#2563EB", bg: isDark ? "rgba(37,99,235,0.15)" : "#DBEAFE", text: "Generate Slots", detail: "Navigate to Manage Slots, pick a day, and click Generate Slots to open booking slots." },
        { icon: "ban-outline", color: "#EF4444", bg: isDark ? "rgba(239,68,68,0.15)" : "#FEE2E2", text: "Block Slots", detail: "Use the Block/Unblock actions to set specific hours offline for maintenance or holidays." },
        { icon: "receipt-outline", color: "#D97706", bg: isDark ? "rgba(217,119,6,0.15)" : "#FEF3C7", text: "Review Bookings", detail: "Tap All Bookings to see live status, player details, and history of reservations." },
      ]
    : [
        { icon: "add-circle-outline", color: isDark ? theme.primary : "#16A34A", bg: isDark ? "rgba(16,185,129,0.15)" : "#DCFCE7", text: "Create a Match", detail: "Tap the + Create tab, fill in sport, location, date & players, then publish." },
        { icon: "search-outline", color: "#2563EB", bg: isDark ? "rgba(37,99,235,0.15)" : "#DBEAFE", text: "Find a Match", detail: "Browse Discover. Filter by sport, city or skill. Tap a match and send a join request." },
        { icon: "location-outline", color: "#7C3AED", bg: isDark ? "rgba(124,58,237,0.15)" : "#EDE9FE", text: "Book a Venue", detail: "Go to Venues from Home. Pick a venue, choose a slot, and confirm your booking." },
        { icon: "people-outline", color: "#D97706", bg: isDark ? "rgba(217,119,6,0.15)" : "#FEF3C7", text: "Invite Players", detail: "Open your hosted match and tap Find Players or use AI Matchmaking from Messages." },
      ];

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={() => router.back()}>
          <Ionicons name="arrow-back" size={22} color="#FFFFFF" />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={styles.headerTitle}>{isVendor ? "Vendor Help & Support" : "Help & Support"}</Text>
          <Text style={styles.headerSub}>{isVendor ? "Vendor dashboard and business help" : "Answers and contact options"}</Text>
        </View>
        <View style={styles.headerIcon}>
          <Ionicons name="help-buoy" size={22} color="#FFFFFF" />
        </View>
      </View>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scroll}>

        {/* Quick Actions */}
        <Text style={styles.sectionTitle}>Quick Actions</Text>
        <View style={styles.actionRow}>
          <TouchableOpacity style={styles.actionCard} onPress={openEmail}>
            <View style={[styles.actionIcon, { backgroundColor: isDark ? "rgba(16,185,129,0.15)" : "#DCFCE7" }]}>
              <Ionicons name="mail-outline" size={22} color={isDark ? theme.primary : "#16A34A" } />
            </View>
            <Text style={styles.actionLabel}>Email Support</Text>
            <Text style={styles.actionSub}>{SUPPORT_EMAIL}</Text>
          </TouchableOpacity>
          {!isVendor && (
            <TouchableOpacity style={styles.actionCard} onPress={() => router.push("/report-history" as any)}>
              <View style={[styles.actionIcon, { backgroundColor: isDark ? "rgba(245,158,11,0.15)" : "#FEF3C7" }]}>
                <Ionicons name="flag-outline" size={22} color="#D97706" />
              </View>
              <Text style={styles.actionLabel}>My Reports</Text>
              <Text style={styles.actionSub}>View submitted reports</Text>
            </TouchableOpacity>
          )}
          {isVendor && (
            <TouchableOpacity style={styles.actionCard} onPress={() => router.push("/vendor/bookings" as any)}>
              <View style={[styles.actionIcon, { backgroundColor: isDark ? "rgba(245,158,11,0.15)" : "#FEF3C7" }]}>
                <Ionicons name="receipt-outline" size={22} color="#D97706" />
              </View>
              <Text style={styles.actionLabel}>Bookings Log</Text>
              <Text style={styles.actionSub}>Review customer booking list</Text>
            </TouchableOpacity>
          )}
        </View>

        {/* How-to guides */}
        <Text style={styles.sectionTitle}>{isVendor ? "Vendor How-To Guides" : "How To"}</Text>
        <View style={styles.guideList}>
          {activeGuides.map((g) => (
            <View key={g.text} style={styles.guideItem}>
              <View style={[styles.guideIcon, { backgroundColor: g.bg }]}>
                <Ionicons name={g.icon as any} size={20} color={g.color} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.guideTitle}>{g.text}</Text>
                <Text style={styles.guideDetail}>{g.detail}</Text>
              </View>
            </View>
          ))}
        </View>

        {/* FAQs */}
        <Text style={styles.sectionTitle}>Frequently Asked Questions</Text>
        <View style={styles.faqList}>
          {activeFaqs.map((faq) => (
            <FaqItem key={faq.q} item={faq} />
          ))}
        </View>

        {/* Contact Footer */}
        <View style={styles.contactCard}>
          <Ionicons name="chatbubble-ellipses-outline" size={28} color={theme.primary} />
          <Text style={styles.contactTitle}>Still need help?</Text>
          <Text style={styles.contactSub}>
            Our support team is here to help. Reach out and we'll get back to you within 24 hours.
          </Text>
          <TouchableOpacity style={styles.contactBtn} onPress={openEmail}>
            <Ionicons name="mail" size={16} color="#FFFFFF" />
            <Text style={styles.contactBtnText}>Contact Support</Text>
          </TouchableOpacity>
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
  headerSub: { color: "rgba(255,255,255,0.8)", fontSize: 12, marginTop: 1 },
  headerIcon: {
    width: 38, height: 38, borderRadius: 19,
    backgroundColor: "rgba(255,255,255,0.2)",
    alignItems: "center", justifyContent: "center",
  },

  scroll: { padding: 20 },

  sectionTitle: {
    fontSize: 15, fontWeight: "800", color: theme.text,
    marginTop: 24, marginBottom: 12,
  },

  actionRow: { flexDirection: "row", gap: 12 },
  actionCard: {
    flex: 1, backgroundColor: theme.card, borderRadius: 16,
    padding: 16, alignItems: "center",
    borderWidth: 1, borderColor: theme.border,
  },
  actionIcon: {
    width: 48, height: 48, borderRadius: 24,
    alignItems: "center", justifyContent: "center", marginBottom: 10,
  },
  actionLabel: { fontSize: 13, fontWeight: "800", color: theme.text, textAlign: "center" },
  actionSub: { fontSize: 11, color: theme.mutedText, marginTop: 2, textAlign: "center" },

  guideList: { gap: 12 },
  guideItem: {
    flexDirection: "row", alignItems: "flex-start", gap: 14,
    backgroundColor: theme.card, borderRadius: 14, padding: 14,
    borderWidth: 1, borderColor: theme.border,
  },
  guideIcon: {
    width: 40, height: 40, borderRadius: 12,
    alignItems: "center", justifyContent: "center",
  },
  guideTitle: { fontSize: 14, fontWeight: "700", color: theme.text, marginBottom: 3 },
  guideDetail: { fontSize: 13, color: theme.mutedText, lineHeight: 19 },

  faqList: {
    backgroundColor: theme.card, borderRadius: 16,
    borderWidth: 1, borderColor: theme.border, overflow: "hidden",
  },
  faqItem: {
    paddingHorizontal: 16, paddingVertical: 14,
    borderBottomWidth: 1, borderBottomColor: theme.border,
  },
  faqRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  faqQ: { flex: 1, fontSize: 14, fontWeight: "700", color: theme.text, marginRight: 8 },
  faqA: { marginTop: 10, fontSize: 13, color: theme.mutedText, lineHeight: 20 },

  contactCard: {
    marginTop: 28, backgroundColor: theme.softGreen,
    borderRadius: 20, borderWidth: 1, borderColor: theme.border,
    padding: 24, alignItems: "center",
  },
  contactTitle: { fontSize: 17, fontWeight: "800", color: theme.text, marginTop: 10 },
  contactSub: {
    fontSize: 13, color: theme.mutedText, textAlign: "center",
    lineHeight: 20, marginTop: 6, marginBottom: 18,
  },
  contactBtn: {
    flexDirection: "row", alignItems: "center", gap: 8,
    backgroundColor: theme.primary, paddingHorizontal: 22, paddingVertical: 12,
    borderRadius: 12,
  },
  contactBtnText: { color: "#FFFFFF", fontWeight: "800", fontSize: 14 },
});

