import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Club } from '@/types/clubs';
import { useTheme } from '@/constants/theme';

interface ClubCardProps {
  club: Club;
  onPress: () => void;
}

export function ClubCard({ club, onPress }: ClubCardProps) {
  const { theme, isDark } = useTheme();
  const styles = getStyles(theme, isDark);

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
            <Ionicons name="location-outline" size={14} color={theme.mutedText} /> {club.location}, {club.city}
          </Text>
        )}
      </View>
      
      <View style={styles.footer}>
        <View style={styles.stat}>
          <Ionicons name="people" size={16} color={theme.primary} />
          <Text style={styles.statText}>
            {club.current_members} {club.max_members ? `/ ${club.max_members}` : ''} Members
          </Text>
        </View>
        <Ionicons name="chevron-forward" size={20} color={theme.placeholder} />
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
    color: theme.text,
    flex: 1,
    marginRight: 8,
  },
  sportBadge: {
    backgroundColor: isDark ? 'rgba(22, 163, 74, 0.15)' : '#ECFDF5',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  sportText: {
    color: theme.primary,
    fontSize: 12,
    fontWeight: '600',
  },
  location: {
    fontSize: 14,
    color: theme.mutedText,
  },
  footer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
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
    fontWeight: '500',
    color: theme.mutedText,
  },
});
