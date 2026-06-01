import { getCurrentUser } from "@/services/auth";
import { saveProfileRobustly } from "@/services/profiles";
import { useAuth } from "@/components/AuthProvider";
import AvailabilityEditor from "@/components/AvailabilityEditor";
import type { AvailabilitySlot } from "@/types/matchmaking";
import {
  buildAvailabilityPersistencePayload,
  isAvailabilityColumnMissingError,
  resolveAvailabilitySlots,
  sanitizeAvailabilitySlots,
  serializeAvailabilityToLegacyPreferences,
  validateAvailabilitySlots,
} from "@/utils/availability";
import { supabase } from "@/utils/supabase";
import * as Location from "expo-location";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { useTheme, Colors } from "@/constants/theme";

const SPORTS = [
  "Cricket",
  "Football",
  "Badminton",
  "Tennis",
  "Basketball",
  "Volleyball",
  "Running",
  "Gym/Fitness",
];

const SKILL_LEVELS = ["Beginner", "Intermediate", "Advanced"];

export default function Onboarding() {
  const router = useRouter();
  const { theme, isDark } = useTheme();
  const { skipProfileSetup, completeProfileSetup, refreshAuthState } = useAuth();
  const styles = getStyles(theme, isDark);

  const [sport, setSport] = useState<string | null>(null);
  const [skillLevel, setSkillLevel] = useState<string | null>(null);
  const [gender, setGender] = useState<string>("Prefer not to say");
  const [city, setCity] = useState("");
  const [latitude, setLatitude] = useState<number | null>(null);
  const [longitude, setLongitude] = useState<number | null>(null);
  const [availability, setAvailability] = useState<AvailabilitySlot[]>([]);
  const [isLocating, setIsLocating] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    const loadProfileDraft = async () => {
      const user = await getCurrentUser();
      if (!user) return;

      let profile:
        | {
            favorite_sport: string | null;
            skill_level: string | null;
            city: string | null;
            latitude: number | null;
            longitude: number | null;
            gender?: string | null;
            availability?: AvailabilitySlot[] | string | null;
            preferred_times?: string[] | null;
          }
        | null = null;
      let error: Error | null = null;

      const primary = await supabase
        .from("profiles")
        .select("favorite_sport, skill_level, city, latitude, longitude, gender, availability, preferred_times")
        .eq("id", user.id)
        .maybeSingle();
      profile = primary.data;
      error = primary.error;

      if (error && isAvailabilityColumnMissingError(error)) {
        const fallback = await supabase
          .from("profiles")
          .select("favorite_sport, skill_level, city, latitude, longitude, gender, preferred_times")
          .eq("id", user.id)
          .maybeSingle();
        profile = fallback.data;
        error = fallback.error;
      }

      if (!profile) return;

      setSport(profile.favorite_sport ?? null);
      setSkillLevel(profile.skill_level ?? null);
      setCity(profile.city ?? "");
      setLatitude(profile.latitude ?? null);
      setLongitude(profile.longitude ?? null);
      setGender(profile.gender ?? "Prefer not to say");
      setAvailability(resolveAvailabilitySlots(profile));
    };

    loadProfileDraft();
  }, []);

  const handleGetLocation = async () => {
    setIsLocating(true);
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== "granted") {
        Alert.alert("Permission denied", "We need location access to find matches near you.");
        return;
      }
      const location = await Location.getCurrentPositionAsync({});
      setLatitude(location.coords.latitude);
      setLongitude(location.coords.longitude);

      // Auto-fill City using reverse geocoding
      try {
        const [address] = await Location.reverseGeocodeAsync({
          latitude: location.coords.latitude,
          longitude: location.coords.longitude,
        });
        if (address) {
          const foundCity = address.city || address.subregion || address.region;
          if (foundCity) {
            setCity(foundCity);
          }
        }
      } catch (e) {
        console.warn("Reverse geocode failed", e);
      }

      Alert.alert("Success", "Location saved!");
    } catch {
      Alert.alert("Error", "Could not fetch location.");
    } finally {
      setIsLocating(false);
    }
  };

  const handleComplete = async () => {
    if (!sport || !skillLevel || !city.trim()) {
      Alert.alert("Missing fields", "Please complete all fields to continue.");
      return;
    }

    const availabilityError = validateAvailabilitySlots(availability);
    if (availabilityError) {
      Alert.alert("Availability Error", availabilityError);
      return;
    }

    const sanitizedAvailability = sanitizeAvailabilitySlots(availability);
    const availabilityPayload = buildAvailabilityPersistencePayload(
      sanitizedAvailability
    );

    setIsSubmitting(true);
    try {
      const user = await getCurrentUser();
      if (!user) {
        throw new Error("No user found.");
      }

      // Check if profile exists
      const { data: profile } = await supabase
        .from("profiles")
        .select("id")
        .eq("id", user.id)
        .maybeSingle();

      const preferredTimes = serializeAvailabilityToLegacyPreferences(
        sanitizedAvailability
      );

      const payload = {
        favorite_sport: sport,
        skill_level: skillLevel,
        city: city.trim(),
        latitude,
        longitude,
        gender: gender || "Prefer not to say",
        profile_completed: true,
        preferred_times: preferredTimes,
        ...availabilityPayload,
      } as Record<string, unknown>;

      let success = false;
      let saveError = null;

      if (!profile) {
        const insertPayload = {
          id: user.id,
          full_name: user.user_metadata?.full_name || "New Player",
          email: user.email ?? null,
          created_at: new Date().toISOString(),
          ...payload,
        };
        const res = await saveProfileRobustly("insert", user.id, insertPayload);
        success = res.success;
        saveError = res.error;
      } else {
        const updatePayload = {
          email: user.email ?? undefined,
          ...payload,
        };
        const res = await saveProfileRobustly("update", user.id, updatePayload);
        success = res.success;
        saveError = res.error;
      }

      if (!success) {
        throw saveError || new Error("Failed to save profile.");
      }

      // Clear setup skipped flag as they successfully completed onboarding
      await completeProfileSetup();

      // Refresh AuthProvider profile state
      await refreshAuthState();

      router.replace("/(tabs)/home");
    } catch (error) {
      if (typeof __DEV__ !== "undefined" && __DEV__) {
        console.error("[Onboarding] Error saving profile:", error);
      }
      Alert.alert("Setup could not be completed", "Please check your network and try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSkip = async () => {
    await skipProfileSetup();
    router.replace("/(tabs)/home");
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View style={styles.header}>
        <Ionicons name="trophy-outline" size={50} color={theme.primary} />
        <Text style={styles.title}>Complete Your Profile</Text>
        <Text style={styles.subtitle}>Help us match you with the right players.</Text>
      </View>

      <Text style={styles.sectionTitle}>Favorite Sport</Text>
      <View style={styles.grid}>
        {SPORTS.map((s) => (
          <TouchableOpacity
            key={s}
            style={[styles.chip, sport === s && styles.chipActive]}
            onPress={() => setSport(s)}
          >
            <Text style={[styles.chipText, sport === s && styles.chipTextActive]}>{s}</Text>
          </TouchableOpacity>
        ))}
      </View>

      <Text style={styles.sectionTitle}>Skill Level</Text>
      <View style={styles.row}>
        {SKILL_LEVELS.map((level) => (
          <TouchableOpacity
            key={level}
            style={[styles.levelChip, skillLevel === level && styles.chipActive]}
            onPress={() => setSkillLevel(level)}
          >
            <Text style={[styles.levelText, skillLevel === level && styles.chipTextActive]}>
              {level}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      <Text style={styles.sectionTitle}>Gender</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 12 }}>
        {["Male", "Female", "Other", "Prefer not to say"].map((g) => (
          <TouchableOpacity
            key={g}
            style={[styles.chip, { marginRight: 8, paddingHorizontal: 16 }, gender === g && styles.chipActive]}
            onPress={() => setGender(g)}
          >
            <Text style={[styles.chipText, gender === g && styles.chipTextActive]}>{g}</Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      <Text style={styles.sectionTitle}>City</Text>
      <View style={styles.inputWrapper}>
        <Ionicons name="location-outline" size={20} color={theme.placeholder} />
        <TextInput
          placeholder="e.g. Lahore"
          style={styles.input}
          placeholderTextColor={theme.placeholder}
          value={city}
          onChangeText={setCity}
        />
      </View>
      <TouchableOpacity style={styles.locationBtn} onPress={handleGetLocation} disabled={isLocating}>
        <Ionicons name="navigate-outline" size={20} color="#FFFFFF" />
        <Text style={styles.locationBtnText}>
          {isLocating ? "Locating..." : latitude ? "Location Saved!" : "Use Current Location"}
        </Text>
      </TouchableOpacity>

      <View style={styles.availabilityWrap}>
        <AvailabilityEditor
          value={availability}
          onChange={setAvailability}
          accentColor={theme.primary}
        />
      </View>

      <TouchableOpacity
        style={[styles.btn, (!sport || !skillLevel || !city.trim() || isSubmitting) && styles.btnDisabled]}
        onPress={handleComplete}
        disabled={!sport || !skillLevel || !city.trim() || isSubmitting}
      >
        {isSubmitting ? (
          <ActivityIndicator color="#FFFFFF" />
        ) : (
          <Text style={styles.btnText}>Let&apos;s Go!</Text>
        )}
      </TouchableOpacity>

      <TouchableOpacity
        style={styles.skipBtn}
        onPress={handleSkip}
        disabled={isSubmitting}
      >
        <Text style={styles.skipBtnText}>Complete Later</Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

const getStyles = (theme: typeof Colors.light, isDark: boolean) => StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.background },
  content: { padding: 20, paddingBottom: 60, paddingTop: 60 },
  header: { alignItems: "center", marginBottom: 30 },
  title: { fontSize: 24, fontWeight: "800", color: theme.text, marginTop: 10 },
  subtitle: { fontSize: 14, color: theme.mutedText, marginTop: 6 },
  sectionTitle: { fontSize: 16, fontWeight: "700", color: theme.text, marginBottom: 10, marginTop: 20 },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  chip: {
    backgroundColor: isDark ? theme.input : theme.chip,
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: theme.border,
  },
  chipActive: { backgroundColor: theme.primary, borderColor: theme.primary },
  chipText: { fontSize: 14, color: theme.mutedText, fontWeight: "600" },
  chipTextActive: { color: "#FFFFFF" },
  row: { flexDirection: "row", gap: 10 },
  levelChip: {
    flex: 1,
    backgroundColor: isDark ? theme.input : theme.chip,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: theme.border,
    alignItems: "center",
  },
  levelText: { fontSize: 13, color: theme.mutedText, fontWeight: "600" },
  inputWrapper: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: theme.input,
    borderWidth: 1,
    borderColor: theme.border,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  input: { flex: 1, marginLeft: 10, fontSize: 15, color: theme.text },
  locationBtn: {
    flexDirection: "row",
    backgroundColor: isDark ? "#2563EB" : "#3B82F6",
    paddingVertical: 12,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 15,
  },
  locationBtnText: { color: "#FFFFFF", fontSize: 14, fontWeight: "600", marginLeft: 8 },
  availabilityWrap: { marginTop: 20 },
  btn: {
    backgroundColor: theme.primary,
    paddingVertical: 16,
    borderRadius: 14,
    alignItems: "center",
    marginTop: 40,
  },
  btnDisabled: { opacity: 0.6 },
  btnText: { color: "#FFFFFF", fontSize: 16, fontWeight: "700" },
  skipBtn: {
    paddingVertical: 16,
    alignItems: "center",
    marginTop: 15,
  },
  skipBtnText: {
    color: theme.mutedText,
    fontSize: 15,
    fontWeight: "600",
    textDecorationLine: "underline",
  },
});
