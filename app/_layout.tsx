import { Stack } from "expo-router";

export default function RootLayout() {
  return (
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
      {/* Profile / chat */}
      <Stack.Screen name="profile/edit" />
      <Stack.Screen name="chat/[id]" />
      <Stack.Screen name="chat/ai" />
      <Stack.Screen name="chat/direct/[id]" />
      <Stack.Screen name="chat/room/[id]" />
    </Stack>
  );
}
