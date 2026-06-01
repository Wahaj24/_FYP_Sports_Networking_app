import React, { createContext, useState, useCallback, useRef, useEffect } from 'react';
import {
  StyleSheet,
  Text,
  View,
  Animated,
  Pressable,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@/constants/theme';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { successImpact, warningImpact, errorImpact, lightImpact } from '@/utils/haptics';

export type ToastType = 'success' | 'error' | 'warning' | 'info';

export interface ToastOptions {
  message: string;
  type?: ToastType;
  duration?: number;
}

export interface ToastContextType {
  showToast: (options: ToastOptions) => void;
  showErrorToast: (error: any, fallbackMessage?: string) => void;
}

export const ToastContext = createContext<ToastContextType | undefined>(undefined);

function sanitizeErrorMessage(msg: string): string {
  if (!msg) return "An unexpected error occurred.";
  const lowerMsg = msg.toLowerCase();
  
  if (lowerMsg.includes("foreign key") || lowerMsg.includes("violates constraint") || lowerMsg.includes("rls") || lowerMsg.includes("row-level security")) {
    return "Action not allowed. You may not have the required permissions.";
  }
  if (lowerMsg.includes("failed to fetch") || lowerMsg.includes("network") || lowerMsg.includes("network request failed")) {
    return "Connection error. Please check your internet and try again.";
  }
  if (lowerMsg.includes("jwt expired") || lowerMsg.includes("invalid token") || lowerMsg.includes("not authenticated")) {
    return "Session expired. Please sign in again.";
  }
  if (lowerMsg.includes("invalid login credentials") || lowerMsg.includes("user not found") || lowerMsg.includes("credentials")) {
    return "Invalid email or password. Please verify and try again.";
  }
  if (lowerMsg.includes("unique constraint") || lowerMsg.includes("already exists")) {
    return "This record already exists in our system.";
  }
  if (lowerMsg.includes("column") && lowerMsg.includes("does not exist")) {
    return "This action is temporarily unavailable. Please try again in a moment.";
  }
  return msg;
}

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const { theme, isDark, shadows } = useTheme();
  const insets = useSafeAreaInsets();
  
  const [visible, setVisible] = useState(false);
  const [message, setMessage] = useState('');
  const [type, setType] = useState<ToastType>('success');
  const timerRef = useRef<NodeJS.Timeout | null>(null);

  // Animations
  const slideAnim = useRef(new Animated.Value(-150)).current;
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const pulseScale = useRef(new Animated.Value(1)).current;

  const dismissToast = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }

    Animated.parallel([
      Animated.timing(slideAnim, {
        toValue: -150,
        duration: 200,
        useNativeDriver: true,
      }),
      Animated.timing(fadeAnim, {
        toValue: 0,
        duration: 180,
        useNativeDriver: true,
      }),
    ]).start(() => {
      setVisible(false);
    });
  }, [slideAnim, fadeAnim]);

  const showToast = useCallback(({ message: rawMessage, type = 'success', duration = 3000 }: ToastOptions) => {
    // Clear any existing timer
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }

    const cleanMessage = sanitizeErrorMessage(rawMessage);
    setMessage(cleanMessage);
    setType(type);

    // Haptics based on type
    if (type === 'success') {
      successImpact();
    } else if (type === 'error') {
      errorImpact();
    } else if (type === 'warning') {
      warningImpact();
    } else {
      lightImpact();
    }

    if (visible) {
      // Pulse animation to indicate text change if already visible
      Animated.sequence([
        Animated.timing(pulseScale, {
          toValue: 1.04,
          duration: 100,
          useNativeDriver: true,
        }),
        Animated.timing(pulseScale, {
          toValue: 1.0,
          duration: 120,
          useNativeDriver: true,
        }),
      ]).start();
    } else {
      setVisible(true);
      // Slide & Fade in
      Animated.parallel([
        Animated.spring(slideAnim, {
          toValue: 0,
          tension: 45,
          friction: 8,
          useNativeDriver: true,
        }),
        Animated.timing(fadeAnim, {
          toValue: 1,
          duration: 200,
          useNativeDriver: true,
        }),
      ]).start();
    }

    // Auto dismiss timer
    timerRef.current = setTimeout(() => {
      dismissToast();
    }, duration);
  }, [slideAnim, fadeAnim, visible, pulseScale, dismissToast]);

  const showErrorToast = useCallback((error: any, fallbackMessage: string = "Something went wrong") => {
    let msg = fallbackMessage;
    if (error) {
      if (typeof error === 'string') {
        msg = error;
      } else if (error.message) {
        msg = error.message;
      } else if (error.friendlyMessage) {
        msg = error.friendlyMessage;
      }
    }
    showToast({
      message: msg,
      type: 'error',
      duration: 4000,
    });
  }, [showToast]);

  useEffect(() => {
    return () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
      }
    };
  }, []);

  const getToastStyle = () => {
    switch (type) {
      case 'error':
        return {
          borderLeftColor: theme.danger,
          iconName: 'alert-circle' as const,
          iconColor: theme.danger,
          bg: isDark ? 'rgba(30, 27, 27, 0.95)' : 'rgba(254, 242, 242, 0.95)',
        };
      case 'warning':
        return {
          borderLeftColor: theme.warning,
          iconName: 'warning' as const,
          iconColor: theme.warning,
          bg: isDark ? 'rgba(38, 30, 20, 0.95)' : 'rgba(255, 251, 235, 0.95)',
        };
      case 'info':
        return {
          borderLeftColor: theme.secondary,
          iconName: 'information-circle' as const,
          iconColor: theme.secondary,
          bg: isDark ? 'rgba(23, 28, 36, 0.95)' : 'rgba(240, 249, 255, 0.95)',
        };
      case 'success':
      default:
        return {
          borderLeftColor: theme.primary,
          iconName: 'checkmark-circle' as const,
          iconColor: theme.primary,
          bg: isDark ? 'rgba(20, 32, 26, 0.95)' : 'rgba(240, 253, 244, 0.95)',
        };
    }
  };

  const toastStyleInfo = getToastStyle();

  return (
    <ToastContext.Provider value={{ showToast, showErrorToast }}>
      {children}
      {visible && (
        <Animated.View
          style={[
            styles.toastContainer,
            {
              top: Math.max(insets.top, 16),
              transform: [
                { translateY: slideAnim },
                { scale: pulseScale }
              ],
              opacity: fadeAnim,
              backgroundColor: toastStyleInfo.bg,
              borderLeftColor: toastStyleInfo.borderLeftColor,
              borderColor: isDark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.04)',
            },
            shadows.floating,
          ]}
        >
          <Pressable style={styles.pressable} onPress={dismissToast}>
            <View style={styles.iconContainer}>
              <Ionicons
                name={toastStyleInfo.iconName}
                size={22}
                color={toastStyleInfo.iconColor}
              />
            </View>
            <View style={styles.textContainer}>
              <Text style={[styles.messageText, { color: theme.text }]} numberOfLines={2}>
                {message}
              </Text>
            </View>
            <Ionicons name="close" size={16} color={theme.placeholder} />
          </Pressable>
        </Animated.View>
      )}
    </ToastContext.Provider>
  );
}

const styles = StyleSheet.create({
  toastContainer: {
    position: 'absolute',
    left: 16,
    right: 16,
    borderRadius: 12,
    borderWidth: 1,
    borderLeftWidth: 5,
    zIndex: 9999,
    ...Platform.select({
      ios: {
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.12,
        shadowRadius: 8,
      },
      android: {
        elevation: 8,
      },
    }),
  },
  pressable: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 16,
  },
  iconContainer: {
    marginRight: 12,
  },
  textContainer: {
    flex: 1,
    marginRight: 8,
  },
  messageText: {
    fontSize: 14,
    fontWeight: '600',
    lineHeight: 18,
  },
});
