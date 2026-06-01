import React from 'react';
import { StyleSheet, Text, View, ViewStyle } from 'react-native';
import { useTheme } from '@/constants/theme';
import { Ionicons } from '@expo/vector-icons';
import CardWrapper from './CardWrapper';

interface StatCardProps {
  label: string;
  value: string | number;
  iconName?: keyof typeof Ionicons.glyphMap;
  accentColor?: string;
  style?: ViewStyle;
}

export default function StatCard({
  label,
  value,
  iconName,
  accentColor,
  style,
}: StatCardProps) {
  const { theme, spacing, typography } = useTheme();

  return (
    <CardWrapper
      style={[
        styles.card,
        accentColor ? { borderTopWidth: 4, borderTopColor: accentColor } : undefined,
        style,
      ] as any}
    >
      <View style={styles.header}>
        <Text style={[typography.caption, { color: theme.mutedText, fontWeight: '600' }]} numberOfLines={1}>
          {label}
        </Text>
        {iconName && (
          <Ionicons
            name={iconName}
            size={16}
            color={accentColor || theme.primary}
          />
        )}
      </View>
      <Text style={[typography.headingLG, { color: theme.text, fontWeight: '800', marginTop: spacing.xs }]}>
        {value}
      </Text>
    </CardWrapper>
  );
}

const styles = StyleSheet.create({
  card: {
    flex: 1,
    minWidth: 100,
    padding: 12,
    justifyContent: 'center',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    width: '100%',
  },
});
