import React, { useRef } from 'react';
import {
  StyleSheet,
  Pressable,
  Animated,
  ViewStyle,
  View,
} from 'react-native';
import { useTheme } from '@/constants/theme';

interface CardWrapperProps {
  children: React.ReactNode;
  onPress?: () => void;
  disabled?: boolean;
  style?: ViewStyle | ViewStyle[];
  activeOpacity?: number;
}

export default function CardWrapper({
  children,
  onPress,
  disabled = false,
  style,
  activeOpacity = 0.95,
}: CardWrapperProps) {
  const { theme, shadows } = useTheme();
  const scaleAnim = useRef(new Animated.Value(1)).current;

  const isClickable = onPress && !disabled;

  const handlePressIn = () => {
    if (!isClickable) return;
    Animated.spring(scaleAnim, {
      toValue: 0.97,
      useNativeDriver: true,
      speed: 40,
      bounciness: 3,
    }).start();
  };

  const handlePressOut = () => {
    if (!isClickable) return;
    Animated.spring(scaleAnim, {
      toValue: 1,
      useNativeDriver: true,
      speed: 40,
      bounciness: 3,
    }).start();
  };

  const cardBaseStyle = [
    styles.card,
    {
      borderColor: theme.border,
      backgroundColor: theme.card,
    },
    shadows.soft,
    style as any,
  ];

  if (!onPress) {
    // If not pressable, render as a static View with no animations or press components
    return (
      <View style={cardBaseStyle}>
        {children}
      </View>
    );
  }

  return (
    <Animated.View
      style={[
        {
          transform: [{ scale: scaleAnim }],
        },
        disabled && styles.disabled,
      ]}
    >
      <Pressable
        onPress={disabled ? undefined : onPress}
        onPressIn={handlePressIn}
        onPressOut={handlePressOut}
        accessibilityRole="button"
        accessibilityState={{ disabled }}
        style={({ pressed }) => [
          cardBaseStyle,
          {
            opacity: pressed && isClickable ? activeOpacity : 1,
          },
        ]}
      >
        {children}
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 16,
    overflow: 'hidden',
  },
  disabled: {
    opacity: 0.6,
  },
});
