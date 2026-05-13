import { Stack } from "expo-router";

export default function RootLayout() {
  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="index" />
      <Stack.Screen name="onboarding" />
      <Stack.Screen name="signup" />
      <Stack.Screen name="(tabs)" />
      <Stack.Screen name="match/[id]" />
      <Stack.Screen name="venues/[id]" />
      <Stack.Screen name="profile/edit" />
      <Stack.Screen name="chat/[id]" />
      <Stack.Screen name="chat/room/[id]" />
    </Stack>
  );
}
