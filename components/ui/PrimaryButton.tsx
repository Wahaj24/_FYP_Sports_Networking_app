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
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { lightImpact } from '@/utils/haptics';

interface PrimaryButtonProps {
  title: string;
  onPress: () => void;
  loading?: boolean;
  disabled?: boolean;
  useGradient?: boolean;
  gradientColors?: string[];
  iconName?: keyof typeof Ionicons.glyphMap;
  icon?: keyof typeof Ionicons.glyphMap;
  iconPosition?: 'left' | 'right';
  style?: ViewStyle;
  textStyle?: TextStyle;
  fullWidth?: boolean;
}

export default function PrimaryButton({
  title,
  onPress,
  loading = false,
  disabled = false,
  useGradient = true,
  gradientColors,
  iconName,
  icon,
  iconPosition = 'left',
  style,
  textStyle,
  fullWidth = true,
}: PrimaryButtonProps) {
  const { theme, spacing, typography, gradients, shadows } = useTheme();
  const scaleAnim = useRef(new Animated.Value(1)).current;

  const handlePressIn = () => {
    if (disabled || loading) return;
    lightImpact();
    Animated.spring(scaleAnim, {
      toValue: 0.96,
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

  const colors = gradientColors || gradients.primary;
  const isButtonDisabled = disabled || loading;
  const finalIcon = iconName || icon;

  const renderContent = () => {
    if (loading) {
      return <ActivityIndicator size="small" color="#FFFFFF" />;
    }

    return (
      <View style={styles.content}>
        {finalIcon && iconPosition === 'left' && (
          <Ionicons
            name={finalIcon}
            size={18}
            color="#FFFFFF"
            style={{ marginRight: spacing.sm }}
          />
        )}
        <Text style={[typography.button, styles.text, textStyle]}>{title}</Text>
        {finalIcon && iconPosition === 'right' && (
          <Ionicons
            name={finalIcon}
            size={18}
            color="#FFFFFF"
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
          borderRadius: 14,
          width: fullWidth ? '100%' : undefined,
        },
        !isButtonDisabled && shadows.soft,
        style,
      ]}
    >
      <Pressable
        onPress={isButtonDisabled ? undefined : onPress}
        onPressIn={handlePressIn}
        onPressOut={handlePressOut}
        style={({ pressed }) => [
          styles.pressable,
          !fullWidth && { width: undefined },
          isButtonDisabled && styles.disabled,
        ]}
      >
        {useGradient && !isButtonDisabled ? (
          <LinearGradient
            colors={colors as any}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={styles.gradient}
          >
            {renderContent()}
          </LinearGradient>
        ) : (
          <View
            style={[
              styles.solidContainer,
              {
                backgroundColor: isButtonDisabled
                  ? theme.border
                  : theme.primary,
              },
            ]}
          >
            {renderContent()}
          </View>
        )}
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
  },
  gradient: {
    width: '100%',
    height: '100%',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 16,
  },
  solidContainer: {
    width: '100%',
    height: '100%',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 16,
  },
  content: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  disabled: {
    opacity: 0.6,
  },
});
