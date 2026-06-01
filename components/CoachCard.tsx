import React from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Coach } from '@/types/coaches';
import { useTheme } from '@/constants/theme';
import CardWrapper from './ui/CardWrapper';
import SecondaryButton from './ui/SecondaryButton';

interface CoachCardProps {
  coach: Coach;
  onPress: () => void;
  onBookPress?: () => void;
}

export function CoachCard({ coach, onPress, onBookPress }: CoachCardProps) {
  const { theme, spacing, typography, isDark } = useTheme();
  const avatarUrl = coach.profiles?.avatar_url || coach.avatar_url;
  const name = coach.profiles?.full_name || coach.full_name;

  return (
    <CardWrapper onPress={onPress} style={styles.card}>
      <View style={styles.topRow}>
        {avatarUrl ? (
          <Image source={{ uri: avatarUrl }} style={[styles.avatar, { borderColor: theme.border }]} />
        ) : (
          <View style={[styles.avatar, styles.avatarFallback, { backgroundColor: theme.softGreen }]}>
            <Text style={[typography.headingMD, { color: theme.primary }]}>{name.charAt(0)}</Text>
          </View>
        )}

        <View style={{ flex: 1, marginLeft: spacing.md }}>
          <View style={styles.titleRow}>
            <Text
              style={[typography.headingMD, { color: theme.text, fontWeight: '800', flex: 1, marginRight: spacing.sm }]}
              numberOfLines={2}
            >
              {name}
            </Text>
            {coach.verified ? (
              <View
                style={[
                  styles.verifiedBadge,
                  {
                    backgroundColor: isDark ? 'rgba(14,165,233,0.16)' : 'rgba(14,165,233,0.08)',
                  },
                ]}
              >
                <Ionicons name="checkmark-circle" size={12} color={theme.secondary} />
                <Text style={[typography.chip, { color: theme.secondary, marginLeft: 4 }]}>Verified</Text>
              </View>
            ) : null}
          </View>

          <View style={styles.metaRow}>
            <View style={[styles.chip, { backgroundColor: isDark ? 'rgba(22,163,74,0.16)' : 'rgba(22,163,74,0.08)' }]}>
              <Text style={[typography.chip, { color: theme.primary }]}>{coach.sport}</Text>
            </View>
            <View style={[styles.chip, { backgroundColor: isDark ? 'rgba(255,255,255,0.06)' : theme.input }]}>
              <Ionicons name="location-outline" size={12} color={theme.mutedText} />
              <Text style={[typography.chip, { color: theme.mutedText, marginLeft: 4 }]}>{coach.city}</Text>
            </View>
          </View>
        </View>
      </View>

      <Text style={[typography.bodyMD, { color: theme.text, lineHeight: 20 }]} numberOfLines={2}>
        {coach.bio || 'Private coaching designed to improve technique, confidence, and match performance.'}
      </Text>

      <View style={styles.statsRow}>
        <View style={styles.statItem}>
          <Ionicons name="star" size={15} color={isDark ? theme.warning : '#D97706'} />
          <Text style={[typography.caption, styles.statText, { color: theme.text }]}>
            {coach.rating > 0 ? coach.rating.toFixed(1) : 'New'}
          </Text>
        </View>
        <View style={styles.statItem}>
          <Ionicons name="briefcase-outline" size={15} color={theme.primary} />
          <Text style={[typography.caption, styles.statText, { color: theme.text }]}>
            {coach.experience_years} yrs
          </Text>
        </View>
        <View style={styles.statItem}>
          <Ionicons name="cash-outline" size={15} color={theme.secondary} />
          <Text style={[typography.caption, styles.statText, { color: theme.text }]}>
            Rs. {coach.price_per_session}
          </Text>
        </View>
      </View>

      <View style={styles.infoRow}>
        <Ionicons name="business-outline" size={15} color={theme.mutedText} />
        <Text style={[typography.caption, { color: theme.mutedText, marginLeft: 8, flex: 1 }]} numberOfLines={1}>
          {coach.club?.name || coach.main_venue?.name || 'Independent coach'}
        </Text>
      </View>

      <View style={[styles.actions, { marginTop: spacing.md }]}>
        <SecondaryButton
          title="View Coach"
          onPress={onPress}
          iconName="arrow-forward"
          iconPosition="right"
          variant="soft"
          style={styles.actionButton}
        />
        {onBookPress ? (
          <SecondaryButton
            title="Book Session"
            onPress={onBookPress}
            variant="outline"
            style={styles.actionButton}
          />
        ) : null}
      </View>
    </CardWrapper>
  );
}

const styles = StyleSheet.create({
  card: {
    marginBottom: 14,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: 14,
  },
  avatar: {
    width: 64,
    height: 64,
    borderRadius: 22,
    borderWidth: 1,
  },
  avatarFallback: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  verifiedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 6,
  },
  metaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 8,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  statsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 10,
    marginTop: 14,
  },
  statItem: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  statText: {
    marginLeft: 6,
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 12,
  },
  actions: {
    flexDirection: 'row',
    gap: 10,
  },
  actionButton: {
    flex: 1,
  },
});
