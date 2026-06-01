import React, { useCallback, useEffect, useMemo, useState } from 'react';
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
import { Club, ClubMembershipRecord } from '@/types/clubs';
import {
  cancelJoinRequest,
  getClubById,
  getClubEvents,
  getClubMembers,
  getClubMembershipStatus,
  getClubVenues,
  requestJoinClub,
} from '@/services/clubs';
import { getCoaches } from '@/services/coaches';
import { useTheme } from '@/constants/theme';
import { useToast } from '@/hooks/useToast';
import AppContainer from '@/components/ui/AppContainer';
import SectionHeader from '@/components/ui/SectionHeader';
import EmptyState from '@/components/ui/EmptyState';
import LoadingState from '@/components/ui/LoadingState';
import PrimaryButton from '@/components/ui/PrimaryButton';
import SecondaryButton from '@/components/ui/SecondaryButton';
import ClubEventCard from '@/components/ClubEventCard';

export default function ClubDetailsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { theme, typography, spacing, isDark } = useTheme();
  const { showToast, showErrorToast } = useToast();

  const [club, setClub] = useState<Club | null>(null);
  const [events, setEvents] = useState<any[]>([]);
  const [venues, setVenues] = useState<any[]>([]);
  const [members, setMembers] = useState<ClubMembershipRecord[]>([]);
  const [coaches, setCoaches] = useState<any[]>([]);
  const [membershipStatus, setMembershipStatus] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [joining, setJoining] = useState(false);

  const loadClubDetails = useCallback(async () => {
    if (!id) return;
    setLoading(true);

    const [clubResult, eventsResult, venuesResult, membersResult, statusResult, coachesResult] = await Promise.all([
      getClubById(id),
      getClubEvents(id),
      getClubVenues(id),
      getClubMembers(id),
      getClubMembershipStatus(id),
      getCoaches(),
    ]);

    if (clubResult.error) {
      showErrorToast(clubResult.error, 'Profile unavailable');
    }

    if (!clubResult.data) {
      setLoading(false);
      setClub(null);
      return;
    }

    setClub(clubResult.data);
    setEvents(eventsResult.data ?? []);
    setVenues(venuesResult.data ?? []);
    setMembers(membersResult.data ?? []);
    setMembershipStatus(statusResult.data ?? null);
    setCoaches(
      (coachesResult.data ?? []).filter(
        (coach) => coach.club?.id === clubResult.data?.id || coach.club_id === clubResult.data?.id
      )
    );
    setLoading(false);
  }, [id, showErrorToast]);

  useEffect(() => {
    void loadClubDetails();
  }, [loadClubDetails]);

  const handleJoinRequest = useCallback(async () => {
    if (!club) return;

    if (membershipStatus === 'approved') {
      showToast({ type: 'info', message: 'You are already a member of this club.' });
      return;
    }

    if (membershipStatus === 'pending') {
      showToast({ type: 'info', message: 'Your join request is already pending.' });
      return;
    }

    setJoining(true);
    const { error } = await requestJoinClub(club.id);
    setJoining(false);

    if (error) {
      showErrorToast(error, 'Unable to send join request.');
      return;
    }

    setMembershipStatus('pending');
    showToast({ type: 'success', message: 'Join request submitted' });
  }, [club, membershipStatus, showErrorToast, showToast]);

  const handleCancelPending = useCallback(async () => {
    if (!club) return;

    setJoining(true);
    const { error } = await cancelJoinRequest(club.id);
    setJoining(false);

    if (error) {
      showErrorToast(error, 'Unable to cancel your request.');
      return;
    }

    setMembershipStatus(null);
    showToast({ type: 'info', message: 'Join request withdrawn' });
  }, [club, showErrorToast, showToast]);

  const primaryActionLabel = useMemo(() => {
    if (joining) return 'Please wait...';
    if (membershipStatus === 'approved') return 'Member';
    if (membershipStatus === 'pending') return 'Request Pending';
    if (membershipStatus === 'rejected') return 'Request Again';
    return 'Request to Join';
  }, [joining, membershipStatus]);

  if (loading) {
    return <LoadingState />;
  }

  if (!club) {
    return (
      <AppContainer>
        <EmptyState
          iconName="business-outline"
          title="Profile unavailable"
          description="This club could not be loaded right now."
          actionLabel="Browse Clubs"
          onActionPress={() => router.replace('/clubs' as any)}
        />
      </AppContainer>
    );
  }

  return (
    <AppContainer
      scrollable={false}
      headerComponent={
        <View style={styles.headerWrap}>
          <TouchableOpacity onPress={() => router.back()} style={[styles.headerButton, { backgroundColor: theme.card, borderColor: theme.border }]}>
            <Ionicons name="arrow-back" size={22} color={theme.text} />
          </TouchableOpacity>
        </View>
      }
      contentContainerStyle={{ paddingBottom: 110 }}
    >
      <View style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={{ paddingBottom: 120 }}>
          <View style={styles.container}>
            <View style={styles.heroCard}>
          <Image
            source={{ uri: club.cover_image_url || club.logo_url || 'https://images.unsplash.com/photo-1526232761682-d26e03ac148e?auto=format&fit=crop&w=1400&q=80' }}
            style={styles.heroImage}
          />
          <View style={styles.heroOverlay} />
          <View style={styles.heroContent}>
            <View style={styles.logoWrap}>
              {club.logo_url ? (
                <Image source={{ uri: club.logo_url }} style={styles.logo} />
              ) : (
                <View style={[styles.logo, styles.logoFallback, { backgroundColor: theme.softGreen }]}>
                  <Text style={[typography.headingLG, { color: theme.primary }]}>{club.name.charAt(0)}</Text>
                </View>
              )}
            </View>

            <View style={styles.heroTextWrap}>
              <View style={styles.badgesRow}>
                <View style={styles.heroBadge}>
                  <Text style={[typography.chip, { color: '#FFFFFF' }]}>{club.sport}</Text>
                </View>
                {(club.verified ?? club.status === 'active') ? (
                  <View style={styles.heroBadge}>
                    <Ionicons name="shield-checkmark" size={12} color="#FFFFFF" />
                    <Text style={[typography.chip, { color: '#FFFFFF', marginLeft: 4 }]}>Verified</Text>
                  </View>
                ) : null}
              </View>
              <Text style={[typography.headingXL, styles.heroTitle]}>{club.name}</Text>
              <Text style={[typography.bodyMD, styles.heroSubtitle]}>
                {club.city} · {club.venue_name || club.main_venue?.name || 'Venue coming soon'}
              </Text>
            </View>
          </View>
        </View>

            <View style={[styles.statsRow, { marginTop: spacing.lg }]}>
          <View style={[styles.statCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
            <Ionicons name="people-outline" size={18} color={theme.primary} />
            <Text style={[typography.headingMD, { color: theme.text, marginTop: 10 }]}>{club.current_members}</Text>
            <Text style={[typography.caption, { color: theme.mutedText, marginTop: 4 }]}>Members</Text>
          </View>
          <View style={[styles.statCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
            <Ionicons name="business-outline" size={18} color={theme.secondary} />
            <Text style={[typography.headingMD, { color: theme.text, marginTop: 10 }]} numberOfLines={1}>
              {venues.length || club.linked_venues?.length || 1}
            </Text>
            <Text style={[typography.caption, { color: theme.mutedText, marginTop: 4 }]}>Venues</Text>
          </View>
          <View style={[styles.statCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
            <Ionicons name="calendar-outline" size={18} color={theme.warning} />
            <Text style={[typography.headingMD, { color: theme.text, marginTop: 10 }]}>{events.length}</Text>
            <Text style={[typography.caption, { color: theme.mutedText, marginTop: 4 }]}>Upcoming</Text>
          </View>
        </View>

            <View style={[styles.sectionCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
          <SectionHeader title="About Club" subtitle="What this community is about" />
          <Text style={[typography.bodyMD, { color: theme.text, lineHeight: 22 }]}>
            {club.description || 'This club is building a welcoming sports community with regular training, social games, and development sessions.'}
          </Text>
        </View>

            <View style={[styles.sectionCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
          <SectionHeader title="Venues" subtitle="Main and linked training locations" />
          {(venues.length > 0 ? venues : club.linked_venues ?? []).map((entry: any) => {
            const venue = entry.venue ?? entry;
            return (
              <View key={venue.id} style={styles.infoRow}>
                <Ionicons name="location-outline" size={16} color={theme.primary} />
                <View style={{ flex: 1, marginLeft: 10 }}>
                  <Text style={[typography.bodyMD, { color: theme.text, fontWeight: '700' }]}>{venue.name}</Text>
                  <Text style={[typography.caption, { color: theme.mutedText, marginTop: 2 }]}>
                    {[venue.location, venue.city].filter(Boolean).join(', ')}
                  </Text>
                </View>
              </View>
            );
          })}
        </View>

            <View style={[styles.sectionCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
          <SectionHeader title="Upcoming Events" subtitle="Training sessions and club activities" />
          {events.length > 0 ? (
            events.map((event) => (
              <ClubEventCard
                key={event.id}
                event={event}
                onPress={() => router.push(`/club-events/${event.id}` as any)}
                actionLabel="View Event"
                onActionPress={() => router.push(`/club-events/${event.id}` as any)}
              />
            ))
          ) : (
            <EmptyState
              iconName="calendar-outline"
              title="No upcoming events"
              description="This club has not published new sessions yet."
              style={{ paddingHorizontal: 0, paddingVertical: 24 }}
            />
          )}
        </View>

            <View style={[styles.sectionCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
          <SectionHeader title="Members & Coaches" subtitle="A quick look at the club community" />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingRight: 12 }}>
            {members.slice(0, 6).map((member) => (
              <View key={member.id} style={[styles.personCard, { borderColor: theme.border, backgroundColor: isDark ? 'rgba(255,255,255,0.03)' : theme.softGreen }]}>
                <View style={[styles.personAvatar, { backgroundColor: theme.card }]}>
                  <Text style={[typography.headingMD, { color: theme.primary }]}>
                    {(member.profile?.full_name || 'P').charAt(0)}
                  </Text>
                </View>
                <Text style={[typography.bodyMD, { color: theme.text, fontWeight: '700', marginTop: 10 }]} numberOfLines={1}>
                  {member.profile?.full_name || 'Club Member'}
                </Text>
                <Text style={[typography.caption, { color: theme.mutedText, marginTop: 3 }]}>
                  {member.role}
                </Text>
              </View>
            ))}
            {coaches.slice(0, 4).map((coach) => (
              <View key={coach.id} style={[styles.personCard, { borderColor: theme.border, backgroundColor: isDark ? 'rgba(255,255,255,0.03)' : theme.softGreen }]}>
                <View style={[styles.personAvatar, { backgroundColor: theme.card }]}>
                  <Text style={[typography.headingMD, { color: theme.secondary }]}>
                    {(coach.profiles?.full_name || coach.full_name || 'C').charAt(0)}
                  </Text>
                </View>
                <Text style={[typography.bodyMD, { color: theme.text, fontWeight: '700', marginTop: 10 }]} numberOfLines={1}>
                  {coach.profiles?.full_name || coach.full_name}
                </Text>
                <Text style={[typography.caption, { color: theme.mutedText, marginTop: 3 }]}>
                  Coach
                </Text>
              </View>
            ))}
          </ScrollView>
        </View>
          </View>
        </ScrollView>

        <View style={[styles.footer, { backgroundColor: theme.card, borderTopColor: theme.border }]}>
          <PrimaryButton
            title={primaryActionLabel}
            onPress={() => void handleJoinRequest()}
            loading={joining}
            disabled={membershipStatus === 'approved' || membershipStatus === 'pending'}
            iconName="people"
          />
          {membershipStatus === 'pending' ? (
            <SecondaryButton
              title="Withdraw Request"
              onPress={() => void handleCancelPending()}
              variant="outline"
              style={{ marginTop: 10 }}
            />
          ) : null}
        </View>
      </View>
    </AppContainer>
  );
}

const styles = StyleSheet.create({
  headerWrap: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 10,
    paddingHorizontal: 20,
    paddingTop: 12,
  },
  headerButton: {
    width: 42,
    height: 42,
    borderRadius: 21,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  container: {
    paddingHorizontal: 20,
    paddingTop: 28,
  },
  heroCard: {
    height: 320,
    borderRadius: 28,
    overflow: 'hidden',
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
  heroContent: {
    flex: 1,
    justifyContent: 'flex-end',
    padding: 22,
  },
  logoWrap: {
    marginBottom: 14,
  },
  logo: {
    width: 84,
    height: 84,
    borderRadius: 24,
    borderWidth: 3,
    borderColor: '#FFFFFF',
  },
  logoFallback: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroTextWrap: {
    maxWidth: '92%',
  },
  badgesRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 10,
  },
  heroBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.18)',
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  heroTitle: {
    color: '#FFFFFF',
    fontWeight: '800',
  },
  heroSubtitle: {
    color: 'rgba(255,255,255,0.9)',
    marginTop: 8,
  },
  statsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  statCard: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 18,
    padding: 16,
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
  personCard: {
    width: 130,
    borderWidth: 1,
    borderRadius: 20,
    padding: 14,
    marginRight: 12,
    alignItems: 'center',
  },
  personAvatar: {
    width: 50,
    height: 50,
    borderRadius: 25,
    alignItems: 'center',
    justifyContent: 'center',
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
