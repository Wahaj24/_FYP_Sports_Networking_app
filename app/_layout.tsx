import { AuthProvider, useAuth } from "@/components/AuthProvider";
import { ThemeProvider } from "@/constants/theme";
import { ToastProvider } from "@/components/ui/ToastProvider";
import { Stack, useRouter, useSegments, usePathname } from "expo-router";
import * as Linking from "expo-linking";
import { useEffect } from "react";
import { handleAuthCallback } from "@/services/auth";
import { ensureCurrentProfileRecord, getPostAuthRoute, isProfileComplete, type AuthProfileRecord } from "@/services/profiles";
import { useToast } from "@/hooks/useToast";

function AuthNavigationController() {
  const router = useRouter();
  const segments = useSegments();
  const pathname = usePathname();
  const { isReady, recoveryMode, setRecoveryMode, getDefaultRoute, profile } = useAuth();
  const { showToast } = useToast();

  useEffect(() => {
    console.log("[DEBUG ROUTER STATE] pathname:", pathname);
    console.log("[DEBUG ROUTER STATE] segments:", segments);
    console.log("[DEBUG AUTH STATE] isReady:", isReady, "profile_completed:", profile?.profile_completed);
  }, [pathname, segments, isReady, profile]);

  useEffect(() => {
    const handleUrl = async (url: string) => {
      if (__DEV__) {
        console.log("[RootLayout] Received URL:", url);
      }

      if (!url.includes("auth/callback") && !url.includes("access_token=") && !url.includes("type=recovery")) {
        return;
      }

      const { data, error, params, friendlyMessage } = await handleAuthCallback(url);
      if (error) {
        if (__DEV__) {
          console.error("[PROFILE ENSURE ERROR]", {
            name: error?.name,
            message: error?.message,
            code: (error as any)?.code,
            status: (error as any)?.status,
            details: (error as any)?.details,
            hint: (error as any)?.hint,
            stack: error?.stack,
            raw: error,
          });
        }
        showToast({
          type: "error",
          message: friendlyMessage || "Failed to process the authentication response.",
        });
        return;
      }

      if (params.type === "recovery") {
        setRecoveryMode(true);
        router.replace("/reset-password");
        return;
      }

      if (data?.session) {
        // Just ensure the profile exists. The AuthNavigationController will handle routing.
        await ensureCurrentProfileRecord<AuthProfileRecord>();
      }
    };

    const subscription = Linking.addEventListener("url", (event) => {
      if (event.url) {
        void handleUrl(event.url);
      }
    });

    Linking.getInitialURL().then((url) => {
      if (url) {
        void handleUrl(url);
      }
    });

    return () => {
      subscription.remove();
    };
  }, [getDefaultRoute, router, setRecoveryMode, showToast]);

  useEffect(() => {
    if (!isReady || recoveryMode) {
      return;
    }

    const firstSegment = segments[0] ?? "index";
    const isPublicRoute = ["index", "signup", "forgot-password"].includes(firstSegment);
    const isSetupRoute = firstSegment === "profile-setup" || firstSegment === "onboarding";
    const targetRoute = getDefaultRoute();

    if (targetRoute === "/") {
      if (!isPublicRoute) {
        router.replace("/");
      }
      return;
    }

    if (isPublicRoute) {
      router.replace(targetRoute);
      return;
    }

    // Role-specific route guards:
    const role = profile?.role?.toLowerCase();
    if (role === "vendor") {
      // Allow vendors to access tabs (for Dashboard + Profile bottom nav),
      // vendor screens, settings, profile/edit, change-password, help-support, legal.
      const vendorAllowedSegments = [
        "(tabs)", "vendor", "settings", "change-password",
        "profile", "help-support", "legal", "blocked-users",
      ];
      if (!vendorAllowedSegments.includes(firstSegment)) {
        router.replace("/(tabs)/home");
      }
      return;
    }

    // 5. Setup Route Protection

    // If the target route naturally resolves to home, move them away from setup
    if (targetRoute === "/(tabs)/home" && isSetupRoute) {
      router.replace("/(tabs)/home");
    } else if (targetRoute === "/profile-setup" && !isSetupRoute) {
      router.replace("/profile-setup");
    }
  }, [getDefaultRoute, isReady, recoveryMode, router, segments, profile]);

  return null;
}

export default function RootLayout() {
  return (
    <ThemeProvider>
      <ToastProvider>
        <AuthProvider>
          <AuthNavigationController />
          <Stack screenOptions={{ headerShown: false }}>
            <Stack.Screen name="index" />
            <Stack.Screen name="onboarding" />
            <Stack.Screen name="profile-setup" />
            <Stack.Screen name="signup" />
            <Stack.Screen name="forgot-password" />
            <Stack.Screen name="reset-password" />
            <Stack.Screen name="(tabs)" />
            <Stack.Screen name="match/[id]" />
            <Stack.Screen name="venues/index" />
            <Stack.Screen name="venues/[id]" />
            <Stack.Screen name="venue-booking/[id]" />
            <Stack.Screen name="my-bookings" />
            <Stack.Screen name="vendor/dashboard" />
            <Stack.Screen name="vendor/manage-slots" />
            <Stack.Screen name="vendor/bookings" />
            <Stack.Screen name="profile/edit" />
            <Stack.Screen name="player/[id]" />
            <Stack.Screen name="rate-match/[id]" />
            <Stack.Screen name="player-reviews/[id]" />
            <Stack.Screen name="live-match/[id]" />
            <Stack.Screen name="chat/[id]" />
            <Stack.Screen name="chat/ai" />
            <Stack.Screen name="chat/direct/[id]" />
            <Stack.Screen name="chat/room/[id]" />
            <Stack.Screen name="help-support" />
            <Stack.Screen name="legal" />
            <Stack.Screen name="settings" />
            <Stack.Screen name="change-password" />
            <Stack.Screen name="privacy-settings" />
            <Stack.Screen name="notification-settings" />
            <Stack.Screen name="report-history" />
            <Stack.Screen name="blocked-users" />
          </Stack>
        </AuthProvider>
      </ToastProvider>
    </ThemeProvider>
  );
}
