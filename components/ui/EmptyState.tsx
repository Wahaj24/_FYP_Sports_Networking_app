import React from 'react';
import { StyleSheet, Text, View, ViewStyle } from 'react-native';
import { useTheme } from '@/constants/theme';
import { Ionicons } from '@expo/vector-icons';
import PrimaryButton from './PrimaryButton';

interface EmptyStateProps {
  iconName: keyof typeof Ionicons.glyphMap;
  title: string;
  description: string;
  actionLabel?: string;
  onActionPress?: () => void;
  style?: ViewStyle;
}

export default function EmptyState({
  iconName,
  title,
  description,
  actionLabel,
  onActionPress,
  style,
}: EmptyStateProps) {
  const { theme, isDark, spacing, typography } = useTheme();

  return (
    <View style={[styles.container, { padding: spacing.xl }, style]}>
      <View style={[styles.iconContainer, { backgroundColor: isDark ? 'rgba(255,255,255,0.05)' : 'rgba(22, 163, 74, 0.05)' }]}>
        <Ionicons name={iconName} size={48} color={theme.primary} />
      </View>
      <Text
        style={[
          typography.headingMD,
          { color: theme.text, textAlign: 'center', marginBottom: spacing.sm, fontWeight: '700' },
        ]}
      >
        {title}
      </Text>
      <Text
        style={[
          typography.bodyMD,
          { color: theme.mutedText, textAlign: 'center', marginBottom: spacing.xl },
        ]}
      >
        {description}
      </Text>
      {actionLabel && onActionPress ? (
        <PrimaryButton
          title={actionLabel}
          onPress={onActionPress}
          style={styles.actionButton}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
    flex: 1,
  },
  iconContainer: {
    width: 90,
    height: 90,
    borderRadius: 45,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 20,
  },
  actionButton: {
    width: 'auto',
    minWidth: 160,
  },
});
