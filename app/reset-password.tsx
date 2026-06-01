import { useAuth } from "@/components/AuthProvider";
import { useTheme, Colors } from "@/constants/theme";
import { signOut, updatePassword } from "@/services/auth";
import { useRouter } from "expo-router";
import { useState } from "react";
import {
  Alert,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { CustomInput } from "@/components/ui/CustomInput";
import PrimaryButton from "@/components/ui/PrimaryButton";

export default function ResetPasswordScreen() {
  const router = useRouter();
  const { setRecoveryMode } = useAuth();
  const { theme, isDark } = useTheme();
  const styles = getStyles(theme, isDark);

  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async () => {
    if (!password || !confirmPassword) {
      Alert.alert("Missing fields", "Enter and confirm your new password.");
      return;
    }

    if (password.length < 8) {
      Alert.alert("Weak Password", "Use at least 8 characters for your new password.");
      return;
    }

    if (password !== confirmPassword) {
      Alert.alert("Passwords do not match", "Make sure both password fields match.");
      return;
    }

    setLoading(true);
    const result = await updatePassword(password);
    setLoading(false);

    if (result.error) {
      Alert.alert("Reset failed", result.friendlyMessage ?? "Please try again.");
      return;
    }

    setRecoveryMode(false);
    await signOut();
    Alert.alert("Password updated", "Your password has been reset. Please sign in again.", [
      { text: "OK", onPress: () => router.replace("/") },
    ]);
  };

  return (
    <View style={styles.container}>
      <View style={styles.card}>
        <Text style={styles.title}>Set New Password</Text>
        <Text style={styles.subtitle}>
          Choose a new password for your account.
        </Text>

        <CustomInput
          placeholder="New password"
          leftIcon="lock-closed-outline"
          secureTextEntry
          autoComplete="password-new"
          textContentType="newPassword"
          value={password}
          onChangeText={setPassword}
        />

        <CustomInput
          placeholder="Confirm new password"
          leftIcon="lock-closed-outline"
          secureTextEntry
          autoComplete="password-new"
          textContentType="newPassword"
          value={confirmPassword}
          onChangeText={setConfirmPassword}
        />

        <PrimaryButton
          title="Update Password"
          onPress={handleSubmit}
          loading={loading}
          disabled={loading}
          style={{ marginTop: 6 }}
        />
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
    title: {
      color: theme.text,
      fontSize: 24,
      fontWeight: "700",
      marginBottom: 8,
    },
    subtitle: {
      color: theme.mutedText,
      fontSize: 14,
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
    primaryBtn: {
      backgroundColor: theme.primary,
      borderRadius: 14,
      paddingVertical: 14,
      alignItems: "center",
      marginTop: 6,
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
