import { resetPassword, signInWithEmail } from "@/services/auth";
import { ensureCurrentProfileRecord } from "@/services/profiles";
import { supabase } from "@/utils/supabase";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import {
    Alert, StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    View
} from "react-native";

export default function Login() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errors, setErrors] = useState<{ email?: string; password?: string; form?: string }>({});

  useEffect(() => {
    const checkSession = async () => {
      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (session) {
        router.replace("/(tabs)/home");
      }
    };

    checkSession();
  }, [router]);

  const onSignIn = async () => {
    setErrors({});
    let valid = true;
    const nextErrors: { email?: string; password?: string; form?: string } = {};

    if (!email.trim()) {
      nextErrors.email = "Email is required.";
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
    if (__DEV__) {
      console.log("[Login] Attempting sign in for:", email.trim());
    }
    
    const { data, error } = await signInWithEmail(email.trim(), password);
    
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
          ? "Login failed. Please check your email and password." 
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

    router.replace("/(tabs)/home");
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

  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <Ionicons
          name="trophy"
          size={60}
          color="#10B981"
          style={styles.headerIcon}
        />
        <Text style={styles.title}>
          Sports Matchmaking{"\n"}& Networking Platform
        </Text>
        <Text style={styles.subtitle}>Your Sports Community</Text>
      </View>

      {/* Card */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>Welcome Back</Text>

        {/* Email */}
        <View style={[styles.inputWrapper, errors.email ? styles.inputError : null]}>
          <Ionicons name="mail-outline" size={20} color="#94A3B8" />
          <TextInput
            placeholder="Email"
            style={styles.input}
            placeholderTextColor="#94A3B8"
            keyboardType="email-address"
            autoCapitalize="none"
            value={email}
            onChangeText={(text) => {
              setEmail(text);
              if (errors.email || errors.form) setErrors({ ...errors, email: undefined, form: undefined });
            }}
          />
        </View>
        {errors.email ? <Text style={styles.errorText}>{errors.email}</Text> : null}

        {/* Password */}
        <View style={[styles.inputWrapper, errors.password ? styles.inputError : null]}>
          <Ionicons name="lock-closed-outline" size={20} color="#94A3B8" />
          <TextInput
            placeholder="Password"
            secureTextEntry
            style={styles.input}
            placeholderTextColor="#94A3B8"
            value={password}
            onChangeText={(text) => {
              setPassword(text);
              if (errors.password || errors.form) setErrors({ ...errors, password: undefined, form: undefined });
            }}
          />
        </View>
        {errors.password ? <Text style={styles.errorText}>{errors.password}</Text> : null}

        {errors.form ? (
          <View style={styles.formErrorBox}>
            <Ionicons name="alert-circle" size={16} color="#DC2626" />
            <Text style={styles.formErrorText}>{errors.form}</Text>
          </View>
        ) : null}

        {/* Forgot Password */}
        <TouchableOpacity style={styles.forgot} onPress={onResetPassword}>
          <Text style={styles.forgotText}>Forgot Password?</Text>
        </TouchableOpacity>

        {/* Sign In */}
        <TouchableOpacity
          style={styles.loginBtn}
          onPress={onSignIn}
          disabled={isSubmitting}
        >
          <Text style={styles.loginText}>
            {isSubmitting ? "Signing In..." : "Sign In"}
          </Text>
        </TouchableOpacity>

        <View style={styles.divider}>
          <View style={styles.line} />
          <Text style={styles.orText}>Or continue with</Text>
          <View style={styles.line} />
        </View>

        <View style={styles.socialRow}>
          <TouchableOpacity 
            style={[styles.socialBtn, { width: '100%' }]} 
            onPress={async () => {
              const { signInWithGoogle } = await import("@/services/auth");
              const { error } = await signInWithGoogle();
              if (error) {
                if (__DEV__) {
                  console.error("Google sign in error:", error);
                }
                Alert.alert("Login failed", "Google login is currently unavailable. Please sign in with your email and password.");
              }
            }}
          >
            <Ionicons name="logo-google" size={20} color="#EA4335" />
            <Text style={styles.socialText}>Google</Text>
          </TouchableOpacity>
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
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#16A34A",
    paddingHorizontal: 20,
    justifyContent: "center",
  },

  header: {
    alignItems: "center",
    marginBottom: 30,
  },
  headerIcon: {
    backgroundColor: "#FFFFFF",
    padding: 16,
    borderRadius: 40,
    marginBottom: 16,
  },
  title: {
    color: "#FFFFFF",
    fontSize: 22,
    fontWeight: "700",
    textAlign: "center",
    marginBottom: 6,
  },
  subtitle: {
    color: "#D1FAE5",
    fontSize: 14,
  },

  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: 20,
    padding: 22,
  },
  cardTitle: {
    fontSize: 22,
    fontWeight: "700",
    color: "#1E293B",
    marginBottom: 20,
  },

  inputWrapper: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F1F5F9",
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginBottom: 14,
  },
  input: {
    flex: 1,
    marginLeft: 10,
    fontSize: 16,
    color: "#1E293B",
  },
  inputError: {
    borderColor: "#DC2626",
    borderWidth: 1,
    backgroundColor: "#FEF2F2",
  },
  errorText: {
    color: "#DC2626",
    fontSize: 12,
    marginTop: -8,
    marginBottom: 12,
    marginLeft: 4,
  },
  formErrorBox: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FEF2F2",
    padding: 10,
    borderRadius: 8,
    marginBottom: 16,
  },
  formErrorText: {
    color: "#DC2626",
    fontSize: 13,
    marginLeft: 6,
    flex: 1,
  },

  forgot: {
    alignItems: "flex-end",
    marginBottom: 20,
  },
  forgotText: {
    color: "#16A34A",
    fontWeight: "600",
    fontSize: 13,
  },

  loginBtn: {
    backgroundColor: "#16A34A",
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
    backgroundColor: "#F8FAFC",
    borderRadius: 12,
    padding: 12,
    marginTop: 16,
  },

  futureAuthText: {
    color: "#64748B",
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
    backgroundColor: "#E5E7EB",
  },
  orText: {
    marginHorizontal: 10,
    fontSize: 12,
    color: "#94A3B8",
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
    borderColor: "#E5E7EB",
    borderRadius: 12,
    paddingVertical: 12,
    width: "48%",
  },
  socialText: {
    marginLeft: 8,
    fontWeight: "600",
    color: "#1E293B",
  },

  footer: {
    textAlign: "center",
    color: "#64748B",
    fontSize: 14,
  },
  link: {
    color: "#16A34A",
    fontWeight: "700",
  },
});
