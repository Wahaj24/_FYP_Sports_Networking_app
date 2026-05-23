import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Image } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Coach } from '@/types/coaches';

interface CoachCardProps {
  coach: Coach & { profiles?: { full_name: string; avatar_url: string | null }; club?: { name: string } };
  onPress: () => void;
}

export function CoachCard({ coach, onPress }: CoachCardProps) {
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
            <Ionicons name="location-outline" size={12} color="#64748B" /> {coach.city}
            {coach.club && ` • ${coach.club.name}`}
          </Text>
        </View>
      </View>

      <View style={styles.statsRow}>
        <View style={styles.stat}>
          <Ionicons name="star" size={16} color="#EAB308" />
          <Text style={styles.statText}>{coach.rating > 0 ? coach.rating.toFixed(1) : 'New'}</Text>
        </View>
        <View style={styles.stat}>
          <Ionicons name="briefcase-outline" size={16} color="#64748B" />
          <Text style={styles.statText}>{coach.experience_years} yrs exp</Text>
        </View>
        <View style={styles.priceContainer}>
          <Text style={styles.price}>${coach.price_per_session}</Text>
          <Text style={styles.priceSub}>/ session</Text>
        </View>
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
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
    backgroundColor: '#F1F5F9',
  },
  avatarPlaceholder: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: '#16A34A',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    color: '#FFFFFF',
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
    color: '#0F172A',
  },
  verifiedIcon: {
    marginLeft: 4,
  },
  sport: {
    fontSize: 14,
    color: '#16A34A',
    fontWeight: '600',
    marginTop: 2,
  },
  meta: {
    fontSize: 13,
    color: '#64748B',
    marginTop: 4,
  },
  statsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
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
    color: '#334155',
  },
  priceContainer: {
    alignItems: 'flex-end',
  },
  price: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0F172A',
  },
  priceSub: {
    fontSize: 11,
    color: '#64748B',
  },
});
