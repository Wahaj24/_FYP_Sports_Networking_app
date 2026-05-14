import { supabase } from "@/utils/supabase";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

// ─────────────────────────────────────────────────────────────────
// Shared field component
// ─────────────────────────────────────────────────────────────────
function Field({
  label,
  value,
  onChangeText,
  placeholder,
  hint,
  keyboardType = "default",
  autoCapitalize = "sentences",
  multiline = false,
}: {
  label: string;
  value: string;
  onChangeText: (v: string) => void;
  placeholder?: string;
  hint?: string;
  keyboardType?: any;
  autoCapitalize?: any;
  multiline?: boolean;
}) {
  return (
    <View style={styles.fieldWrap}>
      <Text style={styles.fieldLabel}>{label}</Text>
      {hint && <Text style={styles.fieldHint}>{hint}</Text>}
      <TextInput
        style={[styles.input, multiline && styles.inputMulti]}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder ?? label}
        placeholderTextColor="#94A3B8"
        keyboardType={keyboardType}
        autoCapitalize={autoCapitalize}
        multiline={multiline}
        textAlignVertical={multiline ? "top" : "center"}
      />
    </View>
  );
}

// ─────────────────────────────────────────────────────────────────
// Main screen
// ─────────────────────────────────────────────────────────────────
export default function EditProfile() {
  const router = useRouter();
  const [role, setRole] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const insets = useSafeAreaInsets();

  // ── Shared fields ──
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");

  // ── Player-only fields ──
  const [username, setUsername] = useState("");
  const [city, setCity] = useState("");
  const [favoriteSport, setFavoriteSport] = useState("");
  const [skillLevel, setSkillLevel] = useState("");
  const [bio, setBio] = useState("");

  // ── Vendor-only fields ──
  const [businessName, setBusinessName] = useState(""); // stored as full_name for vendor
  const [contactEmail, setContactEmail] = useState("");

  useEffect(() => {
    const load = async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return;

      const { data: profile } = await supabase
        .from("profiles")
        .select("*")
        .eq("id", user.id)
        .single();

      if (!profile) return;

      setRole(profile.role ?? "user");
      setPhone(profile.phone ?? "");
      setFullName(profile.full_name ?? "");

      if (profile.role === "vendor") {
        setBusinessName(profile.full_name ?? "");
        setContactEmail(user.email ?? "");
      } else {
        setUsername(profile.username ?? "");
        setCity(profile.city ?? "");
        setFavoriteSport(profile.favorite_sport ?? "");
        setSkillLevel(profile.skill_level ?? "");
        setBio(profile.bio ?? "");
      }

      setLoading(false);
    };
    load();
  }, []);

  const onSave = async () => {
    if (!fullName.trim() && !businessName.trim()) {
      Alert.alert("Required", "Name is required.");
      return;
    }

    setSaving(true);

    const updates: Record<string, any> =
      role === "vendor"
        ? {
            full_name: businessName.trim(),
            phone: phone.trim(),
          }
        : {
            full_name: fullName.trim(),
            username: username.trim(),
            phone: phone.trim(),
            city: city.trim(),
            favorite_sport: favoriteSport.trim(),
            skill_level: skillLevel.trim() || "Intermediate",
            bio: bio.trim(),
          };

    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) { setSaving(false); return; }

    const { error } = await supabase
      .from("profiles")
      .update(updates)
      .eq("id", user.id);

    setSaving(false);

    if (error) {
      Alert.alert("Update failed", error.message);
      return;
    }

    Alert.alert(
      "✅ Profile updated",
      role === "vendor" ? "Your vendor profile has been saved." : "Your sports profile is ready.",
      [{ text: "OK", onPress: () => router.back() }]
    );
  };

  if (loading) {
    return (
      <View style={styles.loader}>
        <ActivityIndicator size="large" color="#0F766E" />
      </View>
    );
  }

  const isVendor = role === "vendor";
  const accentColor = isVendor ? "#0F766E" : "#16A34A";

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: "#F8FAFC" }}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      {/* Header */}
      <View style={[styles.header, { backgroundColor: accentColor }]}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={22} color="#FFFFFF" />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={styles.headerTitle}>Edit Profile</Text>
          <Text style={styles.headerSub}>
            {isVendor ? "Vendor account settings" : "Player profile settings"}
          </Text>
        </View>
        {/* Role badge */}
        <View style={[styles.roleBadge, { backgroundColor: "rgba(255,255,255,0.2)" }]}>
          <Ionicons
            name={isVendor ? "business-outline" : "person-outline"}
            size={12}
            color="#FFFFFF"
          />
          <Text style={styles.roleBadgeText}>{isVendor ? "Vendor" : "Player"}</Text>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        {isVendor ? (
          // ─── VENDOR FIELDS ───────────────────────────────────────
          <>
            <Text style={[styles.sectionTitle, { borderLeftColor: accentColor }]}>
              Business Details
            </Text>

            <Field
              label="Business / Venue Name"
              value={businessName}
              onChangeText={setBusinessName}
              placeholder="e.g. DHA Sports Complex"
              hint="This name appears on your venues and bookings"
            />
            <Field
              label="Contact Phone"
              value={phone}
              onChangeText={setPhone}
              placeholder="03XX-XXXXXXX"
              keyboardType="phone-pad"
              autoCapitalize="none"
            />

            <Text style={[styles.sectionTitle, { borderLeftColor: accentColor }]}>
              Account
            </Text>

            <View style={styles.readonlyField}>
              <Text style={styles.fieldLabel}>Email</Text>
              <Text style={styles.readonlyText}>{contactEmail}</Text>
              <Text style={styles.fieldHint}>Email cannot be changed here</Text>
            </View>

            <View style={styles.infoCard}>
              <Ionicons name="information-circle-outline" size={18} color="#0F766E" />
              <Text style={styles.infoText}>
                To update venue details (name, hours, pricing, sports), use the{" "}
                <Text style={{ fontWeight: "800" }}>Edit</Text> button on each venue
                card in your Dashboard.
              </Text>
            </View>
          </>
        ) : (
          // ─── PLAYER FIELDS ───────────────────────────────────────
          <>
            <Text style={[styles.sectionTitle, { borderLeftColor: accentColor }]}>
              Personal Info
            </Text>

            <Field
              label="Full Name"
              value={fullName}
              onChangeText={setFullName}
              placeholder="Your full name"
            />
            <Field
              label="Username"
              value={username}
              onChangeText={setUsername}
              placeholder="@username"
              autoCapitalize="none"
            />
            <Field
              label="Phone"
              value={phone}
              onChangeText={setPhone}
              placeholder="03XX-XXXXXXX"
              keyboardType="phone-pad"
              autoCapitalize="none"
            />
            <Field
              label="City"
              value={city}
              onChangeText={setCity}
              placeholder="e.g. Lahore"
            />

            <Text style={[styles.sectionTitle, { borderLeftColor: accentColor }]}>
              Sports Profile
            </Text>

            <Field
              label="Favorite Sport"
              value={favoriteSport}
              onChangeText={setFavoriteSport}
              placeholder="e.g. Football"
            />
            <Field
              label="Skill Level"
              value={skillLevel}
              onChangeText={setSkillLevel}
              placeholder="Beginner / Intermediate / Advanced"
            />
            <Field
              label="Bio"
              value={bio}
              onChangeText={setBio}
              placeholder="Tell players about your sports style..."
              multiline
            />
          </>
        )}

        {/* Save button */}
        <TouchableOpacity
          style={[styles.saveBtn, { backgroundColor: accentColor }, saving && { opacity: 0.7 }]}
          onPress={onSave}
          disabled={saving}
        >
          {saving ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <>
              <Ionicons name="checkmark-circle-outline" size={20} color="#FFFFFF" />
              <Text style={styles.saveText}>Save Changes</Text>
            </>
          )}
        </TouchableOpacity>

        <View style={{ height: 60 + insets.bottom }} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  loader: { flex: 1, justifyContent: "center", alignItems: "center", backgroundColor: "#F8FAFC" },

  header: {
    paddingTop: 50,
    paddingBottom: 18,
    paddingHorizontal: 16,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: "rgba(255,255,255,0.2)",
    alignItems: "center",
    justifyContent: "center",
  },
  headerTitle: { color: "#FFFFFF", fontSize: 18, fontWeight: "800" },
  headerSub: { color: "rgba(255,255,255,0.75)", fontSize: 12 },
  roleBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 20,
  },
  roleBadgeText: { color: "#FFFFFF", fontSize: 11, fontWeight: "700" },

  content: { padding: 20 },

  sectionTitle: {
    fontSize: 14,
    fontWeight: "800",
    color: "#0F172A",
    marginTop: 20,
    marginBottom: 14,
    borderLeftWidth: 3,
    paddingLeft: 10,
  },

  fieldWrap: { marginBottom: 14 },
  fieldLabel: { fontSize: 12, fontWeight: "700", color: "#334155", marginBottom: 4 },
  fieldHint: { fontSize: 11, color: "#64748B", marginBottom: 6 },
  input: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 14,
    color: "#0F172A",
  },
  inputMulti: { minHeight: 90 },

  readonlyField: {
    backgroundColor: "#F8FAFC",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    padding: 14,
    marginBottom: 14,
  },
  readonlyText: { fontSize: 14, color: "#64748B", marginTop: 4 },

  infoCard: {
    flexDirection: "row",
    backgroundColor: "#F0FDF9",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#99F6E4",
    padding: 14,
    gap: 10,
    marginTop: 8,
    alignItems: "flex-start",
  },
  infoText: { flex: 1, fontSize: 13, color: "#0F766E", lineHeight: 19 },

  saveBtn: {
    borderRadius: 14,
    paddingVertical: 15,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    marginTop: 24,
  },
  saveText: { color: "#FFFFFF", fontWeight: "800", fontSize: 16 },
});
