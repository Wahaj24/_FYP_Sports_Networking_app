import { resetPassword, signInWithEmail, signInWithGoogle } from "@/services/auth";
import { ensureCurrentProfileRecord, getPostAuthRoute, type AuthProfileRecord } from "@/services/profiles";
import { supabase } from "@/utils/supabase";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import {
  Alert, StyleSheet,
  Text,
  TouchableOpacity,
  View,
  KeyboardAvoidingView,
  ScrollView,
  Platform,
} from "react-native";
import { useTheme, Colors } from "@/constants/theme";
import { CustomInput } from "@/components/ui/CustomInput";
import PrimaryButton from "@/components/ui/PrimaryButton";
import SecondaryButton from "@/components/ui/SecondaryButton";
import { useToast } from "@/hooks/useToast";

export default function Login() {
  const router = useRouter();
  const { theme, isDark } = useTheme();
  const styles = getStyles(theme, isDark);
  const { showToast } = useToast();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isGoogleSubmitting, setIsGoogleSubmitting] = useState(false);
  const [errors, setErrors] = useState<{ email?: string; password?: string; form?: string }>({});

  useEffect(() => {
    const checkSession = async () => {
      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (session) {
        // The AuthNavigationController will handle routing.
      }
    };

    checkSession();
  }, [router]);

  const onSignIn = async () => {
    setErrors({});
    let valid = true;
    const nextErrors: { email?: string; password?: string; form?: string } = {};

    const identifier = email.trim();
    let loginEmail = identifier;

    if (!identifier) {
      nextErrors.email = "Email or Username is required.";
      valid = false;
    }
    if (!password.trim()) {
      nextErrors.password = "Password is required.";
      valid = false;
    }

    if (!valid) {
      setErrors(nextErrors);
      return;
    }

    setIsSubmitting(true);

    const mode = identifier.includes("@") ? "email" : "username";
    console.log(`[LoginDebug] input=${identifier}`);
    console.log(`[LoginDebug] mode=${mode}`);

    if (mode === "username") {
      const normalizedUsername = identifier.toLowerCase();
      console.log(`[LoginDebug] normalizedUsername=${normalizedUsername}`);

      const { data: pData, error: pErr } = await supabase
        .from("profiles")
        .select("email")
        .ilike("username", normalizedUsername)
        .maybeSingle();

      console.log(`[LoginDebug] profileLookupResult=${JSON.stringify(pData)}, error=${JSON.stringify(pErr)}`);

      if (pErr) {
        if (__DEV__) {
          console.error("[Login] Profile username query failed:", pErr);
        }
        setIsSubmitting(false);
        setErrors({ form: "Invalid email/username or password." });
        return;
      }

      if (!pData?.email) {
        if (__DEV__) {
          console.warn("[Login] Username not found or email is null in profiles:", identifier);
        }
        setIsSubmitting(false);
        setErrors({ form: "Invalid email/username or password." });
        return;
      }

      loginEmail = pData.email;
    }

    console.log(`[LoginDebug] resolvedEmail=${loginEmail}`);

    const { data, error } = await signInWithEmail(loginEmail, password);
    console.log(`[LoginDebug] signInResult=success:${!error}`);

    if (error) {
      if (__DEV__) {
        console.error("[Login] Supabase error:", error);
      }
      setIsSubmitting(false);
      const isInvalidCreds =
        error.message?.toLowerCase().includes("invalid") ||
        error.message?.toLowerCase().includes("credentials") ||
        error.message?.toLowerCase().includes("email") ||
        error.message?.toLowerCase().includes("password");

      setErrors({
        form: isInvalidCreds
          ? "Invalid email/username or password."
          : "Something went wrong. Please try again."
      });
      return;
    }

    const user = data?.user;
    if (!user) {
      if (__DEV__) {
        console.error("[Login] No user data returned after successful sign in");
      }
      setIsSubmitting(false);
      setErrors({ form: "Something went wrong. Please try again." });
      return;
    }

    if (__DEV__) {
      console.log("[Login] Success. Verifying/Ensuring profile for ID:", user.id);
    }

    // Verify profile exists and has role, auto-creating a default one if missing
    const { data: profile, error: profileError } = await ensureCurrentProfileRecord<{ id: string; role: string }>();

    setIsSubmitting(false);

    if (profileError) {
      if (__DEV__) {
        console.error("[Login] Profile fetch/ensure error:", profileError);
      }
      setErrors({ form: "Could not load your profile. Please try again." });
      return;
    }

    if (!profile) {
      if (__DEV__) {
        console.error("[Login] Profile row missing for user and bootstrap failed:", user.id);
      }
      setErrors({ form: "Could not load your profile. Please try again." });
      return;
    }

    if (__DEV__) {
      console.log("[Login] Profile validated. Role:", profile.role);
    }

    if (!profile.role && __DEV__) {
      console.warn("[Login] Role is missing in profile for user:", user.id);
    }

    // The AuthNavigationController will automatically redirect to the correct post-login route
  };

  const onResetPassword = async () => {
    if (!email.trim()) {
      Alert.alert("Email needed", "Enter your email first, then tap Forgot Password.");
      return;
    }

    const { error } = await resetPassword(email.trim());
    if (error) {
      Alert.alert("Reset failed", error.message);
      return;
    }

    Alert.alert("Reset email sent", "Check your inbox for the password reset link.");
  };

  const onGoogleSignIn = async () => {
    if (isSubmitting || isGoogleSubmitting) {
      return;
    }

    setIsGoogleSubmitting(true);
    const { error, friendlyMessage } = await signInWithGoogle();

    if (error) {
      if (__DEV__) {
        console.error("[Login] Google sign in error:", error);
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

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === "ios" ? "padding" : "height"}
      style={styles.container}
    >
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContainer}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.innerContainer}>
          {/* Header */}
          <View style={styles.header}>
            <Ionicons
              name="trophy-outline"
              size={64}
              color={theme.primary}
              style={styles.headerIcon}
            />
            <Text style={styles.title}>PlayPal</Text>
            <Text style={styles.subtitle}>Find Players · Book Venues · Host Matches</Text>
          </View>

          {/* Card */}
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Welcome Back</Text>

            {/* Email or Username */}
            <CustomInput
              placeholder="Email or Username"
              leftIcon="person-outline"
              autoCapitalize="none"
              value={email}
              error={errors.email}
              onChangeText={(text) => {
                setEmail(text);
                if (errors.email || errors.form) setErrors({ ...errors, email: undefined, form: undefined });
              }}
            />

            {/* Password */}
            <CustomInput
              placeholder="Password"
              leftIcon="lock-closed-outline"
              secureTextEntry
              autoComplete="password"
              textContentType="password"
              value={password}
              error={errors.password}
              onChangeText={(text) => {
                setPassword(text);
                if (errors.password || errors.form) setErrors({ ...errors, password: undefined, form: undefined });
              }}
            />

            {errors.form ? (
              <View style={styles.formErrorBox}>
                <Ionicons name="alert-circle" size={16} color={theme.danger} />
                <Text style={styles.formErrorText}>{errors.form}</Text>
              </View>
            ) : null}

            {/* Forgot Password */}
            <TouchableOpacity style={styles.forgot} onPress={onResetPassword}>
              <Text style={styles.forgotText}>Forgot Password?</Text>
            </TouchableOpacity>

            {/* Sign In */}
            <PrimaryButton
              title={isSubmitting ? "Signing In..." : "Sign In"}
              onPress={onSignIn}
              loading={isSubmitting}
              disabled={isSubmitting}
              style={{ marginTop: 6, marginBottom: 12 }}
            />

            <View style={styles.divider}>
              <View style={styles.line} />
              <Text style={styles.orText}>Or continue with</Text>
              <View style={styles.line} />
            </View>

            <View style={styles.socialRow}>
              <SecondaryButton
                title={isGoogleSubmitting ? "Connecting..." : "Google"}
                icon="logo-google"
                iconColor="#EA4335"
                variant="outline"
                style={{ width: '100%' }}
                textStyle={{ marginLeft: 8 }}
                onPress={onGoogleSignIn}
                disabled={isGoogleSubmitting || isSubmitting}
              />
            </View>

            {/* Footer */}
            <TouchableOpacity
              onPress={() => router.push("/signup")}
              style={{ marginTop: 20 }}
            >
              <Text style={styles.footer}>
                {"Don't have an account? "}
                <Text style={styles.link}>Sign Up</Text>
              </Text>
            </TouchableOpacity>
          </View>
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
  scrollContainer: {
    flexGrow: 1,
    justifyContent: "center",
    paddingHorizontal: 20,
    paddingVertical: 30,
  },
  innerContainer: {
    width: "100%",
  },

  header: {
    alignItems: "center",
    marginBottom: 30,
  },
  headerIcon: {
    backgroundColor: theme.card,
    padding: 16,
    borderRadius: 40,
    marginBottom: 16,
  },
  title: {
    color: isDark ? theme.text : "#FFFFFF",
    fontSize: 32,
    fontWeight: "800",
    textAlign: "center",
    marginBottom: 6,
    letterSpacing: -0.5,
  },
  subtitle: {
    color: isDark ? theme.mutedText : "#D1FAE5",
    fontSize: 14,
    fontWeight: "500",
    textAlign: "center",
  },

  card: {
    backgroundColor: theme.card,
    borderRadius: 20,
    padding: 22,
    borderWidth: isDark ? 1 : 0,
    borderColor: theme.border,
  },
  cardTitle: {
    fontSize: 22,
    fontWeight: "700",
    color: theme.text,
    marginBottom: 20,
  },

  inputWrapper: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: theme.input,
    borderWidth: 1,
    borderColor: theme.border,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginBottom: 14,
  },
  input: {
    flex: 1,
    marginLeft: 10,
    fontSize: 16,
    color: theme.text,
  },
  inputError: {
    borderColor: theme.danger,
    borderWidth: 1,
    backgroundColor: isDark ? "rgba(239, 68, 68, 0.05)" : "#FEF2F2",
  },
  errorText: {
    color: theme.danger,
    fontSize: 12,
    marginTop: -8,
    marginBottom: 12,
    marginLeft: 4,
  },
  formErrorBox: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: isDark ? "rgba(239, 68, 68, 0.05)" : "#FEF2F2",
    padding: 10,
    borderRadius: 8,
    marginBottom: 16,
  },
  formErrorText: {
    color: theme.danger,
    fontSize: 13,
    marginLeft: 6,
    flex: 1,
  },

  forgot: {
    alignItems: "flex-end",
    marginBottom: 20,
  },
  forgotText: {
    color: theme.primary,
    fontWeight: "600",
    fontSize: 13,
  },

  loginBtn: {
    backgroundColor: theme.primary,
    paddingVertical: 14,
    borderRadius: 14,
    alignItems: "center",
  },
  loginText: {
    color: "#FFFFFF",
    fontSize: 16,
    fontWeight: "700",
  },

  futureAuthBox: {
    backgroundColor: theme.card,
    borderRadius: 12,
    padding: 12,
    marginTop: 16,
  },

  futureAuthText: {
    color: theme.mutedText,
    fontSize: 12,
    textAlign: "center",
  },

  divider: {
    flexDirection: "row",
    alignItems: "center",
    marginVertical: 20,
  },

  line: {
    flex: 1,
    height: 1,
    backgroundColor: theme.border,
  },
  orText: {
    marginHorizontal: 10,
    fontSize: 12,
    color: theme.placeholder,
  },

  socialRow: {
    flexDirection: "row",
    justifyContent: "space-between",
  },
  socialBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: theme.border,
    borderRadius: 12,
    paddingVertical: 12,
    width: "48%",
    backgroundColor: theme.card,
  },
  socialText: {
    marginLeft: 8,
    fontWeight: "600",
    color: theme.text,
  },

  footer: {
    textAlign: "center",
    color: theme.mutedText,
    fontSize: 14,
  },
  link: {
    color: theme.primary,
    fontWeight: "700",
  },
});
