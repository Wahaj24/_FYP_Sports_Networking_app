import DangerZone from "@/components/DangerZone";
import SettingsRow from "@/components/SettingsRow";
import SettingsSection from "@/components/SettingsSection";
import { useTheme } from "@/constants/theme";
import { deleteUserAccount } from "@/services/settings";
import { supabase } from "@/utils/supabase";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, Alert, Modal, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

export default function SettingsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { themeMode, setThemeMode, theme, isDark } = useTheme();
  const styles = getStyles(theme, isDark);
  
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deleteInput, setDeleteInput] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [role, setRole] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function loadRole() {
      try {
        const { data: { session } } = await supabase.auth.getSession();
        let user = session?.user;
        if (!user) {
          const { data: userData } = await supabase.auth.getUser();
          user = userData?.user ?? undefined;
        }
        if (user) {
          const { data: profile } = await supabase
            .from("profiles")
            .select("role")
            .eq("id", user.id)
            .single();
          if (profile) {
            setRole(profile.role);
          }
        }
      } catch (err) {
        console.error("Error loading role in settings:", err);
      } finally {
        setLoading(false);
      }
    }
    loadRole();
  }, []);

  const handleLogout = () => {
    Alert.alert("Log Out", "Are you sure you want to log out?", [
      { text: "Cancel", style: "cancel" },
      { 
        text: "Log Out", 
        style: "destructive",
        onPress: async () => {
          const { signOut } = await import("@/services/auth");
          await signOut();
          router.replace("/");
        }
      }
    ]);
  };

  const executeDeleteAccount = async () => {
    if (deleteInput !== "DELETE") {
      Alert.alert("Error", "Please type DELETE to confirm.");
      return;
    }
    
    setDeleting(true);
    const { success, error } = await deleteUserAccount();
    setDeleting(false);
    
    if (success) {
      setShowDeleteModal(false);
      router.replace("/");
    } else {
      Alert.alert("Error", error?.message || "Failed to delete account");
    }
  };

  if (loading) {
    return (
      <View style={[styles.container, { justifyContent: "center", alignItems: "center" }]}>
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
        <Text style={styles.headerTitle}>Settings</Text>
      </View>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
        
        {role === "vendor" ? (
          <>
            {/* VENDOR ACCOUNT */}
            <SettingsSection title="Business Settings">
              <SettingsRow 
                icon="business-outline" iconBg={isDark ? "rgba(34,197,94,0.15)" : "#DCFCE7"} iconColor={theme.success}
                title="Edit Vendor Profile" subtitle="Business details, phone, city"
                onPress={() => router.push("/profile/edit" as any)}
              />
              <SettingsRow 
                icon="grid-outline" iconBg={isDark ? "rgba(59,130,246,0.15)" : "#EFF6FF"} iconColor="#3B82F6"
                title="Manage Venues" subtitle="Add or edit your venue details"
                onPress={() => router.push("/(tabs)/home" as any)}
              />
              <SettingsRow 
                icon="receipt-outline" iconBg={isDark ? "rgba(239,68,68,0.15)" : "#FEF2F2"} iconColor={theme.danger}
                title="Venue Bookings" subtitle="View all customer bookings"
                onPress={() => router.push("/vendor/bookings" as any)}
              />
              <SettingsRow 
                icon="lock-closed-outline" iconBg={isDark ? "rgba(192,38,211,0.15)" : "#FDF4FF"} iconColor="#C026D3"
                title="Change Password"
                onPress={() => router.push("/change-password" as any)}
                isLast
              />
            </SettingsSection>

            {/* SUPPORT */}
            <SettingsSection title="Support & About">
              <SettingsRow 
                icon="help-buoy-outline" iconBg={isDark ? "rgba(100,116,139,0.15)" : "#F1F5F9"} iconColor={theme.mutedText}
                title="Help & Support" subtitle="FAQs and contact options"
                onPress={() => router.push("/help-support" as any)}
              />
              <SettingsRow 
                icon="document-text-outline" iconBg={isDark ? "rgba(59,130,246,0.15)" : "#EFF6FF"} iconColor="#3B82F6"
                title="Privacy Policy"
                onPress={() => router.push("/legal" as any)}
              />
              <SettingsRow 
                icon="reader-outline" iconBg={isDark ? "rgba(249,115,22,0.15)" : "#FFF7ED"} iconColor="#F97316"
                title="Terms of Service"
                onPress={() => router.push({ pathname: "/legal", params: { type: "terms" } } as any)}
              />
              <SettingsRow 
                icon="information-circle-outline" iconBg={isDark ? "rgba(100,116,139,0.15)" : "#F1F5F9"} iconColor={theme.mutedText}
                title="About Sports Matchmaking & Networking Platform" value="v1.0.0"
                onPress={() => router.push({ pathname: "/legal", params: { type: "about" } } as any)}
                isLast
              />
            </SettingsSection>
          </>
        ) : (
          <>
            {/* ACCOUNT */}
            <SettingsSection title="Account">
              <SettingsRow 
                icon="person-outline" iconBg={isDark ? "rgba(79,70,229,0.15)" : "#EEF2FF"} iconColor="#4F46E5"
                title="Edit Profile" subtitle="Name, sport, skill, bio"
                onPress={() => router.push("/profile/edit" as any)}
              />
              <SettingsRow 
                icon="lock-closed-outline" iconBg={isDark ? "rgba(192,38,211,0.15)" : "#FDF4FF"} iconColor="#C026D3"
                title="Change Password"
                onPress={() => router.push("/change-password" as any)}
              />
              <SettingsRow 
                icon="eye-outline" iconBg={isDark ? "rgba(16,185,129,0.15)" : "#ECFDF5"} iconColor="#10B981"
                title="Privacy Settings" subtitle="Visibility, location, messages"
                onPress={() => router.push("/privacy-settings" as any)}
                isLast
              />
            </SettingsSection>

            {/* PRIVACY & SAFETY */}
            <SettingsSection title="Privacy & Safety">
              <SettingsRow 
                icon="shield-half-outline" iconBg={isDark ? "rgba(239,68,68,0.15)" : "#FEF2F2"} iconColor={theme.danger}
                title="Blocked Users"
                onPress={() => router.push("/blocked-users" as any)}
              />
              <SettingsRow 
                icon="document-text-outline" iconBg={isDark ? "rgba(245,158,11,0.15)" : "#FFFBEB"} iconColor="#F59E0B"
                title="Report History" subtitle="View your submitted reports"
                onPress={() => router.push("/report-history" as any)}
                isLast
              />
            </SettingsSection>

            {/* NOTIFICATIONS */}
            <SettingsSection title="Notifications">
              <SettingsRow 
                icon="notifications-outline" iconBg={isDark ? "rgba(22,163,74,0.15)" : "#F0FDF4"} iconColor={theme.success}
                title="Notification Settings" subtitle="Push and in-app alerts"
                onPress={() => router.push("/notification-settings" as any)}
                isLast
              />
            </SettingsSection>

            {/* SUPPORT */}
            <SettingsSection title="Support & About">
              <SettingsRow 
                icon="help-buoy-outline" iconBg={isDark ? "rgba(100,116,139,0.15)" : "#F1F5F9"} iconColor={theme.mutedText}
                title="Help & Support" subtitle="FAQs and contact options"
                onPress={() => router.push("/help-support" as any)}
              />
              <SettingsRow 
                icon="document-text-outline" iconBg={isDark ? "rgba(59,130,246,0.15)" : "#EFF6FF"} iconColor="#3B82F6"
                title="Privacy Policy"
                onPress={() => router.push("/legal" as any)}
              />
              <SettingsRow 
                icon="reader-outline" iconBg={isDark ? "rgba(249,115,22,0.15)" : "#FFF7ED"} iconColor="#F97316"
                title="Terms of Service"
                onPress={() => router.push({ pathname: "/legal", params: { type: "terms" } } as any)}
              />
              <SettingsRow 
                icon="information-circle-outline" iconBg={isDark ? "rgba(100,116,139,0.15)" : "#F1F5F9"} iconColor={theme.mutedText}
                title="About Sports Matchmaking & Networking Platform" value="v1.0.0"
                onPress={() => router.push({ pathname: "/legal", params: { type: "about" } } as any)}
                isLast
              />
            </SettingsSection>
          </>
        )}

        {/* APPEARANCE */}
        <SettingsSection title="Appearance">
          <SettingsRow 
            icon="color-palette-outline" iconBg={isDark ? "rgba(0,168,107,0.15)" : "#E8F8EF"} iconColor={theme.primary}
            title="Theme Mode" value={themeMode === 'system' ? 'System Default' : themeMode === 'dark' ? 'Dark Mode' : 'Light Mode'}
            onPress={() => {
              Alert.alert(
                "Select Theme",
                "Choose how Sports Matchmaking & Networking Platform looks on your device.",
                [
                  { text: "Light Mode", onPress: () => setThemeMode("light") },
                  { text: "Dark Mode", onPress: () => setThemeMode("dark") },
                  { text: "System Default", onPress: () => setThemeMode("system") },
                  { text: "Cancel", style: "cancel" }
                ]
              );
            }}
            isLast
          />
        </SettingsSection>

        {/* DANGER ZONE */}
        <DangerZone 
          onLogout={handleLogout}
          onDelete={() => setShowDeleteModal(true)}
        />
        
      </ScrollView>

      {/* Delete Account Modal */}
      <Modal visible={showDeleteModal} animationType="slide" transparent={true}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalIcon}>
              <Ionicons name="warning" size={32} color={theme.danger} />
            </View>
            <Text style={styles.modalTitle}>Delete Account</Text>
            <Text style={styles.modalDesc}>
              This action is permanent and cannot be undone. All your profile data, matches, and settings will be removed.
            </Text>
            <Text style={styles.modalDescBold}>
              Type <Text style={{fontWeight: "800", color: theme.danger}}>DELETE</Text> to confirm.
            </Text>
            
            <TextInput
              style={styles.deleteInput}
              placeholder="DELETE"
              placeholderTextColor={theme.placeholder}
              value={deleteInput}
              onChangeText={setDeleteInput}
              autoCapitalize="characters"
            />
            
            <View style={styles.modalActions}>
              <TouchableOpacity 
                style={styles.modalCancel} 
                onPress={() => { setShowDeleteModal(false); setDeleteInput(""); }}
              >
                <Text style={styles.modalCancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity 
                style={[styles.modalDelete, deleting || deleteInput !== "DELETE" ? { opacity: 0.5 } : {}]} 
                onPress={executeDeleteAccount}
                disabled={deleting || deleteInput !== "DELETE"}
              >
                <Text style={styles.modalDeleteText}>{deleting ? "Deleting..." : "Permanently Delete"}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

    </View>
  );
}

