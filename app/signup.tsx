import { signUpWithEmail, signInWithGoogle, signInWithFacebook } from "@/services/auth";
import * as Location from "expo-location";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useState } from "react";
import {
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
import { useTheme, Colors } from "@/constants/theme";

export default function Signup() {
  const router = useRouter();
  const { theme, isDark } = useTheme();
  const styles = getStyles(theme, isDark);

  const [fullName, setFullName] = useState("");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [sport, setSport] = useState("");
  const [skillLevel, setSkillLevel] = useState("Intermediate");
  const [gender, setGender] = useState("Prefer not to say");
  const [city, setCity] = useState("");
  const [latitude, setLatitude] = useState<number | null>(null);
  const [longitude, setLongitude] = useState<number | null>(null);
  const [isLocating, setIsLocating] = useState(false);
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [acceptTerms, setAcceptTerms] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [errors, setErrors] = useState<Record<string, string>>({});

  const validateForm = () => {
    const nextErrors: Record<string, string> = {};

    if (!fullName.trim()) {
      nextErrors.fullName = "Full name is required.";
    }

    if (!username.trim()) {
      nextErrors.username = "Username is required.";
    } else if (username.trim().length < 3) {
      nextErrors.username = "Username must be at least 3 characters.";
    }

    if (!email.trim()) {
      nextErrors.email = "Email is required.";
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      nextErrors.email = "Enter a valid email address.";
    }

    if (!phone.trim()) {
      nextErrors.phone = "Phone number is required.";
    } else if (!/^\+?[0-9\s-]{7,15}$/.test(phone.trim())) {
      nextErrors.phone = "Enter a valid phone number.";
    }

    if (!sport.trim()) {
      nextErrors.sport = "Favorite sport is required.";
    }

    if (!city.trim()) {
      nextErrors.city = "City is required.";
    }

    if (!password) {
      nextErrors.password = "Password is required.";
    } else if (password.length < 8) {
      nextErrors.password = "Password must be at least 8 characters.";
    } else if (!/(?=.*[a-z])(?=.*[A-Z])(?=.*[0-9])/.test(password)) {
      nextErrors.password = "Password must include uppercase, lowercase, and a number.";
    }

    if (!confirmPassword) {
      nextErrors.confirmPassword = "Please confirm your password.";
    } else if (confirmPassword !== password) {
      nextErrors.confirmPassword = "Passwords do not match.";
    }

    if (!acceptTerms) {
      nextErrors.acceptTerms = "You must agree to the terms and privacy policy.";
    }

    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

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
            clearError("city");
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

  const showTerms = () => {
    router.push({ pathname: "/legal", params: { type: "terms" } } as any);
  };

  const showPrivacyPolicy = () => {
    router.push("/legal" as any);
  };

  const handleSignup = async () => {
    if (!validateForm()) {
      return;
    }

    setIsSubmitting(true);

    const { error } = await signUpWithEmail({
      email: email.trim(),
      password,
      fullName: fullName.trim(),
      username: username.trim(),
      phone: phone.trim(),
      city: city.trim(),
      favoriteSport: sport.trim(),
      skillLevel,
      gender,
      latitude,
      longitude,
    });

    setIsSubmitting(false);

    if (error) {
      if (__DEV__) {
        console.error("[Signup] error:", error);
      }
      const msg = error.message?.toLowerCase() || "";
      if (msg.includes("already registered") || msg.includes("already exists") || msg.includes("email_taken") || msg.includes("unique_email")) {
        Alert.alert("Sign up failed", "An account with this email already exists.");
      } else if (msg.includes("username") && (msg.includes("duplicate") || msg.includes("unique") || msg.includes("already exists"))) {
        Alert.alert("Sign up failed", "This username is already taken. Please choose another one.");
      } else {
        Alert.alert("Sign up failed", "Something went wrong. Please try again.");
      }
      return;
    }

    Alert.alert("Account created", "Your account is ready. Please sign in.", [
      { text: "Continue", onPress: () => router.replace("/") },
    ]);
  };

  const clearError = (field: string) => {
    if (errors[field]) {
      const nextErrors = { ...errors };
      delete nextErrors[field];
      setErrors(nextErrors);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior="padding"
    >
      <ScrollView
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.scrollContent}
      >
        <View style={styles.header}>
          <View style={styles.logoCircle}>
            <Ionicons name="trophy-outline" size={34} color={theme.primary} />
          </View>

          <Text style={styles.appTitle}>
            Sports Matchmaking{"\n"}& Networking Platform
          </Text>

          <Text style={styles.appSubtitle}>Create your player profile</Text>
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Create Account</Text>
          <Text style={styles.cardSubtitle}>
            Join players, build your network, and find your next game.
          </Text>

          <View style={styles.inputWrapper}>
            <Ionicons name="person-outline" size={18} color={theme.placeholder} />
            <TextInput
              placeholder="Full Name"
              style={styles.input}
              placeholderTextColor={theme.placeholder}
              value={fullName}
              onChangeText={(value) => {
                setFullName(value);
                clearError("fullName");
              }}
            />
          </View>
          {errors.fullName ? <Text style={styles.errorText}>{errors.fullName}</Text> : null}

          <View style={styles.inputWrapper}>
            <Ionicons name="at-outline" size={18} color={theme.placeholder} />
            <TextInput
              placeholder="Username"
              style={styles.input}
              placeholderTextColor={theme.placeholder}
              autoCapitalize="none"
              value={username}
              onChangeText={(value) => {
                setUsername(value);
                clearError("username");
              }}
            />
          </View>
          {errors.username ? <Text style={styles.errorText}>{errors.username}</Text> : null}

          <View style={styles.inputWrapper}>
            <Ionicons name="mail-outline" size={18} color={theme.placeholder} />
            <TextInput
              placeholder="Email"
              style={styles.input}
              placeholderTextColor={theme.placeholder}
              keyboardType="email-address"
              autoCapitalize="none"
              value={email}
              onChangeText={(value) => {
                setEmail(value);
                clearError("email");
              }}
            />
          </View>
          {errors.email ? <Text style={styles.errorText}>{errors.email}</Text> : null}

          <View style={styles.inputWrapper}>
            <Ionicons name="call-outline" size={18} color={theme.placeholder} />
            <TextInput
              placeholder="Phone Number"
              style={styles.input}
              placeholderTextColor={theme.placeholder}
              keyboardType="phone-pad"
              value={phone}
              onChangeText={(value) => {
                setPhone(value);
                clearError("phone");
              }}
            />
          </View>
          {errors.phone ? <Text style={styles.errorText}>{errors.phone}</Text> : null}

          <Text style={styles.fieldLabel}>Favorite Sport</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 12 }}>
            {["Cricket", "Football", "Badminton", "Tennis", "Basketball", "Volleyball", "Running", "Gym/Fitness"].map((s) => (
              <TouchableOpacity
                key={s}
                style={[styles.skillChip, { marginRight: 8, paddingHorizontal: 16 }, sport === s && styles.skillChipActive]}
                onPress={() => {
                  setSport(s);
                  clearError("sport");
                }}
              >
                <Text style={[styles.skillText, sport === s && styles.skillTextActive]}>{s}</Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
          {errors.sport ? <Text style={styles.errorText}>{errors.sport}</Text> : null}

          <Text style={styles.fieldLabel}>Skill Level</Text>
          <View style={styles.skillRow}>
            {["Beginner", "Intermediate", "Advanced"].map((level) => (
              <TouchableOpacity
                key={level}
                style={[styles.skillChip, skillLevel === level && styles.skillChipActive]}
                onPress={() => setSkillLevel(level)}
              >
                <Text style={[styles.skillText, skillLevel === level && styles.skillTextActive]}>
                  {level}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          <Text style={styles.fieldLabel}>Gender</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 12 }}>
            {["Male", "Female", "Other", "Prefer not to say"].map((g) => (
              <TouchableOpacity
                key={g}
                style={[styles.skillChip, { marginRight: 8, paddingHorizontal: 16, width: "auto" }, gender === g && styles.skillChipActive]}
                onPress={() => setGender(g)}
              >
                <Text style={[styles.skillText, gender === g && styles.skillTextActive]}>{g}</Text>
              </TouchableOpacity>
            ))}
          </ScrollView>

          <View style={styles.row}>
            <View style={styles.halfInputContainer}>
              <View style={styles.inputWrapper}>
                <Ionicons name="location-outline" size={18} color={theme.placeholder} />
                <TextInput
                  placeholder="City"
                  style={styles.input}
                  placeholderTextColor={theme.placeholder}
                  value={city}
                  onChangeText={(value) => {
                    setCity(value);
                    clearError("city");
                  }}
                />
              </View>
              {errors.city ? <Text style={styles.errorText}>{errors.city}</Text> : null}
            </View>
          </View>
          
          <TouchableOpacity style={styles.locationBtn} onPress={handleGetLocation} disabled={isLocating}>
            <Ionicons name="navigate-outline" size={20} color="#FFFFFF" />
            <Text style={styles.locationBtnText}>
              {isLocating ? "Locating..." : latitude ? "Location Saved!" : "Use Current Location"}
            </Text>
          </TouchableOpacity>

          <View style={[styles.inputWrapper, { marginTop: 15 }]}>
            <Ionicons name="lock-closed-outline" size={18} color={theme.placeholder} />
            <TextInput
              placeholder="Password"
              style={styles.input}
              placeholderTextColor={theme.placeholder}
              secureTextEntry={!showPassword}
              value={password}
              onChangeText={(value) => {
                setPassword(value);
                clearError("password");
              }}
            />
            <TouchableOpacity onPress={() => setShowPassword((prev) => !prev)}>
              <Ionicons
                name={showPassword ? "eye-off-outline" : "eye-outline"}
                size={18}
                color={theme.placeholder}
              />
            </TouchableOpacity>
          </View>
          {errors.password ? <Text style={styles.errorText}>{errors.password}</Text> : null}

          <View style={styles.inputWrapper}>
            <Ionicons name="lock-closed-outline" size={18} color={theme.placeholder} />
            <TextInput
              placeholder="Confirm Password"
              style={styles.input}
              placeholderTextColor={theme.placeholder}
              secureTextEntry={!showConfirmPassword}
              value={confirmPassword}
              onChangeText={(value) => {
                setConfirmPassword(value);
                clearError("confirmPassword");
              }}
            />
            <TouchableOpacity onPress={() => setShowConfirmPassword((prev) => !prev)}>
              <Ionicons
                name={showConfirmPassword ? "eye-off-outline" : "eye-outline"}
                size={18}
                color={theme.placeholder}
              />
            </TouchableOpacity>
          </View>
          {errors.confirmPassword ? (
            <Text style={styles.errorText}>{errors.confirmPassword}</Text>
          ) : null}

          <TouchableOpacity
            style={styles.termsRow}
            onPress={() => {
              setAcceptTerms((prev) => !prev);
              clearError("acceptTerms");
            }}
            activeOpacity={0.85}
          >
            <View style={[styles.checkbox, acceptTerms && styles.checkboxChecked]}>
              {acceptTerms ? <Ionicons name="checkmark" size={14} color="#FFFFFF" /> : null}
            </View>
            <Text style={styles.termsText}>
              I agree to the{" "}
              <Text style={styles.link} onPress={showTerms}>
                Terms
              </Text>{" "}
              and{" "}
              <Text style={styles.link} onPress={showPrivacyPolicy}>
                Privacy Policy
              </Text>
            </Text>
          </TouchableOpacity>
          {errors.acceptTerms ? <Text style={styles.errorText}>{errors.acceptTerms}</Text> : null}

          <TouchableOpacity
            style={[styles.primaryBtn, isSubmitting && styles.disabledBtn]}
            onPress={handleSignup}
            activeOpacity={0.9}
            disabled={isSubmitting}
          >
            <Text style={styles.primaryBtnText}>
              {isSubmitting ? "Creating Account..." : "Create Account"}
            </Text>
          </TouchableOpacity>

          <View style={styles.dividerRow}>
            <View style={styles.divider} />
            <Text style={styles.dividerText}>Or sign up with</Text>
            <View style={styles.divider} />
          </View>

          <View style={styles.socialRow}>
            <TouchableOpacity
              style={styles.socialBtn}
              onPress={async () => {
                const { error } = await signInWithGoogle();
                if (error) {
                  if (__DEV__) {
                    console.error("Google signup error:", error);
                  }
                  Alert.alert("Sign up failed", "Google sign up is currently unavailable. Please sign up using the form.");
                }
              }}
            >
              <Ionicons name="logo-google" size={20} color="#EA4335" />
              <Text style={styles.socialText}>Google</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.socialBtn}
              onPress={async () => {
                const { error } = await signInWithFacebook();
                if (error) {
                  if (__DEV__) {
                    console.error("Facebook signup error:", error);
                  }
                  Alert.alert("Sign up failed", "Facebook sign up is currently unavailable. Please sign up using the form.");
                }
              }}
            >
              <Ionicons name="logo-facebook" size={20} color="#1877F2" />
              <Text style={styles.socialText}>Facebook</Text>
            </TouchableOpacity>
          </View>

          <Text style={styles.footerText}>
            Already have an account?{" "}
            <Text style={styles.link} onPress={() => router.back()}>
              Sign In
            </Text>
          </Text>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const getStyles = (theme: typeof Colors.light, isDark: boolean) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: isDark ? theme.background : theme.primary,
  },

  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: 48,
    paddingBottom: 34,
  },

  header: {
    alignItems: "center",
    marginBottom: 24,
  },

  logoCircle: {
    backgroundColor: theme.card,
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 14,
  },

  appTitle: {
    color: isDark ? theme.text : "#FFFFFF",
    fontSize: 22,
    fontWeight: "700",
    textAlign: "center",
  },

  appSubtitle: {
    color: isDark ? theme.mutedText : "#DCFCE7",
    marginTop: 6,
    fontSize: 14,
  },

  card: {
    backgroundColor: theme.card,
    borderRadius: 22,
    padding: 22,
    borderWidth: isDark ? 1 : 0,
    borderColor: theme.border,
  },

  cardTitle: {
    fontSize: 22,
    fontWeight: "700",
    marginBottom: 6,
    color: theme.text,
  },

  cardSubtitle: {
    color: theme.mutedText,
    fontSize: 14,
    marginBottom: 16,
  },

  inputWrapper: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: theme.input,
    borderWidth: 1,
    borderColor: theme.border,
    borderRadius: 14,
    paddingHorizontal: 14,
    marginBottom: 8,
  },

  input: {
    flex: 1,
    paddingVertical: 12,
    marginLeft: 8,
    fontSize: 15,
    color: theme.text,
  },

  row: {
    flexDirection: "row",
    columnGap: 10,
  },

  halfInputContainer: {
    flex: 1,
  },

  errorText: {
    color: theme.danger,
    fontSize: 12,
    marginBottom: 10,
    marginLeft: 4,
  },

  locationBtn: {
    flexDirection: "row",
    backgroundColor: isDark ? "#2563EB" : "#3B82F6",
    paddingVertical: 12,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 10,
  },
  locationBtnText: { color: "#FFFFFF", fontSize: 14, fontWeight: "600", marginLeft: 8 },

  fieldLabel: {
    color: theme.text,
    fontSize: 13,
    fontWeight: "700",
    marginBottom: 8,
    marginLeft: 4,
  },

  skillRow: {
    flexDirection: "row",
    columnGap: 8,
    marginBottom: 12,
  },

  skillChip: {
    flex: 1,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: theme.border,
    paddingVertical: 10,
    alignItems: "center",
    backgroundColor: isDark ? theme.input : theme.chip,
  },

  skillChipActive: {
    backgroundColor: theme.primary,
    borderColor: theme.primary,
  },

  skillText: {
    color: theme.mutedText,
    fontSize: 12,
    fontWeight: "700",
  },

  skillTextActive: {
    color: "#FFFFFF",
  },

  termsRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    marginTop: 2,
    marginBottom: 8,
  },

  checkbox: {
    width: 20,
    height: 20,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: theme.border,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 1,
    marginRight: 10,
    backgroundColor: theme.input,
  },

  checkboxChecked: {
    backgroundColor: theme.primary,
    borderColor: theme.primary,
  },

  termsText: {
    flex: 1,
    color: theme.mutedText,
    fontSize: 13,
    lineHeight: 18,
  },

  primaryBtn: {
    backgroundColor: theme.primary,
    paddingVertical: 14,
    borderRadius: 14,
    alignItems: "center",
    marginTop: 6,
  },

  disabledBtn: {
    opacity: 0.8,
  },

  primaryBtnText: {
    color: "#FFFFFF",
    fontSize: 16,
    fontWeight: "700",
  },

  dividerRow: {
    flexDirection: "row",
    alignItems: "center",
    marginVertical: 18,
  },

  futureAuthBox: {
    backgroundColor: theme.card,
    borderRadius: 12,
    padding: 12,
    marginTop: 14,
  },

  futureAuthText: {
    color: theme.mutedText,
    fontSize: 12,
    textAlign: "center",
  },

  divider: {
    flex: 1,
    height: 1,
    backgroundColor: theme.border,
  },

  dividerText: {
    marginHorizontal: 10,
    color: theme.placeholder,
    fontSize: 13,
  },

  socialRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    columnGap: 10,
  },

  socialBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    width: "48%",
    borderWidth: 1,
    borderColor: theme.border,
    paddingVertical: 12,
    borderRadius: 14,
    backgroundColor: theme.card,
  },

  socialText: {
    marginLeft: 8,
    fontWeight: "600",
    color: theme.text,
  },

  footerText: {
    textAlign: "center",
    marginTop: 18,
    color: theme.mutedText,
  },

  link: {
    color: theme.primary,
    fontWeight: "700",
  },
});
