import React from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Club } from '@/types/clubs';
import { useTheme } from '@/constants/theme';
import CardWrapper from './ui/CardWrapper';
import SecondaryButton from './ui/SecondaryButton';

interface ClubCardProps {
  club: Club;
  onPress: () => void;
  onJoinPress?: () => void;
  joinLabel?: string;
  joinDisabled?: boolean;
}

export function ClubCard({
  club,
  onPress,
  onJoinPress,
  joinLabel = 'Request to Join',
  joinDisabled = false,
}: ClubCardProps) {
  const { theme, spacing, typography, isDark } = useTheme();
  const badgeColor = club.verified ?? club.status === 'active' ? theme.primary : theme.mutedText;

  return (
    <CardWrapper onPress={onPress} style={styles.card}>
      <View style={styles.topRow}>
        {club.logo_url ? (
          <Image source={{ uri: club.logo_url }} style={[styles.logo, { borderColor: theme.border }]} />
        ) : (
          <View style={[styles.logo, styles.logoFallback, { backgroundColor: theme.softGreen }]}>
            <Text style={[typography.headingMD, { color: theme.primary }]}>{club.name.charAt(0)}</Text>
          </View>
        )}

        <View style={{ flex: 1, marginLeft: spacing.md }}>
          <View style={styles.titleRow}>
            <Text
              style={[typography.headingMD, { color: theme.text, fontWeight: '800', flex: 1, marginRight: spacing.sm }]}
              numberOfLines={2}
            >
              {club.name}
            </Text>
            <View
              style={[
                styles.statusBadge,
                {
                  backgroundColor: isDark ? 'rgba(22,163,74,0.16)' : 'rgba(22,163,74,0.08)',
                },
              ]}
            >
              <Ionicons name="shield-checkmark" size={12} color={badgeColor} />
              <Text style={[typography.chip, { color: badgeColor, marginLeft: 4 }]}>
                {(club.verified ?? club.status === 'active') ? 'Active' : 'Club'}
              </Text>
            </View>
          </View>

          <View style={styles.metaRow}>
            <View style={[styles.chip, { backgroundColor: isDark ? 'rgba(14,165,233,0.14)' : 'rgba(14,165,233,0.08)' }]}>
              <Text style={[typography.chip, { color: theme.secondary }]}>{club.sport}</Text>
            </View>
            <View style={[styles.chip, { backgroundColor: isDark ? 'rgba(255,255,255,0.06)' : theme.input }]}>
              <Ionicons name="location-outline" size={12} color={theme.mutedText} />
              <Text style={[typography.chip, { color: theme.mutedText, marginLeft: 4 }]}>{club.city}</Text>
            </View>
          </View>
        </View>
      </View>

      <Text style={[typography.bodyMD, { color: theme.text, lineHeight: 20 }]} numberOfLines={2}>
        {club.description || 'Join a local sports community and keep your schedule full of great sessions.'}
      </Text>

      <View style={styles.infoRow}>
        <View style={styles.infoItem}>
          <Ionicons name="people-outline" size={15} color={theme.primary} />
          <Text style={[typography.caption, styles.infoText, { color: theme.text }]}>
            {club.current_members} members
          </Text>
        </View>
        <View style={styles.infoItem}>
          <Ionicons name="business-outline" size={15} color={theme.secondary} />
          <Text style={[typography.caption, styles.infoText, { color: theme.text }]} numberOfLines={1}>
            {club.venue_name || club.main_venue?.name || 'Venue TBA'}
          </Text>
        </View>
      </View>

      <View style={[styles.actions, { marginTop: spacing.md }]}>
        <SecondaryButton
          title="View Club"
          onPress={onPress}
          iconName="arrow-forward"
          iconPosition="right"
          variant="soft"
          style={styles.actionButton}
        />
        {onJoinPress ? (
          <SecondaryButton
            title={joinLabel}
            onPress={onJoinPress}
            disabled={joinDisabled}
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
  logo: {
    width: 64,
    height: 64,
    borderRadius: 20,
    borderWidth: 1,
  },
  logoFallback: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  statusBadge: {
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
  infoRow: {
    marginTop: 14,
    gap: 10,
  },
  infoItem: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  infoText: {
    marginLeft: 8,
    flex: 1,
  },
  actions: {
    flexDirection: 'row',
    gap: 10,
  },
  actionButton: {
    flex: 1,
  },
});
