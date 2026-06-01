import React, { useRef } from 'react';
import { StyleSheet, Text, Pressable, Animated, ViewStyle, TextStyle, View } from 'react-native';
import { useTheme } from '@/constants/theme';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { lightImpact } from '@/utils/haptics';

interface SportChipProps {
  label: string;
  selected?: boolean;
  onPress?: () => void;
  style?: ViewStyle;
  textStyle?: TextStyle;
  showIcon?: boolean;
  disabled?: boolean;
}

// Maps sport names to standard Ionicons
const getSportIcon = (sportName: string): keyof typeof Ionicons.glyphMap => {
  const name = sportName.toLowerCase();
  if (name.includes('foot') || name.includes('soccer')) return 'football';
  if (name.includes('tennis')) return 'tennisball';
  if (name.includes('basket')) return 'basketball';
  if (name.includes('run') || name.includes('track') || name.includes('jog')) return 'walk';
  if (name.includes('bike') || name.includes('cycl')) return 'bicycle';
  if (name.includes('swim')) return 'water';
  if (name.includes('gym') || name.includes('fit') || name.includes('train')) return 'fitness';
  if (name.includes('badminton') || name.includes('padel') || name.includes('squash')) return 'flash';
  if (name.includes('golf')) return 'golf';
  if (name.includes('table') || name.includes('ping')) return 'tablet-portrait';
  if (name.includes('cricket') || name.includes('base')) return 'trophy';
  return 'ribbon'; // generic sports fallback
};

export default function SportChip({
  label,
  selected = false,
  onPress,
  style,
  textStyle,
  showIcon = true,
  disabled = false,
}: SportChipProps) {
  const { theme, spacing, typography, gradients } = useTheme();
  const scaleAnim = useRef(new Animated.Value(1)).current;

  const handlePressIn = () => {
    if (disabled || !onPress) return;
    lightImpact();
    Animated.spring(scaleAnim, {
      toValue: 0.94,
      useNativeDriver: true,
      speed: 50,
      bounciness: 4,
    }).start();
  };

  const handlePressOut = () => {
    if (disabled || !onPress) return;
    Animated.spring(scaleAnim, {
      toValue: 1,
      useNativeDriver: true,
      speed: 50,
      bounciness: 4,
    }).start();
  };

  const iconName = getSportIcon(label);
  const activeGradient = gradients.primary;

  const renderContent = () => {
    return (
      <View style={styles.content}>
        {showIcon && (
          <Ionicons
            name={iconName}
            size={14}
            color={selected ? '#FFFFFF' : theme.mutedText}
            style={{ marginRight: spacing.xs }}
          />
        )}
        <Text
          style={[
            typography.chip,
            {
              color: selected ? '#FFFFFF' : theme.text,
              fontWeight: selected ? '700' : '500',
            },
            textStyle,
          ]}
        >
          {label}
        </Text>
      </View>
    );
  };

  return (
    <Animated.View
      style={[
        styles.animatedContainer,
        { transform: [{ scale: scaleAnim }] },
        style,
      ]}
    >
      <Pressable
        onPress={disabled ? undefined : onPress}
        onPressIn={handlePressIn}
        onPressOut={handlePressOut}
        style={({ pressed }) => [
          styles.pressable,
          {
            borderRadius: 20,
            borderColor: selected ? 'transparent' : theme.border,
            borderWidth: selected ? 0 : 1,
            backgroundColor: selected ? undefined : theme.card,
          },
        ]}
      >
        {selected ? (
          <LinearGradient
            colors={activeGradient as any}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.gradient}
          >
            {renderContent()}
          </LinearGradient>
        ) : (
          <View style={styles.solidBg}>{renderContent()}</View>
        )}
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  animatedContainer: {
    marginRight: 8,
    marginBottom: 8,
  },
  pressable: {
    overflow: 'hidden',
    height: 36,
  },
  gradient: {
    height: '100%',
    paddingHorizontal: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  solidBg: {
    height: '100%',
    paddingHorizontal: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  content: {
    flexDirection: 'row',
    alignItems: 'center',
  },
});
