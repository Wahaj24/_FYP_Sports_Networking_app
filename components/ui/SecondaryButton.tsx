import React, { useRef } from 'react';
import {
  StyleSheet,
  Text,
  Pressable,
  ActivityIndicator,
  Animated,
  ViewStyle,
  TextStyle,
  View,
} from 'react-native';
import { useTheme } from '@/constants/theme';
import { Ionicons } from '@expo/vector-icons';
import { lightImpact } from '@/utils/haptics';

interface SecondaryButtonProps {
  title: string;
  onPress: () => void;
  loading?: boolean;
  disabled?: boolean;
  iconName?: keyof typeof Ionicons.glyphMap;
  icon?: keyof typeof Ionicons.glyphMap;
  iconColor?: string;
  iconPosition?: 'left' | 'right';
  style?: ViewStyle;
  textStyle?: TextStyle;
  variant?: 'outline' | 'ghost' | 'soft';
  fullWidth?: boolean;
}

export default function SecondaryButton({
  title,
  onPress,
  loading = false,
  disabled = false,
  iconName,
  icon,
  iconColor,
  iconPosition = 'left',
  style,
  textStyle,
  variant = 'outline',
  fullWidth = true,
}: SecondaryButtonProps) {
  const { theme, isDark, spacing, typography } = useTheme();
  const scaleAnim = useRef(new Animated.Value(1)).current;

  const handlePressIn = () => {
    if (disabled || loading) return;
    lightImpact();
    Animated.spring(scaleAnim, {
      toValue: 0.97,
      useNativeDriver: true,
      speed: 40,
      bounciness: 3,
    }).start();
  };

  const handlePressOut = () => {
    if (disabled || loading) return;
    Animated.spring(scaleAnim, {
      toValue: 1,
      useNativeDriver: true,
      speed: 40,
      bounciness: 3,
    }).start();
  };

  const isButtonDisabled = disabled || loading;
  const finalIcon = iconName || icon;

  const getVariantStyles = () => {
    switch (variant) {
      case 'ghost':
        return {
          backgroundColor: 'transparent',
          borderWidth: 0,
          borderColor: 'transparent',
        };
      case 'soft':
        return {
          backgroundColor: isDark ? 'rgba(255, 255, 255, 0.05)' : 'rgba(22, 163, 74, 0.06)',
          borderWidth: 0,
          borderColor: 'transparent',
        };
      case 'outline':
      default:
        return {
          backgroundColor: 'transparent',
          borderWidth: 1.5,
          borderColor: theme.border,
        };
    }
  };

  const getTextColor = () => {
    if (isButtonDisabled) return theme.mutedText;
    if (variant === 'soft') return theme.primary;
    return theme.text;
  };

  const renderContent = () => {
    if (loading) {
      return <ActivityIndicator size="small" color={getTextColor()} />;
    }

    return (
      <View style={styles.content}>
        {finalIcon && iconPosition === 'left' && (
          <Ionicons
            name={finalIcon}
            size={18}
            color={iconColor || getTextColor()}
            style={{ marginRight: spacing.sm }}
          />
        )}
        <Text
          style={[
            typography.button,
            { color: getTextColor(), fontWeight: '600' },
            textStyle,
          ]}
        >
          {title}
        </Text>
        {finalIcon && iconPosition === 'right' && (
          <Ionicons
            name={finalIcon}
            size={18}
            color={iconColor || getTextColor()}
            style={{ marginLeft: spacing.sm }}
          />
        )}
      </View>
    );
  };

  return (
    <Animated.View
      style={[
        styles.animatedContainer,
        {
          transform: [{ scale: scaleAnim }],
          width: fullWidth ? '100%' : undefined,
        },
        style,
      ]}
    >
      <Pressable
        onPress={isButtonDisabled ? undefined : onPress}
        onPressIn={handlePressIn}
        onPressOut={handlePressOut}
        style={({ pressed }) => [
          styles.pressable,
          getVariantStyles(),
          !fullWidth && { width: undefined },
          isButtonDisabled && styles.disabled,
          { borderRadius: 14 },
        ]}
      >
        {renderContent()}
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  animatedContainer: {
    overflow: 'hidden',
  },
  pressable: {
    width: '100%',
    height: 52,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 16,
  },
  content: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  disabled: {
    opacity: 0.5,
  },
});
