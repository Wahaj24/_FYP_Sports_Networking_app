import { getCurrentProfile, updateCurrentProfile } from "@/services/profiles";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { Alert, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";

export default function EditProfile() {
  const router = useRouter();
  const [form, setForm] = useState({
    full_name: "",
    username: "",
    phone: "",
    city: "",
    favorite_sport: "",
    skill_level: "Intermediate",
    bio: "",
    avatar_url: "",
  });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    getCurrentProfile().then(({ data }) => {
      if (data) {
        setForm({
          full_name: data.full_name ?? "",
          username: data.username ?? "",
          phone: data.phone ?? "",
          city: data.city ?? "",
          favorite_sport: data.favorite_sport ?? "",
          skill_level: data.skill_level ?? "Intermediate",
          bio: data.bio ?? "",
          avatar_url: data.avatar_url ?? "",
        });
      }
    });
  }, []);

  const setField = (field: keyof typeof form, value: string) => {
    setForm((prev) => ({ ...prev, [field]: value }));
  };

  const onSave = async () => {
    if (!form.full_name.trim() || !form.username.trim()) {
      Alert.alert("Missing fields", "Name and username are required.");
      return;
    }

    setSaving(true);
    const { error } = await updateCurrentProfile({
      ...form,
      full_name: form.full_name.trim(),
      username: form.username.trim(),
      phone: form.phone.trim(),
      city: form.city.trim(),
      favorite_sport: form.favorite_sport.trim(),
      skill_level: form.skill_level.trim() || "Intermediate",
      bio: form.bio.trim(),
      avatar_url: form.avatar_url.trim(),
    });
    setSaving(false);

    if (error) {
      Alert.alert("Update failed", error.message);
      return;
    }

    Alert.alert("Profile updated", "Your sports profile is ready.", [
      { text: "OK", onPress: () => router.back() },
    ]);
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={{ paddingBottom: 40 }}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()}>
          <Ionicons name="arrow-back" size={24} color="#FFFFFF" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Edit Profile</Text>
      </View>

      <View style={styles.card}>
        {[
          ["full_name", "Full name"],
          ["username", "Username"],
          ["phone", "Phone"],
          ["city", "City"],
          ["favorite_sport", "Favorite sport"],
          ["skill_level", "Skill level"],
          ["avatar_url", "Avatar URL"],
        ].map(([field, label]) => (
          <View key={field} style={styles.field}>
            <Text style={styles.label}>{label}</Text>
            <TextInput
              value={form[field as keyof typeof form]}
              onChangeText={(value) => setField(field as keyof typeof form, value)}
              style={styles.input}
              placeholder={label}
              autoCapitalize={field === "username" ? "none" : "words"}
            />
          </View>
        ))}
        <Text style={styles.label}>Bio</Text>
        <TextInput
          value={form.bio}
          onChangeText={(value) => setField("bio", value)}
          style={[styles.input, styles.bio]}
          placeholder="Tell players about your sports style"
          multiline
        />
        <TouchableOpacity style={styles.saveBtn} onPress={onSave} disabled={saving}>
          <Text style={styles.saveText}>{saving ? "Saving..." : "Save Profile"}</Text>
        </TouchableOpacity>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#F8FAFC" },
  header: { backgroundColor: "#16A34A", padding: 16, flexDirection: "row", alignItems: "center" },
  headerTitle: { color: "#FFFFFF", marginLeft: 12, fontSize: 20, fontWeight: "800" },
  card: { backgroundColor: "#FFFFFF", margin: 16, padding: 16, borderRadius: 16, borderWidth: 1, borderColor: "#E5E7EB" },
  field: { marginBottom: 12 },
  label: { color: "#334155", fontWeight: "800", marginBottom: 6, fontSize: 12 },
  input: { backgroundColor: "#F8FAFC", borderWidth: 1, borderColor: "#E5E7EB", borderRadius: 12, padding: 12, color: "#0F172A" },
  bio: { minHeight: 90, textAlignVertical: "top", marginBottom: 14 },
  saveBtn: { backgroundColor: "#16A34A", borderRadius: 12, padding: 14, alignItems: "center" },
  saveText: { color: "#FFFFFF", fontWeight: "800" },
});
