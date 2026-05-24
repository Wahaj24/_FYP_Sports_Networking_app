import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, ActivityIndicator, Alert, Image } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { getCoachById } from '@/services/coaches';
import { useTheme } from '@/constants/theme';

export default function CoachDetailsScreen() {
  const { id } = useLocalSearchParams();
  const router = useRouter();
  const { theme, isDark } = useTheme();
  const styles = getStyles(theme, isDark);
  const [coach, setCoach] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchCoachDetails();
  }, [id]);

  const fetchCoachDetails = async () => {
    if (!id) return;
    setLoading(true);
    const { data, error } = await getCoachById(id as string);
    if (!error) {
      setCoach(data);
    } else {
      Alert.alert('Error', 'Failed to load coach details.');
      router.back();
    }
    setLoading(false);
  };

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={theme.primary} />
      </View>
    );
  }

  if (!coach) return null;

  const avatarUrl = coach.profiles?.avatar_url || coach.avatar_url;
  const name = coach.profiles?.full_name || coach.full_name;

  return (
    <View style={styles.container}>
      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        <View style={styles.header}>
          <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
            <Ionicons name="arrow-back" size={24} color={theme.text} />
          </TouchableOpacity>
        </View>

        <View style={styles.coachInfo}>
          {avatarUrl ? (
            <Image source={{ uri: avatarUrl }} style={styles.avatar} />
          ) : (
            <View style={styles.avatarPlaceholder}>
              <Text style={styles.avatarText}>{name.charAt(0)}</Text>
            </View>
          )}

          <View style={styles.nameContainer}>
            <Text style={styles.name}>{name}</Text>
            {coach.verified && (
              <Ionicons name="checkmark-circle" size={24} color="#0EA5E9" style={styles.verifiedIcon} />
            )}
          </View>
          
          <Text style={styles.sport}>{coach.sport} Coach</Text>

          <View style={styles.statsRow}>
            <View style={styles.statBox}>
              <Ionicons name="star" size={20} color={isDark ? theme.warning : "#D97706"} />
              <Text style={styles.statVal}>{coach.rating > 0 ? coach.rating.toFixed(1) : 'New'}</Text>
              <Text style={styles.statLabel}>Rating</Text>
            </View>
            <View style={styles.statBox}>
              <Ionicons name="briefcase" size={20} color={theme.primary} />
              <Text style={styles.statVal}>{coach.experience_years} yrs</Text>
              <Text style={styles.statLabel}>Experience</Text>
            </View>
            <View style={styles.statBox}>
              <Ionicons name="cash" size={20} color="#6366F1" />
              <Text style={styles.statVal}>PKR {coach.price_per_session}</Text>
              <Text style={styles.statLabel}>Per Session</Text>
            </View>
          </View>
          
          <Text style={styles.sectionTitle}>About</Text>
          <Text style={styles.description}>{coach.bio || 'No bio provided.'}</Text>
          
          <Text style={styles.sectionTitle}>Details</Text>
          <View style={styles.detailsBox}>
            <View style={styles.detailRow}>
              <Ionicons name="location-outline" size={20} color={theme.mutedText} />
              <Text style={styles.detailText}>{coach.city}</Text>
            </View>
            {coach.club && (
              <View style={styles.detailRow}>
                <Ionicons name="business-outline" size={20} color={theme.mutedText} />
                <Text style={styles.detailText}>{coach.club.name}</Text>
              </View>
            )}
          </View>
        </View>
      </ScrollView>

      <View style={styles.footer}>
        <TouchableOpacity
          style={styles.bookBtn}
          onPress={() => router.push(`/coach-booking/${coach.id}` as any)}
        >
          <Text style={styles.bookBtnText}>Book a Session</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const getStyles = (theme: any, isDark: boolean) => StyleSheet.create({
  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: theme.background,
  },
  container: {
    flex: 1,
    backgroundColor: theme.background,
  },
  scrollContent: {
    paddingBottom: 40,
  },
  header: {
    paddingHorizontal: 20,
    paddingTop: 60,
  },
  backBtn: {
    alignSelf: 'flex-start',
    backgroundColor: theme.card,
    padding: 8,
    borderRadius: 20,
    shadowColor: theme.shadow,
    shadowOpacity: 0.05,
    shadowOffset: { width: 0, height: 2 },
    shadowRadius: 4,
    elevation: 2,
  },
  coachInfo: {
    paddingHorizontal: 20,
    marginTop: 20,
  },
  avatar: {
    width: 100,
    height: 100,
    borderRadius: 50,
    alignSelf: 'center',
    marginBottom: 16,
    backgroundColor: theme.background,
  },
  avatarPlaceholder: {
    width: 100,
    height: 100,
    borderRadius: 50,
    backgroundColor: theme.primary,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
    marginBottom: 16,
  },
  avatarText: {
    fontSize: 40,
    fontWeight: '800',
    color: isDark ? theme.background : '#FFFFFF',
  },
  nameContainer: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
  },
  name: {
    fontSize: 24,
    fontWeight: '800',
    color: theme.text,
  },
  verifiedIcon: {
    marginLeft: 6,
  },
  sport: {
    fontSize: 16,
    color: theme.mutedText,
    textAlign: 'center',
    marginTop: 4,
    marginBottom: 24,
  },
  statsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 32,
  },
  statBox: {
    flex: 1,
    alignItems: 'center',
    backgroundColor: theme.card,
    paddingVertical: 16,
    marginHorizontal: 4,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: theme.border,
  },
  statVal: {
    fontSize: 16,
    fontWeight: '800',
    color: theme.text,
    marginTop: 8,
  },
  statLabel: {
    fontSize: 12,
    color: theme.mutedText,
    marginTop: 2,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: theme.text,
    marginBottom: 12,
  },
  description: {
    fontSize: 15,
    color: theme.text,
    lineHeight: 22,
    marginBottom: 32,
  },
  detailsBox: {
    backgroundColor: theme.card,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: theme.border,
  },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  detailText: {
    marginLeft: 12,
    fontSize: 15,
    color: theme.text,
  },
  footer: {
    padding: 20,
    backgroundColor: theme.card,
    borderTopWidth: 1,
    borderTopColor: theme.border,
    paddingBottom: 40,
  },
  bookBtn: {
    backgroundColor: theme.primary,
    paddingVertical: 16,
    borderRadius: 16,
    alignItems: 'center',
  },
  bookBtnText: {
    color: isDark ? theme.background : '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
  },
});
