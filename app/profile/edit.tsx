import AvailabilityEditor from "@/components/AvailabilityEditor";
import { getCurrentProfile, updateCurrentProfile } from "@/services/profiles";
import type { AvailabilitySlot } from "@/types/matchmaking";
import { resolveAvailabilitySlots, validateAvailabilitySlots } from "@/utils/availability";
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
  type TextInputProps,
  TouchableOpacity,
  View,
  FlatList,
  Modal,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

const CITY_OPTIONS = [
  "Karachi", "Lahore", "Islamabad", "Rawalpindi", "Faisalabad",
  "Multan", "Peshawar", "Quetta", "Sialkot", "Gujranwala",
  "Hyderabad", "Abbottabad", "Bahawalpur", "Sargodha", "Sukkur",
];

const SPORT_OPTIONS = [
  "Football", "Cricket", "Basketball", "Badminton", "Tennis",
  "Volleyball", "Table Tennis", "Hockey", "Squash", "Futsal",
  "Swimming", "Running", "Gym/Fitness", "Cycling", "Athletics",
];

const SKILL_OPTIONS = ["Beginner", "Intermediate", "Advanced", "Professional"];

type EditableProfile = {
  role?: string | null;
  phone?: string | null;
  full_name?: string | null;
  email?: string | null;
  username?: string | null;
  city?: string | null;
  favorite_sport?: string | null;
  skill_level?: string | null;
  bio?: string | null;
  availability?: AvailabilitySlot[] | string | null;
  preferred_times?: string[] | null;
};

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
  keyboardType?: TextInputProps["keyboardType"];
  autoCapitalize?: TextInputProps["autoCapitalize"];
  multiline?: boolean;
}) {
  return (
    <View style={styles.fieldWrap}>
      <Text style={styles.fieldLabel}>{label}</Text>
      {hint ? <Text style={styles.fieldHint}>{hint}</Text> : null}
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

function PickerField({
  label,
  value,
  options,
  onSelect,
  hint,
}: {
  label: string;
  value: string;
  options: string[];
  onSelect: (v: string) => void;
  hint?: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <View style={styles.fieldWrap}>
      <Text style={styles.fieldLabel}>{label}</Text>
      {hint ? <Text style={styles.fieldHint}>{hint}</Text> : null}
      <TouchableOpacity style={styles.pickerBtn} onPress={() => setOpen(true)}>
        <Text style={[styles.pickerBtnText, !value && { color: "#94A3B8" }]}>
          {value || `Select ${label}`}
        </Text>
        <Ionicons name="chevron-down" size={16} color="#64748B" />
      </TouchableOpacity>
      <Modal visible={open} transparent animationType="fade">
        <TouchableOpacity style={styles.modalOverlay} activeOpacity={1} onPress={() => setOpen(false)}>
          <View style={styles.pickerSheet}>
            <Text style={styles.pickerSheetTitle}>{label}</Text>
            <FlatList
              data={options}
              keyExtractor={(item) => item}
              renderItem={({ item }) => (
                <TouchableOpacity
                  style={[styles.pickerOption, item === value && styles.pickerOptionSelected]}
                  onPress={() => { onSelect(item); setOpen(false); }}
                >
                  <Text style={[styles.pickerOptionText, item === value && styles.pickerOptionTextSelected]}>
                    {item}
                  </Text>
                  {item === value && <Ionicons name="checkmark" size={18} color="#16A34A" />}
                </TouchableOpacity>
              )}
            />
          </View>
        </TouchableOpacity>
      </Modal>
    </View>
  );
}

export default function EditProfile() {
  const router = useRouter();
  const [role, setRole] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const insets = useSafeAreaInsets();

  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [username, setUsername] = useState("");
  const [city, setCity] = useState("");
  const [favoriteSport, setFavoriteSport] = useState("");
  const [skillLevel, setSkillLevel] = useState("");
  const [bio, setBio] = useState("");
  const [availability, setAvailability] = useState<AvailabilitySlot[]>([]);

  const [businessName, setBusinessName] = useState("");
  const [contactEmail, setContactEmail] = useState("");

  useEffect(() => {
    const load = async () => {
      try {
        const { data, error } = await getCurrentProfile();
        if (error) {
          throw error;
        }

        const profile = data as EditableProfile | null;

        if (!profile) {
          Alert.alert("Profile unavailable", "We couldn't load your profile right now.");
          router.back();
          return;
        }

        setRole(profile.role ?? "user");
        setPhone(profile.phone ?? "");
        setFullName(profile.full_name ?? "");
        setContactEmail(profile.email ?? "");

        if (profile.role === "vendor") {
          setBusinessName(profile.full_name ?? "");
          setCity(profile.city ?? "");
          return;
        }

        setUsername(profile.username ?? "");
        setCity(profile.city ?? "");
        setFavoriteSport(profile.favorite_sport ?? "");
        setSkillLevel(profile.skill_level ?? "");
        setBio(profile.bio ?? "");
        setAvailability(resolveAvailabilitySlots(profile));
      } catch (error) {
        const message =
          error instanceof Error ? error.message : "Please try again.";
        Alert.alert("Profile load failed", message);
      } finally {
        setLoading(false);
      }
    };

    load();
  }, [router]);

  const onSave = async () => {
    if (!fullName.trim() && !businessName.trim()) {
      Alert.alert("Required", "Name is required.");
      return;
    }

    const availabilityError = validateAvailabilitySlots(availability);
    if (availabilityError) {
      Alert.alert("Availability Error", availabilityError);
      return;
    }

    setSaving(true);

    // Build only the fields that belong to this role
    const updates =
      role === "vendor"
        ? {
            full_name: businessName.trim() || fullName.trim(),
            phone: phone.trim() || undefined,
            city: city || undefined,
          }
        : {
            full_name: fullName.trim(),
            username: username.trim() || undefined,
            phone: phone.trim() || undefined,
            city: city || undefined,
            favorite_sport: favoriteSport || undefined,
            skill_level: skillLevel || "Intermediate",
            bio: bio.trim() || undefined,
            availability: availability.length > 0 ? availability : undefined,
          };

    try {
      const { error } = await updateCurrentProfile(updates);
      if (error) {
        // updateCurrentProfile already returns a friendly message
        Alert.alert("Could not save profile", error.message || "Please try again.");
        return;
      }

      Alert.alert(
        "Profile updated",
        role === "vendor"
          ? "Your vendor profile has been saved."
          : "Your sports profile is ready.",
        [{ text: "OK", onPress: () => router.back() }]
      );
    } catch {
      Alert.alert("Could not save profile", "Please try again.");
    } finally {
      setSaving(false);
    }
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
      behavior="padding"
    >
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
        <View style={[styles.roleBadge, { backgroundColor: "rgba(255,255,255,0.2)" }]}>
          <Ionicons
            name={isVendor ? "business-outline" : "person-outline"}
            size={12}
            color="#FFFFFF"
          />
          <Text style={styles.roleBadgeText}>{isVendor ? "Vendor" : "Player"}</Text>
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {isVendor ? (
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
            <PickerField
              label="City"
              value={city}
              options={CITY_OPTIONS}
              onSelect={setCity}
              hint="Choose your business/operation city"
            />

            <Text style={[styles.sectionTitle, { borderLeftColor: accentColor }]}>
              Account
            </Text>

            <View style={styles.readonlyField}>
              <Text style={styles.fieldLabel}>Email</Text>
              <Text style={styles.readonlyText}>{contactEmail || "No email available"}</Text>
              <Text style={styles.fieldHint}>Email cannot be changed here</Text>
            </View>

            <View style={styles.infoCard}>
              <Ionicons name="information-circle-outline" size={18} color="#0F766E" />
              <Text style={styles.infoText}>
                To update venue details (name, hours, pricing, sports), use the{" "}
                <Text style={{ fontWeight: "800" }}>Edit</Text> button on each venue card in
                your Dashboard.
              </Text>
            </View>
          </>
        ) : (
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
            <PickerField
              label="City"
              value={city}
              options={CITY_OPTIONS}
              onSelect={setCity}
              hint="Choose the city where you play"
            />

            <Text style={[styles.sectionTitle, { borderLeftColor: accentColor }]}>
              Sports Profile
            </Text>

            <PickerField
              label="Favourite Sport"
              value={favoriteSport}
              options={SPORT_OPTIONS}
              onSelect={setFavoriteSport}
            />
            <PickerField
              label="Skill Level"
              value={skillLevel}
              options={SKILL_OPTIONS}
              onSelect={setSkillLevel}
              hint="Be honest — this helps us match you better"
            />
            <Field
              label="Bio"
              value={bio}
              onChangeText={setBio}
              placeholder="Tell players about your sports style..."
              multiline
            />
            <AvailabilityEditor
              value={availability}
              onChange={setAvailability}
              accentColor={accentColor}
            />
          </>
        )}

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

  pickerBtn: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  pickerBtnText: { fontSize: 14, color: "#0F172A" },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.45)",
    justifyContent: "flex-end",
  },
  pickerSheet: {
    backgroundColor: "#FFFFFF",
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
    maxHeight: 420,
  },
  pickerSheetTitle: {
    fontSize: 16,
    fontWeight: "800",
    color: "#0F172A",
    marginBottom: 14,
    textAlign: "center",
  },
  pickerOption: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 13,
    paddingHorizontal: 4,
    borderBottomWidth: 1,
    borderBottomColor: "#F1F5F9",
  },
  pickerOptionSelected: { backgroundColor: "#F0FDF4", borderRadius: 8 },
  pickerOptionText: { fontSize: 15, color: "#0F172A" },
  pickerOptionTextSelected: { color: "#16A34A", fontWeight: "700" },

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
