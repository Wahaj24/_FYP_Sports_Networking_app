import { StyleSheet, Text, View, Pressable, ViewStyle } from 'react-native';
import { useTheme } from '@/constants/theme';
import { Ionicons } from '@expo/vector-icons';

interface SectionHeaderProps {
  title: string;
  subtitle?: string;
  actionLabel?: string;
  onActionPress?: () => void;
  style?: ViewStyle;
  showAccentBar?: boolean;
}

export default function SectionHeader({
  title,
  subtitle,
  actionLabel,
  onActionPress,
  style,
  showAccentBar = true,
}: SectionHeaderProps) {
  const { theme, spacing, typography } = useTheme();

  return (
    <View style={[styles.container, { marginBottom: spacing.md }, style]}>
      <View style={styles.leftColumn}>
        <View style={styles.titleRow}>
          {showAccentBar && (
            <View style={[styles.accentBar, { backgroundColor: theme.primary }]} />
          )}
          <Text
            style={[
              typography.headingMD,
              { color: theme.text, fontWeight: '700' },
            ]}
          >
            {title}
          </Text>
        </View>
        {subtitle ? (
          <Text
            style={[
              typography.caption,
              { color: theme.mutedText, marginTop: spacing.xs, marginLeft: showAccentBar ? spacing.sm + 4 : 0 },
            ]}
          >
            {subtitle}
          </Text>
        ) : null}
      </View>

      {actionLabel && onActionPress ? (
        <Pressable
          onPress={onActionPress}
          style={({ pressed }) => [
            styles.actionButton,
            { opacity: pressed ? 0.7 : 1 },
          ]}
        >
          <Text
            style={[
              typography.caption,
              { color: theme.secondary, fontWeight: '600', marginRight: 2 },
            ]}
          >
            {actionLabel}
          </Text>
          <Ionicons name="chevron-forward" size={14} color={theme.secondary} />
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    width: '100%',
  },
  leftColumn: {
    flex: 1,
    flexDirection: 'column',
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  accentBar: {
    width: 4,
    height: 18,
    borderRadius: 2,
    marginRight: 8,
  },
  actionButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 4,
    paddingHorizontal: 8,
  },
});
