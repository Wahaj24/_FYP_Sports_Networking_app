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

export default function PrivacySettingsScreen() {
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
        <Text style={styles.headerTitle}>Privacy</Text>
      </View>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
        
        <SettingsSection title="Profile Visibility">
          <SettingsRow 
            icon="eye-outline" iconBg={isDark ? "rgba(16,185,129,0.15)" : "#ECFDF5"} iconColor={isDark ? theme.primary : "#10B981"}
            title="Public Profile" 
            subtitle="Allow others to view your full profile"
            isSwitch switchValue={settings?.profile_visibility ?? true}
            onSwitchChange={(val) => handleToggle("profile_visibility", val)}
          />
          <SettingsRow 
            icon="location-outline" iconBg={isDark ? "rgba(255,255,255,0.05)" : "#F1F5F9"} iconColor={theme.mutedText}
            title="Show Location" 
            subtitle="Display your city to other players"
            isSwitch switchValue={settings?.show_location ?? true}
            onSwitchChange={(val) => handleToggle("show_location", val)}
          />
          <SettingsRow 
            icon="star-outline" iconBg={isDark ? "rgba(245,158,11,0.15)" : "#FFFBEB"} iconColor="#F59E0B"
            title="Show Ratings" 
            subtitle="Display your player rating publicly"
            isSwitch switchValue={settings?.show_ratings ?? true}
            onSwitchChange={(val) => handleToggle("show_ratings", val)}
            isLast
          />
        </SettingsSection>

        <SettingsSection title="Interactions">
          <SettingsRow 
            icon="sparkles-outline" iconBg={isDark ? "rgba(79,70,229,0.15)" : "#EEF2FF"} iconColor="#4F46E5"
            title="Matchmaking Visibility" 
            subtitle="Appear in AI 'Find Players' results"
            isSwitch switchValue={settings?.allow_matchmaking ?? true}
            onSwitchChange={(val) => handleToggle("allow_matchmaking", val)}
          />
          <SettingsRow 
            icon="calendar-outline" iconBg={isDark ? "rgba(192,38,211,0.15)" : "#FDF4FF"} iconColor="#C026D3"
            title="Allow Invites" 
            subtitle="Let other players invite you to matches"
            isSwitch switchValue={settings?.allow_invites ?? true}
            onSwitchChange={(val) => handleToggle("allow_invites", val)}
          />
          <SettingsRow 
            icon="chatbubble-ellipses-outline" iconBg={isDark ? "rgba(22,163,74,0.15)" : "#F0FDF4"} iconColor={isDark ? theme.primary : "#16A34A"}
            title="Allow Messages" 
            subtitle="Let other players start a chat with you"
            isSwitch switchValue={settings?.allow_messages ?? true}
            onSwitchChange={(val) => handleToggle("allow_messages", val)}
            isLast
          />
        </SettingsSection>

        <View style={styles.infoBox}>
          <Ionicons name="information-circle-outline" size={20} color={theme.mutedText} />
          <Text style={styles.infoText}>
            {"Turning off Matchmaking Visibility means you can still join matches, but others won't discover your profile automatically."}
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
