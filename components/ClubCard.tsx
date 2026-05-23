import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Club } from '@/types/clubs';

interface ClubCardProps {
  club: Club;
  onPress: () => void;
}

export function ClubCard({ club, onPress }: ClubCardProps) {
  return (
    <TouchableOpacity style={styles.card} onPress={onPress}>
      <View style={styles.header}>
        <View style={styles.titleRow}>
          <Text style={styles.name} numberOfLines={1}>{club.name}</Text>
          <View style={styles.sportBadge}>
            <Text style={styles.sportText}>{club.sport}</Text>
          </View>
        </View>
        {club.location && (
          <Text style={styles.location}>
            <Ionicons name="location-outline" size={14} color="#64748B" /> {club.location}, {club.city}
          </Text>
        )}
      </View>
      
      <View style={styles.footer}>
        <View style={styles.stat}>
          <Ionicons name="people" size={16} color="#16A34A" />
          <Text style={styles.statText}>
            {club.current_members} {club.max_members ? `/ ${club.max_members}` : ''} Members
          </Text>
        </View>
        <Ionicons name="chevron-forward" size={20} color="#94A3B8" />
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
  header: {
    marginBottom: 12,
  },
  titleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  name: {
    fontSize: 18,
    fontWeight: '700',
    color: '#0F172A',
    flex: 1,
    marginRight: 8,
  },
  sportBadge: {
    backgroundColor: '#ECFDF5',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  sportText: {
    color: '#16A34A',
    fontSize: 12,
    fontWeight: '600',
  },
  location: {
    fontSize: 14,
    color: '#64748B',
  },
  footer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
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
    fontWeight: '500',
    color: '#475569',
  },
});
