import { getCurrentUser } from "@/services/auth";
import { supabase } from "@/utils/supabase";
import * as Location from "expo-location";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useState } from "react";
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
  const [sport, setSport] = useState<string | null>(null);
  const [skillLevel, setSkillLevel] = useState<string | null>(null);
  const [city, setCity] = useState("");
  const [latitude, setLatitude] = useState<number | null>(null);
  const [longitude, setLongitude] = useState<number | null>(null);
  const [isLocating, setIsLocating] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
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
    } catch (err) {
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
        .single();

      if (profile) {
        // Update
        const { error } = await supabase
          .from("profiles")
          .update({
            favorite_sport: sport,
            skill_level: skillLevel,
            city: city.trim(),
            latitude,
            longitude,
          })
          .eq("id", user.id);
        if (error) throw error;
      } else {
        // Insert
        const { error } = await supabase
          .from("profiles")
          .insert({
            id: user.id,
            full_name: user.user_metadata?.full_name || "New Player",
            favorite_sport: sport,
            skill_level: skillLevel,
            city: city.trim(),
            latitude,
            longitude,
          });
        if (error) throw error;
      }

      router.replace("/(tabs)/home");
    } catch (error: any) {
      Alert.alert("Setup failed", error.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View style={styles.header}>
        <Ionicons name="trophy-outline" size={50} color="#16A34A" />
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

      <Text style={styles.sectionTitle}>City</Text>
      <View style={styles.inputWrapper}>
        <Ionicons name="location-outline" size={20} color="#94A3B8" />
        <TextInput
          placeholder="e.g. Lahore"
          style={styles.input}
          placeholderTextColor="#94A3B8"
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

      <TouchableOpacity
        style={[styles.btn, (!sport || !skillLevel || !city.trim() || isSubmitting) && styles.btnDisabled]}
        onPress={handleComplete}
        disabled={!sport || !skillLevel || !city.trim() || isSubmitting}
      >
        {isSubmitting ? (
          <ActivityIndicator color="#FFFFFF" />
        ) : (
          <Text style={styles.btnText}>Let's Go!</Text>
        )}
      </TouchableOpacity>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#F8FAFC" },
  content: { padding: 20, paddingBottom: 60, paddingTop: 60 },
  header: { alignItems: "center", marginBottom: 30 },
  title: { fontSize: 24, fontWeight: "800", color: "#0F172A", marginTop: 10 },
  subtitle: { fontSize: 14, color: "#64748B", marginTop: 6 },
  sectionTitle: { fontSize: 16, fontWeight: "700", color: "#0F172A", marginBottom: 10, marginTop: 20 },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  chip: {
    backgroundColor: "#FFFFFF",
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "#E2E8F0",
  },
  chipActive: { backgroundColor: "#16A34A", borderColor: "#16A34A" },
  chipText: { fontSize: 14, color: "#334155", fontWeight: "600" },
  chipTextActive: { color: "#FFFFFF" },
  row: { flexDirection: "row", gap: 10 },
  levelChip: {
    flex: 1,
    backgroundColor: "#FFFFFF",
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    alignItems: "center",
  },
  levelText: { fontSize: 13, color: "#334155", fontWeight: "600" },
  inputWrapper: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  input: { flex: 1, marginLeft: 10, fontSize: 15, color: "#0F172A" },
  locationBtn: {
    flexDirection: "row",
    backgroundColor: "#3B82F6",
    paddingVertical: 12,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 15,
  },
  locationBtnText: { color: "#FFFFFF", fontSize: 14, fontWeight: "600", marginLeft: 8 },
  btn: {
    backgroundColor: "#16A34A",
    paddingVertical: 16,
    borderRadius: 14,
    alignItems: "center",
    marginTop: 40,
  },
  btnDisabled: { opacity: 0.6 },
  btnText: { color: "#FFFFFF", fontSize: 16, fontWeight: "700" },
});
