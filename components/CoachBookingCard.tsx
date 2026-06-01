import React from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { CoachBooking } from '@/types/coaches';
import { useTheme } from '@/constants/theme';
import CardWrapper from './ui/CardWrapper';
import SecondaryButton from './ui/SecondaryButton';

interface CoachBookingCardProps {
  booking: CoachBooking;
  onPress?: () => void;
  actionLabel?: string;
  onActionPress?: () => void;
  actionLoading?: boolean;
}

export default function CoachBookingCard({
  booking,
  onPress,
  actionLabel,
  onActionPress,
  actionLoading = false,
}: CoachBookingCardProps) {
  const { theme, typography, spacing, isDark } = useTheme();
  const coachName = booking.coach?.full_name || 'Coach';
  const avatarUrl = booking.coach?.avatar_url || null;
  const isCancelled = booking.booking_status === 'cancelled';

  return (
    <CardWrapper onPress={onPress} style={[styles.card, ...(isCancelled ? [{ opacity: 0.78 }] : [])]}>
      <View style={styles.header}>
        <View style={styles.coachRow}>
          {avatarUrl ? (
            <Image source={{ uri: avatarUrl }} style={styles.avatar} />
          ) : (
            <View style={[styles.avatar, { backgroundColor: theme.softGreen }]}>
              <Text style={[typography.headingMD, { color: theme.primary }]}>{coachName.charAt(0)}</Text>
            </View>
          )}
          <View style={{ flex: 1, marginLeft: spacing.md }}>
            <Text style={[typography.headingMD, { color: theme.text, fontWeight: '700' }]} numberOfLines={1}>
              {coachName}
            </Text>
            <Text style={[typography.caption, { color: theme.mutedText, marginTop: 2 }]}>
              {booking.coach?.sport || 'Training session'}
            </Text>
          </View>
        </View>

        <View
          style={[
            styles.statusBadge,
            {
              backgroundColor: isCancelled
                ? (isDark ? 'rgba(239,68,68,0.18)' : 'rgba(239,68,68,0.1)')
                : (isDark ? 'rgba(34,197,94,0.18)' : 'rgba(22,163,74,0.1)'),
            },
          ]}
        >
          <Text
            style={[
              typography.chip,
              { color: isCancelled ? theme.danger : theme.primary },
            ]}
          >
            {booking.booking_status}
          </Text>
        </View>
      </View>

      <View style={styles.metaRow}>
        <Ionicons name="calendar-outline" size={15} color={theme.mutedText} />
        <Text style={[typography.bodyMD, styles.metaText, { color: theme.mutedText }]}>
          {new Date(booking.booking_date).toLocaleDateString()}
        </Text>
      </View>
      <View style={styles.metaRow}>
        <Ionicons name="time-outline" size={15} color={theme.mutedText} />
        <Text style={[typography.bodyMD, styles.metaText, { color: theme.mutedText }]}>
          {booking.start_time.slice(0, 5)} - {booking.end_time.slice(0, 5)}
        </Text>
      </View>
      {booking.venue?.name ? (
        <View style={styles.metaRow}>
          <Ionicons name="location-outline" size={15} color={theme.mutedText} />
          <Text style={[typography.bodyMD, styles.metaText, { color: theme.mutedText }]} numberOfLines={1}>
            {booking.venue.name}
          </Text>
        </View>
      ) : null}

      {actionLabel && onActionPress ? (
        <SecondaryButton
          title={actionLabel}
          onPress={onActionPress}
          loading={actionLoading}
          disabled={isCancelled}
          variant="outline"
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
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  coachRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    marginRight: 10,
  },
  avatar: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statusBadge: {
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 6,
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