const getStyles = (theme: any, isDark: boolean) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.background,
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
  
  // Modal
  modalOverlay: {
    flex: 1,
    backgroundColor: theme.overlay,
    justifyContent: "center",
    alignItems: "center",
    padding: 20,
  },
  modalContent: {
    backgroundColor: theme.card,
    borderRadius: 24,
    padding: 24,
    width: "100%",
    alignItems: "center",
  },
  modalIcon: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: isDark ? "rgba(239, 68, 68, 0.15)" : "#FEF2F2",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 16,
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: "800",
    color: theme.text,
    marginBottom: 8,
  },
  modalDesc: {
    fontSize: 14,
    color: theme.mutedText,
    textAlign: "center",
    marginBottom: 16,
    lineHeight: 20,
  },
  modalDescBold: {
    fontSize: 14,
    color: theme.text,
    textAlign: "center",
    marginBottom: 16,
  },
  deleteInput: {
    width: "100%",
    backgroundColor: theme.input,
    borderWidth: 1,
    borderColor: theme.border,
    borderRadius: 12,
    padding: 14,
    fontSize: 16,
    textAlign: "center",
    fontWeight: "700",
    marginBottom: 24,
    color: theme.text,
  },
  modalActions: {
    flexDirection: "row",
    gap: 12,
    width: "100%",
  },
  modalCancel: {
    flex: 1,
    backgroundColor: theme.chip,
    padding: 14,
    borderRadius: 12,
    alignItems: "center",
  },
  modalCancelText: {
    fontSize: 15,
    fontWeight: "700",
    color: theme.text,
  },
  modalDelete: {
    flex: 1,
    backgroundColor: theme.danger,
    padding: 14,
    borderRadius: 12,
    alignItems: "center",
  },
  modalDeleteText: {
    fontSize: 15,
    fontWeight: "700",
    color: "#FFFFFF",
  },
});
