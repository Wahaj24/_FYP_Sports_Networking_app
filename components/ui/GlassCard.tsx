import React from 'react';
import { StyleSheet, View, ViewStyle } from 'react-native';
import { useTheme } from '@/constants/theme';
import { LinearGradient } from 'expo-linear-gradient';

interface GlassCardProps {
  children: React.ReactNode;
  style?: ViewStyle;
  contentStyle?: ViewStyle;
  borderRadius?: number;
  useGradient?: boolean;
}

export default function GlassCard({
  children,
  style,
  contentStyle,
  borderRadius = 18,
  useGradient = true,
}: GlassCardProps) {
  const { theme, shadows, gradients } = useTheme();

  const cardStyle = [
    styles.card,
    {
      borderRadius,
      borderColor: theme.border,
      backgroundColor: theme.card,
    },
    shadows.soft,
    style,
  ];

  if (useGradient) {
    return (
      <View style={cardStyle}>
        <LinearGradient
          colors={gradients.glass as any}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={[styles.gradient, { borderRadius }, contentStyle]}
        >
          {children}
        </LinearGradient>
      </View>
    );
  }

  return (
    <View style={cardStyle}>
      <View style={[styles.gradient, { borderRadius }, contentStyle]}>
        {children}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderWidth: 1,
    overflow: 'hidden',
  },
  gradient: {
    padding: 16,
    width: '100%',
  },
});
