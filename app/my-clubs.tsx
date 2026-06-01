import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useTheme } from '@/constants/theme';
import { useToast } from '@/hooks/useToast';
import { supabase } from '@/utils/supabase';
import AppContainer from '@/components/ui/AppContainer';
import SectionHeader from '@/components/ui/SectionHeader';
import EmptyState from '@/components/ui/EmptyState';
import LoadingState from '@/components/ui/LoadingState';
import SecondaryButton from '@/components/ui/SecondaryButton';
import ClubEventCard from '@/components/ClubEventCard';
import { ClubCard } from '@/components/ClubCard';
import { getMyClubs, getMyClubEvents } from '@/services/clubs';
import { ClubEventParticipant, ClubMembershipRecord } from '@/types/clubs';

export default function MyClubsScreen() {
  const router = useRouter();
  const { theme, typography, spacing } = useTheme();
  const { showErrorToast } = useToast();

  const [memberships, setMemberships] = useState<ClubMembershipRecord[]>([]);
  const [eventEntries, setEventEntries] = useState<ClubEventParticipant[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadData = useCallback(async (isRefresh = false) => {
    if (isRefresh) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }

    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      setMemberships([]);
      setEventEntries([]);
      setLoading(false);
      setRefreshing(false);
      return;
    }

    const [clubsResult, eventsResult] = await Promise.all([
      getMyClubs(user.id),
      getMyClubEvents(user.id),
    ]);

    if (clubsResult.error) {
      showErrorToast(clubsResult.error, 'Could not load your clubs.');
    }
    if (eventsResult.error) {
      showErrorToast(eventsResult.error, 'Could not load your club events.');
    }

    setMemberships(clubsResult.data ?? []);
    setEventEntries(eventsResult.data ?? []);
    setLoading(false);
    setRefreshing(false);
  }, [showErrorToast]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const approvedClubs = useMemo(
    () => memberships.filter((membership) => membership.status === 'approved'),
    [memberships]
  );
  const pendingClubs = useMemo(
    () => memberships.filter((membership) => membership.status === 'pending' || membership.status === 'rejected'),
    [memberships]
  );

  if (loading) {
    return <LoadingState />;
  }

  return (
    <AppContainer
      scrollable={false}
      headerComponent={
        <View style={styles.header}>
          <TouchableOpacity onPress={() => router.back()} style={[styles.headerButton, { borderColor: theme.border, backgroundColor: theme.card }]}>
            <Ionicons name="arrow-back" size={22} color={theme.text} />
          </TouchableOpacity>
        </View>
      }
    >
      <ScrollView
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void loadData(true)} tintColor={theme.primary} />}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 120, paddingTop: 28 }}
      >
        <SectionHeader title="My Clubs" subtitle="Track your memberships, requests, and joined club events" />

        {approvedClubs.length === 0 && pendingClubs.length === 0 && eventEntries.length === 0 ? (
          <EmptyState
            iconName="business-outline"
            title="No clubs yet"
            description="You have not joined any clubs or upcoming club events yet."
            actionLabel="Browse Clubs"
            onActionPress={() => router.push('/clubs' as any)}
            style={{ marginTop: 32 }}
          />
        ) : (
          <>
            <View style={[styles.summaryCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
              <View style={styles.summaryItem}>
                <Text style={[typography.headingLG, { color: theme.text }]}>{approvedClubs.length}</Text>
                <Text style={[typography.caption, { color: theme.mutedText, marginTop: 4 }]}>Joined Clubs</Text>
              </View>
              <View style={styles.summaryItem}>
                <Text style={[typography.headingLG, { color: theme.text }]}>{pendingClubs.length}</Text>
                <Text style={[typography.caption, { color: theme.mutedText, marginTop: 4 }]}>Pending Requests</Text>
              </View>
              <View style={styles.summaryItem}>
                <Text style={[typography.headingLG, { color: theme.text }]}>{eventEntries.length}</Text>
                <Text style={[typography.caption, { color: theme.mutedText, marginTop: 4 }]}>Joined Events</Text>
              </View>
            </View>

            <SectionHeader title="Joined Clubs" subtitle="Your approved memberships" style={{ marginTop: spacing.lg }} />
            {approvedClubs.length > 0 ? (
              approvedClubs.map((membership) =>
                membership.club ? (
                  <ClubCard
                    key={membership.id}
                    club={membership.club}
                    onPress={() => router.push(`/clubs/${membership.club?.id}` as any)}
                    joinLabel="Member"
                    joinDisabled
                  />
                ) : null
              )
            ) : (
              <EmptyState
                iconName="people-outline"
                title="No joined clubs yet"
                description="Approved memberships will appear here as soon as clubs accept your request."
                style={{ paddingHorizontal: 0, paddingVertical: 20 }}
              />
            )}

            <SectionHeader title="Requests" subtitle="Pending or recently rejected applications" style={{ marginTop: spacing.lg }} />
            {pendingClubs.length > 0 ? (
              pendingClubs.map((membership) =>
                membership.club ? (
                  <View key={membership.id} style={[styles.requestCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
                    <Text style={[typography.headingMD, { color: theme.text, fontWeight: '700' }]}>{membership.club.name}</Text>
                    <Text style={[typography.bodyMD, { color: theme.mutedText, marginTop: 8, lineHeight: 20 }]}>
                      {membership.status === 'pending'
                        ? 'Your request is being reviewed by the club admins.'
                        : 'This request was declined. You can open the club to try again if they are accepting new members.'}
                    </Text>
                    <View style={styles.requestActions}>
                      <SecondaryButton
                        title="Open Club"
                        onPress={() => router.push(`/clubs/${membership.club?.id}` as any)}
                        variant="soft"
                        style={{ flex: 1 }}
                      />
                      <View style={[styles.statusPill, { backgroundColor: membership.status === 'pending' ? theme.softGreen : theme.input }]}>
                        <Text style={[typography.chip, { color: membership.status === 'pending' ? theme.primary : theme.mutedText }]}>
                          {membership.status}
                        </Text>
                      </View>
                    </View>
                  </View>
                ) : null
              )
            ) : (
              <EmptyState
                iconName="mail-outline"
                title="No requests in progress"
                description="Club join requests will show here when you apply."
                style={{ paddingHorizontal: 0, paddingVertical: 20 }}
              />
            )}

            <SectionHeader title="Club Events" subtitle="Events you have joined or saved in demo mode" style={{ marginTop: spacing.lg }} />
            {eventEntries.length > 0 ? (
              eventEntries.map((entry) =>
                entry.event ? (
                  <ClubEventCard
                    key={entry.id}
                    event={entry.event}
                    onPress={() => router.push(`/club-events/${entry.event_id}` as any)}
                    actionLabel="View Event"
                    onActionPress={() => router.push(`/club-events/${entry.event_id}` as any)}
                  />
                ) : null
              )
            ) : (
              <EmptyState
                iconName="calendar-outline"
                title="No joined events yet"
                description="When you join club events, they will appear here for quick access."
                style={{ paddingHorizontal: 0, paddingVertical: 20 }}
              />
            )}
          </>
        )}
      </ScrollView>
    </AppContainer>
  );
}

const styles = StyleSheet.create({
  header: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    paddingHorizontal: 20,
    paddingTop: 12,
    zIndex: 10,
  },
  headerButton: {
    width: 42,
    height: 42,
    borderRadius: 21,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  summaryCard: {
    borderWidth: 1,
    borderRadius: 24,
    padding: 18,
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 16,
  },
  summaryItem: {
    flex: 1,
    alignItems: 'center',
  },
  requestCard: {
    borderWidth: 1,
    borderRadius: 20,
    padding: 18,
    marginBottom: 14,
  },
  requestActions: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 14,
    gap: 10,
  },
  statusPill: {
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
});
