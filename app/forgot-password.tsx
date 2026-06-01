import { useTheme, Colors } from "@/constants/theme";
import { resetPassword } from "@/services/auth";
import { getFriendlyAuthErrorMessage } from "@/utils/authErrors";
import { Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useMemo, useState } from "react";
import {
  Alert,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";

export default function ForgotPasswordScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ email?: string }>();
  const initialEmail = useMemo(
    () => (typeof params.email === "string" ? params.email : ""),
    [params.email]
  );
  const { theme, isDark } = useTheme();
  const styles = getStyles(theme, isDark);

  const [email, setEmail] = useState(initialEmail);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async () => {
    if (!email.trim()) {
      Alert.alert("Email needed", "Enter the email linked to your account.");
      return;
    }

    setLoading(true);
    const { error } = await resetPassword(email.trim());
    setLoading(false);

    if (error) {
      Alert.alert("Reset failed", getFriendlyAuthErrorMessage(error));
      return;
    }

    Alert.alert(
      "Check your email",
      "We sent a password reset link to your inbox.",
      [{ text: "Back to Sign In", onPress: () => router.replace("/") }]
    );
  };

  return (
    <View style={styles.container}>
      <View style={styles.card}>
        <TouchableOpacity style={styles.backBtn} onPress={() => router.back()}>
          <Ionicons name="arrow-back" size={22} color={theme.text} />
        </TouchableOpacity>

        <Text style={styles.title}>Forgot Password</Text>
        <Text style={styles.subtitle}>
          Enter your email and we&apos;ll send you a reset link.
        </Text>
        <Text style={styles.note}>
          Supabase password recovery should redirect to the app&apos;s `playpal://reset-password` deep link.
        </Text>

        <View style={styles.inputWrapper}>
          <Ionicons name="mail-outline" size={20} color={theme.placeholder} />
          <TextInput
            placeholder="Email"
            style={styles.input}
            placeholderTextColor={theme.placeholder}
            keyboardType="email-address"
            autoCapitalize="none"
            value={email}
            onChangeText={setEmail}
          />
        </View>

        <TouchableOpacity
          style={[styles.primaryBtn, loading && styles.disabledBtn]}
          onPress={handleSubmit}
          disabled={loading}
        >
          <Text style={styles.primaryBtnText}>
            {loading ? "Sending..." : "Send Reset Link"}
          </Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const getStyles = (theme: typeof Colors.light, isDark: boolean) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: isDark ? theme.background : theme.primary,
      justifyContent: "center",
      paddingHorizontal: 20,
    },
    card: {
      backgroundColor: theme.card,
      borderRadius: 20,
      padding: 22,
      borderWidth: isDark ? 1 : 0,
      borderColor: theme.border,
    },
    backBtn: {
      alignSelf: "flex-start",
      marginBottom: 18,
    },
    title: {
      color: theme.text,
      fontSize: 24,
      fontWeight: "700",
      marginBottom: 8,
    },
    subtitle: {
      color: theme.mutedText,
      fontSize: 14,
      marginBottom: 12,
    },
    note: {
      color: theme.placeholder,
      fontSize: 12,
      marginBottom: 18,
      lineHeight: 18,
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
      marginBottom: 16,
    },
    input: {
      flex: 1,
      marginLeft: 10,
      fontSize: 16,
      color: theme.text,
    },
    primaryBtn: {
      backgroundColor: theme.primary,
      borderRadius: 14,
      paddingVertical: 14,
      alignItems: "center",
    },
    disabledBtn: {
      opacity: 0.7,
    },
    primaryBtnText: {
      color: "#FFFFFF",
      fontSize: 16,
      fontWeight: "700",
    },
  });
