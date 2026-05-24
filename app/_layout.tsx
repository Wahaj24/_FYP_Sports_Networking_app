import { ThemeProvider } from "@/constants/theme";
import { Stack, useRouter } from "expo-router";
import * as Linking from "expo-linking";
import { useEffect } from "react";
import { handleAuthCallback } from "@/services/auth";
import { ensureCurrentProfileRecord } from "@/services/profiles";
import { Alert } from "react-native";

export default function RootLayout() {
  const router = useRouter();

  useEffect(() => {
    const handleUrl = async (url: string) => {
      if (__DEV__) {
        console.log("[RootLayout] Received URL:", url);
      }
      if (url.includes("auth/callback") || url.includes("access_token=")) {
        const { data, error } = await handleAuthCallback(url);
        if (error) {
          if (__DEV__) {
            console.error("[RootLayout] Error handling auth callback:", error);
          }
          Alert.alert("Authentication Error", "Failed to process the authentication response.");
          return;
        }

        if (data?.session) {
          if (__DEV__) {
            console.log("[RootLayout] Session established. Ensuring profile...");
          }
          const { data: profile, error: profileError } = await ensureCurrentProfileRecord();
          if (profileError || !profile) {
            if (__DEV__) {
              console.error("[RootLayout] Profile ensure error:", profileError);
            }
            Alert.alert("Profile Error", "Login succeeded but we couldn't fetch/create your profile.");
            return;
          }
          if (__DEV__) {
            console.log("[RootLayout] Profile ensured. Routing to home...");
          }
          router.replace("/(tabs)/home");
        }
      }
    };

    const subscription = Linking.addEventListener("url", (event) => {
      if (event.url) {
        handleUrl(event.url);
      }
    });

    Linking.getInitialURL().then((url) => {
      if (url) {
        handleUrl(url);
      }
    });

    return () => {
      subscription.remove();
    };
  }, [router]);

  return (
    <ThemeProvider>
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Screen name="index" />
        <Stack.Screen name="onboarding" />
        <Stack.Screen name="signup" />
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="match/[id]" />
        {/* Venue screens */}
        <Stack.Screen name="venues/index" />
        <Stack.Screen name="venues/[id]" />
        <Stack.Screen name="venue-booking/[id]" />
        <Stack.Screen name="my-bookings" />
        {/* Vendor screens */}
        <Stack.Screen name="vendor/dashboard" />
        <Stack.Screen name="vendor/manage-slots" />
        <Stack.Screen name="vendor/bookings" />
        {/* Profile / chat / player / ratings / live match */}
        <Stack.Screen name="profile/edit" />
        <Stack.Screen name="player/[id]" />
        <Stack.Screen name="rate-match/[id]" />
        <Stack.Screen name="player-reviews/[id]" />
        <Stack.Screen name="live-match/[id]" />
        <Stack.Screen name="chat/[id]" />
        <Stack.Screen name="chat/ai" />
        <Stack.Screen name="chat/direct/[id]" />
        <Stack.Screen name="chat/room/[id]" />
        {/* Support & Legal */}
        <Stack.Screen name="help-support" />
        <Stack.Screen name="legal" />
        {/* Settings screens */}
        <Stack.Screen name="settings" />
        <Stack.Screen name="change-password" />
        <Stack.Screen name="privacy-settings" />
        <Stack.Screen name="notification-settings" />
        <Stack.Screen name="report-history" />
        <Stack.Screen name="blocked-users" />
      </Stack>
    </ThemeProvider>
  );
}
