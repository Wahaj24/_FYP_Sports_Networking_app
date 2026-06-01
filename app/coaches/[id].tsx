import React, { useCallback, useEffect, useState } from 'react';
import {
  Image,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { getCoachAvailability, getCoachById, getCoachVenues } from '@/services/coaches';
import { formatYMD } from '@/utils/dates';
import { useTheme } from '@/constants/theme';
import AppContainer from '@/components/ui/AppContainer';
import SectionHeader from '@/components/ui/SectionHeader';
import EmptyState from '@/components/ui/EmptyState';
import LoadingState from '@/components/ui/LoadingState';
import PrimaryButton from '@/components/ui/PrimaryButton';
import CoachAvailabilityPicker from '@/components/CoachAvailabilityPicker';

export default function CoachDetailsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { theme, typography } = useTheme();

  const [coach, setCoach] = useState<any>(null);
  const [venues, setVenues] = useState<any[]>([]);
  const [slots, setSlots] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const loadCoach = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    const today = formatYMD(new Date());
    const [coachResult, venuesResult, availabilityResult] = await Promise.all([
      getCoachById(id),
      getCoachVenues(id),
      getCoachAvailability(id, today),
    ]);

    setCoach(coachResult.data);
    setVenues(venuesResult.data ?? []);
    setSlots(availabilityResult.data ?? []);
    setLoading(false);
  }, [id]);

  useEffect(() => {
    void loadCoach();
  }, [loadCoach]);

  if (loading) {
    return <LoadingState />;
  }

  if (!coach) {
    return (
      <AppContainer>
        <EmptyState
          iconName="person-outline"
          title="Coach unavailable"
          description="This coach profile could not be loaded right now."
          actionLabel="Browse Coaches"
          onActionPress={() => router.replace('/coaches' as any)}
        />
      </AppContainer>
    );
  }

  const avatarUrl = coach.profiles?.avatar_url || coach.avatar_url;
  const displayName = coach.profiles?.full_name || coach.full_name;
  const displayVenues = venues.length > 0 ? venues.map((entry) => entry.venue) : coach.venues ?? (coach.main_venue ? [coach.main_venue] : []);

  return (
    <AppContainer scrollable={false}>
      <View style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={{ paddingBottom: 120 }}>
          <View style={styles.hero}>
            <Image
              source={{ uri: avatarUrl || 'https://images.unsplash.com/photo-1517836357463-d25dfeac3438?auto=format&fit=crop&w=1400&q=80' }}
              style={styles.heroImage}
            />
            <View style={styles.heroOverlay} />
            <TouchableOpacity onPress={() => router.back()} style={[styles.backButton, { backgroundColor: theme.card, borderColor: theme.border }]}>
              <Ionicons name="arrow-back" size={22} color={theme.text} />
            </TouchableOpacity>
            <View style={styles.heroContent}>
              <View style={styles.avatarWrap}>
                {avatarUrl ? (
                  <Image source={{ uri: avatarUrl }} style={styles.avatar} />
                ) : (
                  <View style={[styles.avatar, styles.avatarFallback, { backgroundColor: theme.softGreen }]}>
                    <Text style={[typography.headingXL, { color: theme.primary }]}>{displayName.charAt(0)}</Text>
                  </View>
                )}
              </View>
              <View style={styles.titleRow}>
                <Text style={[typography.headingXL, styles.heroTitle]}>{displayName}</Text>
                {coach.verified ? (
                  <View style={styles.verifiedBadge}>
                    <Ionicons name="checkmark-circle" size={14} color="#FFFFFF" />
                    <Text style={[typography.chip, { color: '#FFFFFF', marginLeft: 4 }]}>Verified</Text>
                  </View>
                ) : null}
              </View>
              <Text style={[typography.bodyMD, styles.heroSubtitle]}>
                {coach.sport} coach · {coach.city}
              </Text>
            </View>
          </View>

          <View style={{ paddingHorizontal: 20, paddingTop: 20 }}>
            <View style={[styles.metricsCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
              <View style={styles.metricItem}>
                <Ionicons name="star" size={18} color={theme.warning} />
                <Text style={[typography.headingMD, { color: theme.text, marginTop: 10 }]}>
                  {coach.rating > 0 ? coach.rating.toFixed(1) : 'New'}
                </Text>
                <Text style={[typography.caption, { color: theme.mutedText, marginTop: 4 }]}>Rating</Text>
              </View>
              <View style={styles.metricItem}>
                <Ionicons name="briefcase-outline" size={18} color={theme.primary} />
                <Text style={[typography.headingMD, { color: theme.text, marginTop: 10 }]}>
                  {coach.experience_years}
                </Text>
                <Text style={[typography.caption, { color: theme.mutedText, marginTop: 4 }]}>Years</Text>
              </View>
              <View style={styles.metricItem}>
                <Ionicons name="cash-outline" size={18} color={theme.secondary} />
                <Text style={[typography.headingMD, { color: theme.text, marginTop: 10 }]}>
                  Rs. {coach.price_per_session}
                </Text>
                <Text style={[typography.caption, { color: theme.mutedText, marginTop: 4 }]}>Per session</Text>
              </View>
            </View>

            <View style={[styles.sectionCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
              <SectionHeader title="About Coach" subtitle="Bio, style, and training focus" />
              <Text style={[typography.bodyMD, { color: theme.text, lineHeight: 22 }]}>
                {coach.bio || 'Focused private coaching with structured sessions, smart drills, and practical match preparation.'}
              </Text>
            </View>

            <View style={[styles.sectionCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
              <SectionHeader title="Training Details" subtitle="Club, city, and main venue" />
              <View style={styles.infoRow}>
                <Ionicons name="location-outline" size={16} color={theme.primary} />
                <Text style={[typography.bodyMD, { color: theme.text, marginLeft: 10 }]}>{coach.city}</Text>
              </View>
              {coach.club?.name ? (
                <View style={styles.infoRow}>
                  <Ionicons name="business-outline" size={16} color={theme.secondary} />
                  <Text style={[typography.bodyMD, { color: theme.text, marginLeft: 10 }]}>{coach.club.name}</Text>
                </View>
              ) : null}
              {coach.main_venue?.name ? (
                <View style={styles.infoRow}>
                  <Ionicons name="navigate-outline" size={16} color={theme.warning} />
                  <Text style={[typography.bodyMD, { color: theme.text, marginLeft: 10 }]}>
                    {coach.main_venue.name}
                  </Text>
                </View>
              ) : null}
            </View>

            <View style={[styles.sectionCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
              <SectionHeader title="Training Venues" subtitle="Places this coach can run sessions" />
              {displayVenues.length > 0 ? (
                displayVenues.map((venue: any) => (
                  <View key={venue.id} style={styles.venueRow}>
                    <Ionicons name="location" size={16} color={theme.primary} />
                    <View style={{ flex: 1, marginLeft: 10 }}>
                      <Text style={[typography.bodyMD, { color: theme.text, fontWeight: '700' }]}>{venue.name}</Text>
                      <Text style={[typography.caption, { color: theme.mutedText, marginTop: 2 }]}>
                        {[venue.location, venue.city].filter(Boolean).join(', ')}
                      </Text>
                    </View>
                  </View>
                ))
              ) : (
                <Text style={[typography.bodyMD, { color: theme.mutedText }]}>Venue details will appear here soon.</Text>
              )}
            </View>

            <View style={[styles.sectionCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
              <SectionHeader title="Available Slots Preview" subtitle="Today’s earliest openings" />
              {slots.length > 0 ? (
                <CoachAvailabilityPicker slots={slots.slice(0, 3)} selectedSlotId={null} onSelectSlot={() => {}} />
              ) : (
                <Text style={[typography.bodyMD, { color: theme.mutedText }]}>Fresh demo slots will be shown on the booking page.</Text>
              )}
            </View>
          </View>
        </ScrollView>

        <View style={[styles.footer, { backgroundColor: theme.card, borderTopColor: theme.border }]}>
          <PrimaryButton
            title="Book Session"
            onPress={() => router.push(`/coach-booking/${coach.id}` as any)}
            iconName="calendar"
          />
        </View>
      </View>
    </AppContainer>
  );
}

const styles = StyleSheet.create({
  hero: {
    height: 360,
  },
  heroImage: {
    ...StyleSheet.absoluteFillObject,
    width: undefined,
    height: undefined,
  },
  heroOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(6, 78, 59, 0.4)',
  },
  backButton: {
    position: 'absolute',
    top: 22,
    left: 20,
    width: 42,
    height: 42,
    borderRadius: 21,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroContent: {
    position: 'absolute',
    left: 20,
    right: 20,
    bottom: 24,
  },
  avatarWrap: {
    marginBottom: 16,
  },
  avatar: {
    width: 92,
    height: 92,
    borderRadius: 28,
    borderWidth: 3,
    borderColor: '#FFFFFF',
  },
  avatarFallback: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  heroTitle: {
    color: '#FFFFFF',
    fontWeight: '800',
    flexShrink: 1,
  },
  verifiedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: 'rgba(255,255,255,0.18)',
  },
  heroSubtitle: {
    color: 'rgba(255,255,255,0.92)',
    marginTop: 10,
  },
  metricsCard: {
    borderWidth: 1,
    borderRadius: 22,
    padding: 18,
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  metricItem: {
    flex: 1,
    alignItems: 'center',
  },
  sectionCard: {
    marginTop: 16,
    borderWidth: 1,
    borderRadius: 22,
    padding: 18,
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 12,
  },
  venueRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 12,
  },
  footer: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: 20,
    paddingTop: 14,
    paddingBottom: 20,
    borderTopWidth: 1,
  },
});
