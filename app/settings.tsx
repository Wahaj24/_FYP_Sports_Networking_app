import DangerZone from "@/components/DangerZone";
import SettingsRow from "@/components/SettingsRow";
import SettingsSection from "@/components/SettingsSection";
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
        <ActivityIndicator size="large" color="#16A34A" />
      </View>
    );
  }

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={() => router.back()}>
          <Ionicons name="arrow-back" size={24} color="#0F172A" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Settings</Text>
      </View>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
        
        {role === "vendor" ? (
          <>
            {/* VENDOR ACCOUNT */}
            <SettingsSection title="Business Settings">
              <SettingsRow 
                icon="business-outline" iconBg="#DCFCE7" iconColor="#16A34A"
                title="Edit Vendor Profile" subtitle="Business details, phone, city"
                onPress={() => router.push("/profile/edit" as any)}
              />
              <SettingsRow 
                icon="grid-outline" iconBg="#EFF6FF" iconColor="#3B82F6"
                title="Manage Venues" subtitle="Add or edit your venue details"
                onPress={() => router.push("/(tabs)/home" as any)}
              />
              <SettingsRow 
                icon="receipt-outline" iconBg="#FEF2F2" iconColor="#EF4444"
                title="Venue Bookings" subtitle="View all customer bookings"
                onPress={() => router.push("/vendor/bookings" as any)}
              />
              <SettingsRow 
                icon="lock-closed-outline" iconBg="#FDF4FF" iconColor="#C026D3"
                title="Change Password"
                onPress={() => router.push("/change-password" as any)}
                isLast
              />
            </SettingsSection>

            {/* SUPPORT */}
            <SettingsSection title="Support & About">
              <SettingsRow 
                icon="help-buoy-outline" iconBg="#F1F5F9" iconColor="#64748B"
                title="Help & Support" subtitle="FAQs and contact options"
                onPress={() => router.push("/help-support" as any)}
              />
              <SettingsRow 
                icon="document-text-outline" iconBg="#EFF6FF" iconColor="#3B82F6"
                title="Privacy Policy"
                onPress={() => router.push("/legal" as any)}
              />
              <SettingsRow 
                icon="reader-outline" iconBg="#FFF7ED" iconColor="#F97316"
                title="Terms of Service"
                onPress={() => router.push({ pathname: "/legal", params: { type: "terms" } } as any)}
              />
              <SettingsRow 
                icon="information-circle-outline" iconBg="#F1F5F9" iconColor="#64748B"
                title="About Sports Matchmaking" value="v1.0.0"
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
                icon="person-outline" iconBg="#EEF2FF" iconColor="#4F46E5"
                title="Edit Profile" subtitle="Name, sport, skill, bio"
                onPress={() => router.push("/profile/edit" as any)}
              />
              <SettingsRow 
                icon="lock-closed-outline" iconBg="#FDF4FF" iconColor="#C026D3"
                title="Change Password"
                onPress={() => router.push("/change-password" as any)}
              />
              <SettingsRow 
                icon="eye-outline" iconBg="#ECFDF5" iconColor="#10B981"
                title="Privacy Settings" subtitle="Visibility, location, messages"
                onPress={() => router.push("/privacy-settings" as any)}
                isLast
              />
            </SettingsSection>

            {/* PRIVACY & SAFETY */}
            <SettingsSection title="Privacy & Safety">
              <SettingsRow 
                icon="shield-half-outline" iconBg="#FEF2F2" iconColor="#EF4444"
                title="Blocked Users"
                onPress={() => router.push("/blocked-users" as any)}
              />
              <SettingsRow 
                icon="document-text-outline" iconBg="#FFFBEB" iconColor="#F59E0B"
                title="Report History" subtitle="View your submitted reports"
                onPress={() => router.push("/report-history" as any)}
                isLast
              />
            </SettingsSection>

            {/* NOTIFICATIONS */}
            <SettingsSection title="Notifications">
              <SettingsRow 
                icon="notifications-outline" iconBg="#F0FDF4" iconColor="#16A34A"
                title="Notification Settings" subtitle="Push and in-app alerts"
                onPress={() => router.push("/notification-settings" as any)}
                isLast
              />
            </SettingsSection>

            {/* SUPPORT */}
            <SettingsSection title="Support & About">
              <SettingsRow 
                icon="help-buoy-outline" iconBg="#F1F5F9" iconColor="#64748B"
                title="Help & Support" subtitle="FAQs and contact options"
                onPress={() => router.push("/help-support" as any)}
              />
              <SettingsRow 
                icon="document-text-outline" iconBg="#EFF6FF" iconColor="#3B82F6"
                title="Privacy Policy"
                onPress={() => router.push("/legal" as any)}
              />
              <SettingsRow 
                icon="reader-outline" iconBg="#FFF7ED" iconColor="#F97316"
                title="Terms of Service"
                onPress={() => router.push({ pathname: "/legal", params: { type: "terms" } } as any)}
              />
              <SettingsRow 
                icon="information-circle-outline" iconBg="#F1F5F9" iconColor="#64748B"
                title="About PlayPal" value="v1.0.0"
                onPress={() => router.push({ pathname: "/legal", params: { type: "about" } } as any)}
                isLast
              />
            </SettingsSection>
          </>
        )}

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
              <Ionicons name="warning" size={32} color="#DC2626" />
            </View>
            <Text style={styles.modalTitle}>Delete Account</Text>
            <Text style={styles.modalDesc}>
              This action is permanent and cannot be undone. All your profile data, matches, and settings will be removed.
            </Text>
            <Text style={styles.modalDescBold}>
              Type <Text style={{fontWeight: "800", color: "#DC2626"}}>DELETE</Text> to confirm.
            </Text>
            
            <TextInput
              style={styles.deleteInput}
              placeholder="DELETE"
              value={deleteInput}
              onChangeText={setDeleteInput}
              autoCapitalize="characters"
            />
            
            <View style={styles.modalActions}>
              <TouchableOpacity style={styles.modalCancel} onPress={() => { setShowDeleteModal(false); setDeleteInput(""); }}>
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

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#F8FAFC",
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: "#FFFFFF",
    borderBottomWidth: 1,
    borderBottomColor: "#E2E8F0",
  },
  backBtn: {
    padding: 4,
    marginRight: 8,
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: "800",
    color: "#0F172A",
  },
  scrollContent: {
    paddingTop: 24,
    paddingBottom: 40,
  },
  
  // Modal
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "center",
    alignItems: "center",
    padding: 20,
  },
  modalContent: {
    backgroundColor: "#FFFFFF",
    borderRadius: 24,
    padding: 24,
    width: "100%",
    alignItems: "center",
  },
  modalIcon: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: "#FEF2F2",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 16,
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: "800",
    color: "#0F172A",
    marginBottom: 8,
  },
  modalDesc: {
    fontSize: 14,
    color: "#64748B",
    textAlign: "center",
    marginBottom: 16,
    lineHeight: 20,
  },
  modalDescBold: {
    fontSize: 14,
    color: "#0F172A",
    textAlign: "center",
    marginBottom: 16,
  },
  deleteInput: {
    width: "100%",
    backgroundColor: "#F1F5F9",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    borderRadius: 12,
    padding: 14,
    fontSize: 16,
    textAlign: "center",
    fontWeight: "700",
    marginBottom: 24,
  },
  modalActions: {
    flexDirection: "row",
    gap: 12,
    width: "100%",
  },
  modalCancel: {
    flex: 1,
    backgroundColor: "#F1F5F9",
    padding: 14,
    borderRadius: 12,
    alignItems: "center",
  },
  modalCancelText: {
    fontSize: 15,
    fontWeight: "700",
    color: "#475569",
  },
  modalDelete: {
    flex: 1,
    backgroundColor: "#DC2626",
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
