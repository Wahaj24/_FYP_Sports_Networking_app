import { signUpWithEmail, signInWithGoogle } from "@/services/auth";
import { supabase } from "@/utils/supabase";
import { ensureCurrentProfileRecord, getPostAuthRoute, type AuthProfileRecord } from "@/services/profiles";
import * as Location from "expo-location";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useState, useCallback } from "react";
import {
  Alert,
  KeyboardAvoidingView,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { useTheme, Colors } from "@/constants/theme";
import { CustomInput } from "@/components/ui/CustomInput";
import PrimaryButton from "@/components/ui/PrimaryButton";
import SecondaryButton from "@/components/ui/SecondaryButton";
import { useToast } from "@/hooks/useToast";

// ─── Validation rules ────────────────────────────────────────────────────────

/** ^[A-Za-z ]{2,}$ — letters and spaces only, minimum 2 characters */
const FULL_NAME_REGEX = /^[A-Za-z ]{2,}$/;

/** ^[a-z0-9._]{3,}$ — lowercase, numbers, underscore, dot only, minimum 3 characters */
const USERNAME_REGEX = /^[a-z0-9._]{3,}$/;

/** Basic email shape validation */
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** ^(?=.*[A-Za-z])(?=.*\d).{8,}$ — at least one letter, one number, 8+ chars */
const PASSWORD_REGEX = /^(?=.*[A-Za-z])(?=.*\d).{8,}$/;

/**
 * E.164 phone: must start with +, country code [1-9], then 7–14 more digits.
 * Examples: +923001234567  +447911123456  +14155552671
 */
const PHONE_E164_REGEX = /^\+[1-9]\d{7,14}$/;

/**
 * Normalise Pakistani local numbers (03xxxxxxxxx) to E.164 (+923xxxxxxxxx).
 * All other values are returned as-is (trimmed).
 */
function normalisePhone(value: string): string {
  const trimmed = value.trim();
  if (/^03\d{9}$/.test(trimmed)) {
    return "+92" + trimmed.slice(1);
  }
  return trimmed;
}

type FieldErrors = {
  fullName: string;
  username: string;
  email: string;
  password: string;
  confirmPassword: string;
  phone: string;
  sport: string;
  city: string;
  acceptTerms: string;
};

type FieldKey = keyof FieldErrors;


// ─── Per-field validators (return "" on pass, error string on fail) ───────────

function validateFullName(value: string): string {
  const trimmed = value.trim();
  if (!trimmed || !FULL_NAME_REGEX.test(trimmed)) {
    return "Name must be at least 2 characters and contain only letters.";
  }
  return "";
}

function validateUsername(value: string): string {
  if (!value || !USERNAME_REGEX.test(value)) {
    return "Username must be 3+ characters: lowercase letters, numbers, _ or . only.";
  }
  return "";
}

function validateEmail(value: string): string {
  const trimmed = value.trim();
  if (!trimmed || !EMAIL_REGEX.test(trimmed)) {
    return "Please enter a valid email address.";
  }
  return "";
}

function validatePassword(value: string): string {
  if (!value || !PASSWORD_REGEX.test(value)) {
    return "Password must be at least 8 characters with at least one letter and one number.";
  }
  return "";
}

function validateConfirmPassword(value: string, password: string): string {
  if (!value || value !== password) {
    return "Passwords do not match.";
  }
  return "";
}

/**
 * Validates a phone number after normalisation.
 * Accepts: +923001234567, +447911123456, +14155552671, or 03xxxxxxxxx (auto-converted).
 * Rejects: 123, abc123, 03-001234567, 0300 1234567, raw digits without +.
 */
function validatePhone(value: string): string {
  const normalised = normalisePhone(value);
  if (!normalised || !PHONE_E164_REGEX.test(normalised)) {
    return "Please enter a valid phone number.";
  }
  return "";
}

// ─── Component ────────────────────────────────────────────────────────────────

export default function Signup() {
  const router = useRouter();
  const { theme, isDark } = useTheme();
  const styles = getStyles(theme, isDark);
  const { showToast } = useToast();

  // Form field state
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

  // Submission state
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isGoogleSubmitting, setIsGoogleSubmitting] = useState(false);

  // Per-field error states
  const [fullNameError, setFullNameError] = useState("");
  const [usernameError, setUsernameError] = useState("");
  const [emailError, setEmailError] = useState("");
  const [phoneError, setPhoneError] = useState("");
  const [sportError, setSportError] = useState("");
  const [cityError, setCityError] = useState("");
  const [passwordError, setPasswordError] = useState("");
  const [confirmPasswordError, setConfirmPasswordError] = useState("");
  const [acceptTermsError, setAcceptTermsError] = useState("");

  // ── Helpers ────────────────────────────────────────────────────────────────

  const setFieldError = useCallback((field: FieldKey, message: string) => {
    switch (field) {
      case "fullName":
        setFullNameError(message);
        break;
      case "username":
        setUsernameError(message);
        break;
      case "email":
        setEmailError(message);
        break;
      case "phone":
        setPhoneError(message);
        break;
      case "sport":
        setSportError(message);
        break;
      case "city":
        setCityError(message);
        break;
      case "password":
        setPasswordError(message);
        break;
      case "confirmPassword":
        setConfirmPasswordError(message);
        break;
      case "acceptTerms":
        setAcceptTermsError(message);
        break;
    }
  }, []);

  const clearFieldError = useCallback((field: FieldKey) => {
    switch (field) {
      case "fullName":
        setFullNameError("");
        break;
      case "username":
        setUsernameError("");
        break;
      case "email":
        setEmailError("");
        break;
      case "phone":
        setPhoneError("");
        break;
      case "sport":
        setSportError("");
        break;
      case "city":
        setCityError("");
        break;
      case "password":
        setPasswordError("");
        break;
      case "confirmPassword":
        setConfirmPasswordError("");
        break;
      case "acceptTerms":
        setAcceptTermsError("");
        break;
    }
  }, []);

  // ── onBlur handlers ───────────────────────────────────────────────────────

  const handleFullNameBlur = useCallback(() => {
    setFullNameError(validateFullName(fullName));
  }, [fullName]);

  const handleUsernameBlur = useCallback(() => {
    setUsernameError(validateUsername(username));
  }, [username]);

  const handleEmailBlur = useCallback(() => {
    setEmailError(validateEmail(email));
  }, [email]);

  const handlePasswordBlur = useCallback(() => {
    const err = validatePassword(password);
    setPasswordError(err);
    if (confirmPassword) {
      setConfirmPasswordError(validateConfirmPassword(confirmPassword, password));
    }
  }, [password, confirmPassword]);

  const handleConfirmPasswordBlur = useCallback(() => {
    setConfirmPasswordError(validateConfirmPassword(confirmPassword, password));
  }, [confirmPassword, password]);

  const handlePhoneBlur = useCallback(() => {
    setPhoneError(validatePhone(phone));
  }, [phone]);

  // ── onChange handlers (clear error when field becomes valid) ──────────────

  const handleFullNameChange = useCallback(
    (value: string) => {
      setFullName(value);
      if (fullNameError && !validateFullName(value)) {
        setFullNameError("");
      }
    },
    [fullNameError]
  );

  const handleUsernameChange = useCallback(
    (value: string) => {
      setUsername(value);
      if (usernameError && !validateUsername(value)) {
        setUsernameError("");
      }
    },
    [usernameError]
  );

  const handleEmailChange = useCallback(
    (value: string) => {
      setEmail(value);
      if (emailError && !validateEmail(value)) {
        setEmailError("");
      }
    },
    [emailError]
  );

  const handlePasswordChange = useCallback(
    (value: string) => {
      setPassword(value);
      if (passwordError && !validatePassword(value)) {
        setPasswordError("");
      }
      if (confirmPassword && confirmPasswordError) {
        if (!validateConfirmPassword(confirmPassword, value)) {
          setConfirmPasswordError("");
        }
      }
    },
    [passwordError, confirmPasswordError, confirmPassword]
  );

  const handleConfirmPasswordChange = useCallback(
    (value: string) => {
      setConfirmPassword(value);
      if (confirmPasswordError && !validateConfirmPassword(value, password)) {
        setConfirmPasswordError("");
      }
    },
    [confirmPasswordError, password]
  );

  const handlePhoneChange = useCallback(
    (value: string) => {
      setPhone(value);
      if (phoneError && !validatePhone(value)) {
        setPhoneError("");
      }
    },
    [phoneError]
  );

  // ── Full form validation (on submit) ──────────────────────────────────────

  const validateForm = (): boolean => {
    const nameErr = validateFullName(fullName);
    const userErr = validateUsername(username);
    const emailErr = validateEmail(email);
    const phoneErr = validatePhone(phone);
    const sportErr = !sport.trim() ? "Favorite sport is required." : "";
    const cityErr = !city.trim() ? "City is required." : "";
    const passErr = validatePassword(password);
    const confirmErr = validateConfirmPassword(confirmPassword, password);
    const termsErr = !acceptTerms ? "You must agree to the terms and privacy policy." : "";

    setFullNameError(nameErr);
    setUsernameError(userErr);
    setEmailError(emailErr);
    setPhoneError(phoneErr);
    setSportError(sportErr);
    setCityError(cityErr);
    setPasswordError(passErr);
    setConfirmPasswordError(confirmErr);
    setAcceptTermsError(termsErr);

    return !(
      nameErr ||
      userErr ||
      emailErr ||
      phoneErr ||
      sportErr ||
      cityErr ||
      passErr ||
      confirmErr ||
      termsErr
    );
  };

  // ── Location helper ───────────────────────────────────────────────────────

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
            clearFieldError("city");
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

  // ── Submit handler ────────────────────────────────────────────────────────

  const handleSignup = async () => {
    // Guard: prevent double-submit while already in flight
    if (isSubmitting) return;

    // Step 1: validate all fields — stop here if anything fails
    if (!validateForm()) return;

    setIsSubmitting(true);

    try {
      // Step 2: Normalize before any network call
      const cleanEmail = email.trim().toLowerCase();
      const cleanUsername = username.trim().toLowerCase();
      const cleanFullName = fullName.trim();
      const cleanPhone = normalisePhone(phone); // E.164: +923... or as typed
      const cleanCity = city.trim();

      // Step 3: Duplicate username check (case-insensitive)
      const { data: existingUser, error: checkError } = await supabase
        .from("profiles")
        .select("id")
        .ilike("username", cleanUsername)
        .maybeSingle();

      if (checkError) {
        if (__DEV__) {
          console.error("[Signup] Error checking username uniqueness:", checkError);
        }
      }

      if (existingUser) {
        setFieldError("username", "This username is already taken.");
        return;
      }

      // Step 4: Supabase signup — only reached if ALL validation passed
      const { error } = await signUpWithEmail({
        email: cleanEmail,
        password,
        fullName: cleanFullName,
        username: cleanUsername,
        phone: cleanPhone,
        city: cleanCity,
        favoriteSport: sport.trim(),
        skillLevel,
        gender,
        latitude,
        longitude,
      });

      if (error) {
        if (__DEV__) {
          console.error("[Signup] error:", error);
        }
        const msg = error.message?.toLowerCase() || "";
        if (
          msg.includes("already registered") ||
          msg.includes("already exists") ||
          msg.includes("email_taken") ||
          msg.includes("unique_email")
        ) {
          Alert.alert("Sign up failed", "An account with this email already exists.");
        } else if (
          msg.includes("username") &&
          (msg.includes("duplicate") || msg.includes("unique") || msg.includes("already exists"))
        ) {
          setFieldError("username", "This username is already taken. Please choose another.");
        } else {
          Alert.alert("Sign up failed", "Something went wrong. Please try again.");
        }
        return;
      }

      Alert.alert("Account created", "Your account is ready. Please sign in.", [
        { text: "Continue", onPress: () => router.replace("/") },
      ]);
    } finally {
      setIsSubmitting(false);
    }
  };

  // ── Google signup ─────────────────────────────────────────────────────────

  const handleGoogleSignup = async () => {
    if (isSubmitting || isGoogleSubmitting) return;

    setIsGoogleSubmitting(true);
    const { error, friendlyMessage } = await signInWithGoogle();

    if (error) {
      if (__DEV__) {
        console.error("[Signup] Google auth error:", error);
      }
      setIsGoogleSubmitting(false);
      showToast({
        type: "error",
        message: friendlyMessage || "Unable to sign in with Google",
      });
      return;
    }

    const { data: profile, error: profileError } =
      await ensureCurrentProfileRecord<AuthProfileRecord>();

    setIsGoogleSubmitting(false);

    if (profileError) {
      if (__DEV__) {
        console.error("[PROFILE ENSURE ERROR]", {
          name: profileError?.name,
          message: profileError?.message,
          code: (profileError as any)?.code,
          status: (profileError as any)?.status,
          details: (profileError as any)?.details,
          hint: (profileError as any)?.hint,
          stack: profileError?.stack,
          raw: profileError,
        });
      }
      showToast({
        type: "error",
        message: "Unable to sign in with Google",
      });
      return;
    }

    // The AuthNavigationController will automatically redirect to the correct post-login route
  };

  // ── Render ────────────────────────────────────────────────────────────────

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

          <Text style={styles.appTitle}>PlayPal</Text>

          <Text style={styles.appSubtitle}>Your Ultimate Sports Hub</Text>
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Create Account</Text>
          <Text style={styles.cardSubtitle}>
            Join players, build your network, and find your next game.
          </Text>

          {/* Full Name */}
          <CustomInput
            placeholder="Full Name"
            leftIcon="person-outline"
            value={fullName}
            error={fullNameError}
            onChangeText={handleFullNameChange}
            onBlur={handleFullNameBlur}
          />

          {/* Username */}
          <CustomInput
            placeholder="Username"
            leftIcon="at-outline"
            autoCapitalize="none"
            value={username}
            error={usernameError}
            onChangeText={handleUsernameChange}
            onBlur={handleUsernameBlur}
          />

          {/* Email */}
          <CustomInput
            placeholder="Email"
            leftIcon="mail-outline"
            keyboardType="email-address"
            autoCapitalize="none"
            autoComplete="email"
            textContentType="emailAddress"
            value={email}
            error={emailError}
            onChangeText={handleEmailChange}
            onBlur={handleEmailBlur}
          />

          {/* Phone */}
          <CustomInput
            placeholder="Phone Number"
            leftIcon="call-outline"
            keyboardType="phone-pad"
            autoComplete="tel"
            textContentType="telephoneNumber"
            value={phone}
            error={phoneError}
            onChangeText={handlePhoneChange}
            onBlur={handlePhoneBlur}
          />

          {/* Favorite Sport */}
          <Text style={styles.fieldLabel}>Favorite Sport</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 12 }}>
            {["Cricket", "Football", "Badminton", "Tennis", "Basketball", "Volleyball", "Running", "Gym/Fitness"].map((s) => (
              <TouchableOpacity
                key={s}
                style={[styles.skillChip, { marginRight: 8, paddingHorizontal: 16 }, sport === s && styles.skillChipActive]}
                onPress={() => {
                  setSport(s);
                  setSportError("");
                }}
              >
                <Text style={[styles.skillText, sport === s && styles.skillTextActive]}>{s}</Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
          {!!sportError && <Text style={styles.errorText}>{sportError}</Text>}

          {/* Skill Level */}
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

          {/* Gender */}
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

          {/* City */}
          <View style={styles.row}>
            <View style={styles.halfInputContainer}>
              <CustomInput
                placeholder="City"
                leftIcon="location-outline"
                value={city}
                error={cityError}
                onChangeText={(value) => {
                  setCity(value);
                  if (cityError && value.trim()) setCityError("");
                }}
              />
            </View>
          </View>

          <PrimaryButton
            title={isLocating ? "Locating..." : latitude ? "Location Saved!" : "Use Current Location"}
            icon="navigate-outline"
            useGradient={false}
            style={{ backgroundColor: isDark ? "#2563EB" : "#3B82F6", marginBottom: 10 } as any}
            onPress={handleGetLocation}
            disabled={isLocating}
          />

          {/* Password */}
          <CustomInput
            placeholder="Password"
            leftIcon="lock-closed-outline"
            secureTextEntry
            autoComplete="password-new"
            textContentType="newPassword"
            value={password}
            error={passwordError}
            onChangeText={handlePasswordChange}
            onBlur={handlePasswordBlur}
          />

          {/* Confirm Password */}
          <CustomInput
            placeholder="Confirm Password"
            leftIcon="lock-closed-outline"
            secureTextEntry
            autoComplete="password-new"
            textContentType="newPassword"
            value={confirmPassword}
            error={confirmPasswordError}
            onChangeText={handleConfirmPasswordChange}
            onBlur={handleConfirmPasswordBlur}
          />

          {/* Terms */}
          <TouchableOpacity
            style={styles.termsRow}
            onPress={() => {
              setAcceptTerms((prev) => !prev);
              setAcceptTermsError("");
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
          {!!acceptTermsError && <Text style={styles.errorText}>{acceptTermsError}</Text>}

          {/* Submit */}
          <PrimaryButton
            title={isSubmitting ? "Creating Account..." : "Create Account"}
            onPress={handleSignup}
            loading={isSubmitting}
            disabled={isSubmitting}
            style={{ marginTop: 6 }}
          />

          <View style={styles.dividerRow}>
            <View style={styles.divider} />
            <Text style={styles.dividerText}>Or sign up with</Text>
            <View style={styles.divider} />
          </View>

          <View style={styles.socialRow}>
            <SecondaryButton
              title={isGoogleSubmitting ? "Connecting..." : "Google"}
              icon="logo-google"
              iconColor="#EA4335"
              variant="outline"
              style={{ width: "100%" }}
              textStyle={{ marginLeft: 8 }}
              onPress={handleGoogleSignup}
              disabled={isGoogleSubmitting || isSubmitting}
            />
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

const getStyles = (theme: typeof Colors.light, isDark: boolean) =>
  StyleSheet.create({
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
      fontSize: 32,
      fontWeight: "800",
      textAlign: "center",
      letterSpacing: -0.5,
    },

    appSubtitle: {
      color: isDark ? theme.mutedText : "#D1FAE5",
      marginTop: 6,
      fontSize: 14,
      fontWeight: "500",
      textAlign: "center",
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
