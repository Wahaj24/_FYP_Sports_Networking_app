import { useAuth } from "@/components/AuthProvider";
import { useTheme } from "@/constants/theme";
import { Ionicons } from "@expo/vector-icons";
import { Tabs, useRouter } from "expo-router";
import { useEffect } from "react";
import { ActivityIndicator, View, Platform } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

export default function TabLayout() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { theme, isDark } = useTheme();
  const { isReady, session, profile } = useAuth();

  useEffect(() => {
    if (!isReady) {
      return;
    }

    if (!session?.user) {
      router.replace("/");
      return;
    }

    if (!profile) {
      router.replace("/profile-setup");
      return;
    }
  }, [isReady, profile, router, session]);

  if (!isReady || !session?.user || !profile) {
    return (
      <View style={{ flex: 1, justifyContent: "center", alignItems: "center", backgroundColor: theme.background }}>
        <ActivityIndicator size="large" color={theme.primary} />
      </View>
    );
  }

  const isVendor = profile.role === "vendor";

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: theme.primary,
        tabBarInactiveTintColor: theme.mutedText,
        tabBarLabelStyle: {
          fontSize: 11,
          fontWeight: '600',
          marginTop: -2,
        },
        tabBarStyle: {
          position: "absolute",
          bottom: Platform.OS === "ios" ? Math.max(insets.bottom, 12) : 16,
          left: 16,
          right: 16,
          backgroundColor: isDark ? "rgba(30, 41, 59, 0.95)" : "rgba(255, 255, 255, 0.95)",
          borderTopColor: "transparent",
          borderColor: theme.border,
          borderWidth: 1,
          borderRadius: 24,
          height: 64,
          paddingBottom: Platform.OS === "ios" ? 4 : 8,
          paddingTop: 8,
          elevation: 10,
          shadowColor: "#000000",
          shadowOpacity: isDark ? 0.3 : 0.08,
          shadowRadius: 12,
          shadowOffset: { width: 0, height: 4 },
        },
      }}
    >
      <Tabs.Screen
        name="home"
        options={{
          title: isVendor ? "Dashboard" : "Home",
          tabBarIcon: ({ color, size }) => (
            <Ionicons name={isVendor ? "stats-chart" : "home"} size={size} color={color} />
          ),
        }}
      />

      <Tabs.Screen
        name="discover"
        options={{
          title: "Discover",
          href: isVendor ? null : "/(tabs)/discover", // Hide for vendors
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="search" size={size} color={color} />
          ),
        }}
      />

      <Tabs.Screen
        name="create"
        options={{
          title: "Create",
          href: isVendor ? null : "/(tabs)/create", // Hide for vendors
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="add-circle" size={size} color={color} />
          ),
        }}
      />

      <Tabs.Screen
        name="chat"
        options={{
          title: "Chat",
          href: isVendor ? null : "/(tabs)/chat", // Hide for vendors
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="chatbubble" size={size} color={color} />
          ),
        }}
      />

      <Tabs.Screen
        name="profile"
        options={{
          title: "Profile",
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="person" size={size} color={color} />
          ),
        }}
      />
    </Tabs>
  );
}
