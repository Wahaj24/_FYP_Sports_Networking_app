import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { ClubEvent } from '@/types/clubs';
import { useTheme } from '@/constants/theme';
import CardWrapper from './ui/CardWrapper';
import SecondaryButton from './ui/SecondaryButton';

interface ClubEventCardProps {
  event: ClubEvent;
  onPress?: () => void;
  actionLabel?: string;
  onActionPress?: () => void;
  disabled?: boolean;
}

export default function ClubEventCard({
  event,
  onPress,
  actionLabel,
  onActionPress,
  disabled = false,
}: ClubEventCardProps) {
  const { theme, typography, spacing, isDark } = useTheme();

  return (
    <CardWrapper onPress={onPress} style={styles.card}>
      <View style={styles.header}>
        <View
          style={[
            styles.sportChip,
            { backgroundColor: isDark ? 'rgba(34,197,94,0.15)' : 'rgba(22,163,74,0.08)' },
          ]}
        >
          <Text style={[typography.chip, { color: theme.primary }]}>{event.sport}</Text>
        </View>
        <Text style={[typography.caption, { color: theme.mutedText }]}>
          {event.current_participants}/{event.max_participants} joined
        </Text>
      </View>

      <Text style={[typography.headingMD, { color: theme.text, fontWeight: '700' }]} numberOfLines={2}>
        {event.title}
      </Text>

      <View style={[styles.metaRow, { marginTop: spacing.sm }]}>
        <Ionicons name="calendar-outline" size={14} color={theme.mutedText} />
        <Text style={[typography.bodyMD, styles.metaText, { color: theme.mutedText }]}>
          {new Date(event.event_date).toLocaleDateString()} · {event.start_time.slice(0, 5)} - {event.end_time.slice(0, 5)}
        </Text>
      </View>

      <View style={styles.metaRow}>
        <Ionicons name="location-outline" size={14} color={theme.mutedText} />
        <Text style={[typography.bodyMD, styles.metaText, { color: theme.mutedText }]} numberOfLines={1}>
          {event.venue?.name || 'Venue details coming soon'}
        </Text>
      </View>

      {event.description ? (
        <Text
          style={[typography.bodyMD, { color: theme.text, marginTop: spacing.md, lineHeight: 20 }]}
          numberOfLines={2}
        >
          {event.description}
        </Text>
      ) : null}

      {actionLabel && onActionPress ? (
        <SecondaryButton
          title={actionLabel}
          onPress={onActionPress}
          disabled={disabled}
          variant="soft"
          iconName="arrow-forward"
          iconPosition="right"
          style={{ marginTop: spacing.md }}
        />
      ) : null}
    </CardWrapper>
  );
}

const styles = StyleSheet.create({
  card: {
    marginBottom: 14,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  sportChip: {
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 8,
  },
  metaText: {
    marginLeft: 8,
    flex: 1,
  },
});
