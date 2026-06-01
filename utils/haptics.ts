import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

/**
 * Trigger a light tactile impact.
 * Perfect for normal button presses, chip selections, or subtle UI changes.
 */
export async function lightImpact() {
  if (Platform.OS === 'web') return;
  try {
    await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  } catch (error) {
    // Fail silently on unsupported configurations or simulators
  }
}

/**
 * Trigger a medium tactile impact.
 * Perfect for major actions like pulling to refresh, floating CTA clicks, or toggling key settings.
 */
export async function mediumImpact() {
  if (Platform.OS === 'web') return;
  try {
    await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
  } catch (error) {
    // Fail silently
  }
}

/**
 * Trigger a success haptic notification feedback.
 * Perfect for completing an action successfully (e.g., booking slots, joining matches).
 */
export async function successImpact() {
  if (Platform.OS === 'web') return;
  try {
    await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  } catch (error) {
    // Fail silently
  }
}

/**
 * Trigger a warning or error haptic notification feedback.
 * Perfect for validations failing or database connection issues.
 */
export async function warningImpact() {
  if (Platform.OS === 'web') return;
  try {
    await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
  } catch (error) {
    // Fail silently
  }
}

/**
 * Trigger an error haptic notification feedback.
 */
export async function errorImpact() {
  if (Platform.OS === 'web') return;
  try {
    await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
  } catch (error) {
    // Fail silently
  }
}
