import { View, ActivityIndicator } from "react-native";
import { useTheme } from "@/constants/theme";

/**
 * PASSIVE UI PLACEHOLDER
 * 
 * This file exists purely to satisfy Expo Router's file-based routing requirement.
 * When Supabase OAuth redirects to `playpal://auth/callback`, Expo Router expects
 * a matching route. Without this file, it throws an "Unmatched Route" 404 screen.
 * 
 * Do NOT add authentication logic here.
 * The actual OAuth token exchange and navigation is handled globally by:
 * 1. Linking.addEventListener in app/_layout.tsx
 * 2. handleAuthCallback() in services/auth.ts
 * 3. AuthNavigationController in app/_layout.tsx
 */
export default function AuthCallbackPlaceholder() {
  const { theme } = useTheme();

  return (
    <View style={{ flex: 1, justifyContent: "center", alignItems: "center", backgroundColor: theme.background }}>
      <ActivityIndicator size="large" color={theme.primary} />
    </View>
  );
}
