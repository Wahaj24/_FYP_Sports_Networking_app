import SettingsRow from "@/components/SettingsRow";
import SettingsSection from "@/components/SettingsSection";
import { getUserSettings, updateUserSettings, UserSettings } from "@/services/settings";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTheme } from "@/constants/theme";
import { useToast } from "@/hooks/useToast";

export default function NotificationSettingsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { theme, isDark } = useTheme();
  const styles = getStyles(theme, isDark);
  const { showToast } = useToast();
  
  const [settings, setSettings] = useState<UserSettings | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      const { data, error } = await getUserSettings();
      if (error) {
        showToast({ type: "error", message: "Could not load your settings. Please try again." });
      } else if (data) {
        setSettings(data);
      }
      setLoading(false);
    }
    load();
  }, [showToast]);

  const handleToggle = async (key: keyof UserSettings, value: boolean) => {
    if (!settings) return;

    // Optimistic UI update
    setSettings((prev) => prev ? { ...prev, [key]: value } : prev);

    const { success } = await updateUserSettings({ [key]: value });
    if (!success) {
      showToast({ type: "error", message: "This setting could not be saved. Please try again." });
      // Revert on failure
      setSettings((prev) => prev ? { ...prev, [key]: !value } : prev);
    }
  };

  if (loading) {
    return (
      <View style={[styles.container, styles.center, { paddingTop: insets.top }]}>
        <ActivityIndicator size="large" color={theme.primary} />
      </View>
    );
  }

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={() => router.back()}>
          <Ionicons name="arrow-back" size={24} color={theme.text} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Notifications</Text>
      </View>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
        
        <SettingsSection title="Push & In-App Alerts">
          <SettingsRow 
            icon="mail-unread-outline" iconBg={isDark ? "rgba(16,185,129,0.15)" : "#ECFDF5"} iconColor={isDark ? theme.primary : "#10B981"}
            title="Match Invites" 
            subtitle="Get notified when someone invites you"
            isSwitch switchValue={settings?.notify_match_invites ?? true}
            onSwitchChange={(val) => handleToggle("notify_match_invites", val)}
          />
          <SettingsRow 
            icon="chatbubbles-outline" iconBg={isDark ? "rgba(79,70,229,0.15)" : "#EEF2FF"} iconColor="#4F46E5"
            title="Messages" 
            subtitle="Alerts for new direct messages"
            isSwitch switchValue={settings?.notify_messages ?? true}
            onSwitchChange={(val) => handleToggle("notify_messages", val)}
          />
          <SettingsRow 
            icon="alarm-outline" iconBg={isDark ? "rgba(245,158,11,0.15)" : "#FFFBEB"} iconColor="#F59E0B"
            title="Match Reminders" 
            subtitle="Alerts before a match starts"
            isSwitch switchValue={settings?.notify_match_reminders ?? true}
            onSwitchChange={(val) => handleToggle("notify_match_reminders", val)}
          />
          <SettingsRow 
            icon="business-outline" iconBg={isDark ? "rgba(192,38,211,0.15)" : "#FDF4FF"} iconColor="#C026D3"
            title="Venue Updates" 
            subtitle="Booking confirmations and changes"
            isSwitch switchValue={settings?.notify_venue_updates ?? true}
            onSwitchChange={(val) => handleToggle("notify_venue_updates", val)}
          />
          <SettingsRow 
            icon="trophy-outline" iconBg={isDark ? "rgba(239,68,68,0.15)" : "#FEF2F2"} iconColor="#EF4444"
            title="Challenge Updates" 
            subtitle="Leaderboard changes and rewards"
            isSwitch switchValue={settings?.notify_challenge_updates ?? true}
            onSwitchChange={(val) => handleToggle("notify_challenge_updates", val)}
            isLast
          />
        </SettingsSection>

        <View style={styles.infoBox}>
          <Ionicons name="information-circle-outline" size={20} color={theme.mutedText} />
          <Text style={styles.infoText}>
            Disabling these will stop in-app notifications and future push notifications for the selected categories.
          </Text>
        </View>

      </ScrollView>
    </View>
  );
}

const getStyles = (theme: any, isDark: boolean) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.background,
  },
  center: {
    justifyContent: "center",
    alignItems: "center",
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: theme.card,
    borderBottomWidth: 1,
    borderBottomColor: theme.border,
  },
  backBtn: {
    padding: 4,
    marginRight: 8,
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: "800",
    color: theme.text,
  },
  scrollContent: {
    paddingTop: 24,
    paddingBottom: 40,
  },
  infoBox: {
    flexDirection: "row",
    backgroundColor: theme.chip,
    marginHorizontal: 16,
    padding: 16,
    borderRadius: 12,
    marginTop: 8,
  },
  infoText: {
    flex: 1,
    fontSize: 13,
    color: theme.mutedText,
    marginLeft: 12,
    lineHeight: 18,
  },
});
