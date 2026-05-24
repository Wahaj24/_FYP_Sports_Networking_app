import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Image } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Coach } from '@/types/coaches';
import { useTheme } from '@/constants/theme';

interface CoachCardProps {
  coach: Coach & { profiles?: { full_name: string; avatar_url: string | null }; club?: { name: string } };
  onPress: () => void;
}

export function CoachCard({ coach, onPress }: CoachCardProps) {
  const { theme, isDark } = useTheme();
  const styles = getStyles(theme, isDark);
  const avatarUrl = coach.profiles?.avatar_url || coach.avatar_url;
  const name = coach.profiles?.full_name || coach.full_name;

  return (
    <TouchableOpacity style={styles.card} onPress={onPress}>
      <View style={styles.topRow}>
        {avatarUrl ? (
          <Image source={{ uri: avatarUrl }} style={styles.avatar} />
        ) : (
          <View style={styles.avatarPlaceholder}>
            <Text style={styles.avatarText}>{name.charAt(0)}</Text>
          </View>
        )}
        <View style={styles.info}>
          <View style={styles.nameRow}>
            <Text style={styles.name} numberOfLines={1}>{name}</Text>
            {coach.verified && (
              <Ionicons name="checkmark-circle" size={18} color="#0EA5E9" style={styles.verifiedIcon} />
            )}
          </View>
          <Text style={styles.sport}>{coach.sport} Coach</Text>
          <Text style={styles.meta} numberOfLines={1}>
            <Ionicons name="location-outline" size={12} color={theme.mutedText} /> {coach.city}
            {coach.club && ` • ${coach.club.name}`}
          </Text>
        </View>
      </View>

      <View style={styles.statsRow}>
        <View style={styles.stat}>
          <Ionicons name="star" size={16} color={isDark ? theme.warning : "#D97706"} />
          <Text style={styles.statText}>{coach.rating > 0 ? coach.rating.toFixed(1) : 'New'}</Text>
        </View>
        <View style={styles.stat}>
          <Ionicons name="briefcase-outline" size={16} color={theme.mutedText} />
          <Text style={styles.statText}>{coach.experience_years} yrs exp</Text>
        </View>
        <View style={styles.priceContainer}>
          <Text style={styles.price}>PKR {coach.price_per_session}</Text>
          <Text style={styles.priceSub}>/ session</Text>
        </View>
      </View>
    </TouchableOpacity>
  );
}

const getStyles = (theme: any, isDark: boolean) => StyleSheet.create({
  card: {
    backgroundColor: theme.card,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: theme.border,
    marginBottom: 12,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
  },
  avatar: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: theme.background,
  },
  avatarPlaceholder: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: theme.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    color: isDark ? theme.background : '#FFFFFF',
    fontSize: 24,
    fontWeight: '700',
  },
  info: {
    flex: 1,
    marginLeft: 14,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  name: {
    fontSize: 18,
    fontWeight: '700',
    color: theme.text,
  },
  verifiedIcon: {
    marginLeft: 4,
  },
  sport: {
    fontSize: 14,
    color: theme.primary,
    fontWeight: '600',
    marginTop: 2,
  },
  meta: {
    fontSize: 13,
    color: theme.mutedText,
    marginTop: 4,
  },
  statsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    borderTopColor: theme.border,
    paddingTop: 12,
  },
  stat: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  statText: {
    marginLeft: 6,
    fontSize: 14,
    fontWeight: '600',
    color: theme.text,
  },
  priceContainer: {
    alignItems: 'flex-end',
  },
  price: {
    fontSize: 16,
    fontWeight: '800',
    color: theme.text,
  },
  priceSub: {
    fontSize: 11,
    color: theme.mutedText,
  },
});
