import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Image, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@/constants/theme';
import { useToast } from '@/hooks/useToast';
import AppContainer from '@/components/ui/AppContainer';
import SectionHeader from '@/components/ui/SectionHeader';
import EmptyState from '@/components/ui/EmptyState';
import LoadingState from '@/components/ui/LoadingState';
import PrimaryButton from '@/components/ui/PrimaryButton';
import {
  getClubEventById,
  getClubEventParticipationStatus,
  joinClubEvent,
} from '@/services/clubs';

export default function ClubEventDetailsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { theme, typography } = useTheme();
  const { showToast, showErrorToast } = useToast();

  const [event, setEvent] = useState<any>(null);
  const [joined, setJoined] = useState(false);
  const [loading, setLoading] = useState(true);
  const [joining, setJoining] = useState(false);

  const loadEvent = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    const [eventResult, joinedResult] = await Promise.all([
      getClubEventById(id),
      getClubEventParticipationStatus(id),
    ]);

    if (eventResult.error) {
      showErrorToast(eventResult.error, 'Profile unavailable');
    }

    setEvent(eventResult.data);
    setJoined(Boolean(joinedResult.data));
    setLoading(false);
  }, [id, showErrorToast]);

  useEffect(() => {
    void loadEvent();
  }, [loadEvent]);

  const isFull = useMemo(() => {
    if (!event) return false;
    return event.current_participants >= event.max_participants;
  }, [event]);

  const handleJoin = useCallback(async () => {
    if (!event) return;
    if (joined) {
      showToast({ type: 'info', message: 'You already joined this event.' });
      return;
    }

    setJoining(true);
    const { error } = await joinClubEvent(event.id);
    setJoining(false);

    if (error) {
      showErrorToast(error, 'Unable to join this event.');
      return;
    }

    setJoined(true);
    showToast({ type: 'success', message: 'You have joined the event!' });
  }, [event, joined, showErrorToast, showToast]);

  if (loading) {
    return <LoadingState />;
  }

  if (!event) {
    return (
      <AppContainer>
        <EmptyState
          iconName="calendar-outline"
          title="Event unavailable"
          description="This club event could not be loaded right now."
          actionLabel="Browse Clubs"
          onActionPress={() => router.replace('/clubs' as any)}
        />
      </AppContainer>
    );
  }

  return (
    <AppContainer scrollable={false}>
      <View style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={{ paddingBottom: 120 }}>
          <View style={styles.hero}>
            <Image
              source={{ uri: 'https://images.unsplash.com/photo-1517649763962-0c623066013b?auto=format&fit=crop&w=1400&q=80' }}
              style={styles.heroImage}
            />
            <View style={styles.heroOverlay} />
            <TouchableOpacity onPress={() => router.back()} style={[styles.backButton, { backgroundColor: theme.card, borderColor: theme.border }]}>
              <Ionicons name="arrow-back" size={22} color={theme.text} />
            </TouchableOpacity>
            <View style={styles.heroContent}>
              <View style={styles.sportBadge}>
                <Text style={[typography.chip, { color: '#FFFFFF' }]}>{event.sport}</Text>
              </View>
              <Text style={[typography.headingXL, styles.heroTitle]}>{event.title}</Text>
              <Text style={[typography.bodyMD, styles.heroSubtitle]}>
                Organized by {event.club?.name || 'Club event'}
              </Text>
            </View>
          </View>

          <View style={{ paddingHorizontal: 20, paddingTop: 20 }}>
            <View style={[styles.summaryCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
              <View style={styles.summaryItem}>
                <Ionicons name="calendar-outline" size={18} color={theme.primary} />
                <Text style={[typography.bodyMD, { color: theme.text, fontWeight: '700', marginTop: 10 }]}>
                  {new Date(event.event_date).toLocaleDateString()}
                </Text>
                <Text style={[typography.caption, { color: theme.mutedText, marginTop: 4 }]}>Date</Text>
              </View>
              <View style={styles.summaryItem}>
                <Ionicons name="time-outline" size={18} color={theme.secondary} />
                <Text style={[typography.bodyMD, { color: theme.text, fontWeight: '700', marginTop: 10 }]}>
                  {event.start_time.slice(0, 5)}
                </Text>
                <Text style={[typography.caption, { color: theme.mutedText, marginTop: 4 }]}>Starts</Text>
              </View>
              <View style={styles.summaryItem}>
                <Ionicons name="people-outline" size={18} color={theme.warning} />
                <Text style={[typography.bodyMD, { color: theme.text, fontWeight: '700', marginTop: 10 }]}>
                  {event.current_participants}/{event.max_participants}
                </Text>
                <Text style={[typography.caption, { color: theme.mutedText, marginTop: 4 }]}>Spots</Text>
              </View>
            </View>

            <View style={[styles.sectionCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
              <SectionHeader title="Event Details" subtitle="Session overview and venue info" />
              <Text style={[typography.bodyMD, { color: theme.text, lineHeight: 22 }]}>
                {event.description || 'A focused community event designed to keep club members active, social, and improving each week.'}
              </Text>

              <View style={styles.detailRow}>
                <Ionicons name="location-outline" size={16} color={theme.primary} />
                <Text style={[typography.bodyMD, { color: theme.text, marginLeft: 10 }]}>
                  {event.venue?.name || 'Venue details coming soon'}
                </Text>
              </View>
              <View style={styles.detailRow}>
                <Ionicons name="time-outline" size={16} color={theme.secondary} />
                <Text style={[typography.bodyMD, { color: theme.text, marginLeft: 10 }]}>
                  {event.start_time.slice(0, 5)} - {event.end_time.slice(0, 5)}
                </Text>
              </View>
            </View>

            <View style={[styles.sectionCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
              <SectionHeader title="Why Join" subtitle="What to expect from this event" />
              {[
                'Structured session flow with clear drills or match segments',
                'A welcoming club atmosphere for regular players',
                'Demo-ready event experience even when live data is light',
              ].map((item) => (
                <View key={item} style={styles.bulletRow}>
                  <Ionicons name="checkmark-circle" size={16} color={theme.primary} />
                  <Text style={[typography.bodyMD, { color: theme.text, marginLeft: 10, flex: 1 }]}>{item}</Text>
                </View>
              ))}
            </View>
          </View>
        </ScrollView>

        <View style={[styles.footer, { backgroundColor: theme.card, borderTopColor: theme.border }]}>
          <PrimaryButton
            title={joined ? 'Already Joined' : isFull ? 'Event Full' : joining ? 'Joining...' : 'Join Event'}
            onPress={() => void handleJoin()}
            loading={joining}
            disabled={joined || isFull}
            iconName="people"
          />
        </View>
      </View>
    </AppContainer>
  );
}

const styles = StyleSheet.create({
  hero: {
    height: 320,
  },
  heroImage: {
    ...StyleSheet.absoluteFillObject,
    width: undefined,
    height: undefined,
  },
  heroOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(6, 78, 59, 0.44)',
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
  sportBadge: {
    alignSelf: 'flex-start',
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: 'rgba(255,255,255,0.18)',
    marginBottom: 12,
  },
  heroTitle: {
    color: '#FFFFFF',
    fontWeight: '800',
  },
  heroSubtitle: {
    color: 'rgba(255,255,255,0.9)',
    marginTop: 8,
  },
  summaryCard: {
    borderWidth: 1,
    borderRadius: 22,
    padding: 18,
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  summaryItem: {
    flex: 1,
    alignItems: 'center',
  },
  sectionCard: {
    marginTop: 16,
    borderWidth: 1,
    borderRadius: 22,
    padding: 18,
  },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 14,
  },
  bulletRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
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
