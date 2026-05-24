import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, ActivityIndicator, Alert } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { getClubById, requestJoinClub, getClubEvents } from '@/services/clubs';
import { Club, ClubEvent } from '@/types/clubs';
import { useTheme } from '@/constants/theme';

export default function ClubDetailsScreen() {
  const { id } = useLocalSearchParams();
  const router = useRouter();
  const { theme, isDark } = useTheme();
  const styles = getStyles(theme, isDark);

  const [club, setClub] = useState<Club | null>(null);
  const [events, setEvents] = useState<ClubEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [joining, setJoining] = useState(false);

  useEffect(() => {
    fetchClubDetails();
  }, [id]);

  const fetchClubDetails = async () => {
    if (!id) return;
    setLoading(true);
    const { data, error } = await getClubById(id as string);
    if (!error) {
      setClub(data);
      const eventsRes = await getClubEvents(id as string);
      if (!eventsRes.error) {
        setEvents(eventsRes.data);
      }
    } else {
      Alert.alert('Error', 'Failed to load club details.');
      router.back();
    }
    setLoading(false);
  };

  const handleJoinRequest = async () => {
    if (!club) return;
    setJoining(true);
    const { error } = await requestJoinClub(club.id);
    setJoining(false);
    
    if (error) {
      Alert.alert('Failed', error.message);
    } else {
      Alert.alert('Success', 'Your request to join the club has been sent.');
    }
  };

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={theme.primary} />
      </View>
    );
  }

  if (!club) return null;

  return (
    <View style={styles.container}>
      <ScrollView contentContainerStyle={styles.scrollContent}>
        <View style={styles.header}>
          <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
            <Ionicons name="arrow-back" size={24} color={theme.text} />
          </TouchableOpacity>
        </View>

        <View style={styles.clubInfo}>
          <View style={styles.avatarPlaceholder}>
            <Text style={styles.avatarText}>{club.name.charAt(0)}</Text>
          </View>
          <Text style={styles.name}>{club.name}</Text>
          <Text style={styles.sport}>{club.sport} Club</Text>

          <View style={styles.statsRow}>
            <View style={styles.statBox}>
              <Ionicons name="people" size={20} color={theme.primary} />
              <Text style={styles.statVal}>{club.current_members}</Text>
              <Text style={styles.statLabel}>Members</Text>
            </View>
            <View style={styles.statBox}>
              <Ionicons name="location" size={20} color="#0EA5E9" />
              <Text style={styles.statVal}>{club.city}</Text>
              <Text style={styles.statLabel}>Location</Text>
            </View>
          </View>
          
          <Text style={styles.sectionTitle}>About</Text>
          <Text style={styles.description}>{club.description || 'No description provided.'}</Text>
          
          <Text style={styles.sectionTitle}>Upcoming Events</Text>
          {events.length > 0 ? (
            events.map((event) => (
              <TouchableOpacity
                key={event.id}
                style={styles.eventCard}
                onPress={() => router.push(`/club-events/${event.id}` as any)}
              >
                <View style={styles.eventInfo}>
                  <Text style={styles.eventTitle}>{event.title}</Text>
                  <Text style={styles.eventTime}>
                    {new Date(event.event_date).toLocaleDateString()} at {event.start_time}
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={20} color={theme.placeholder} />
              </TouchableOpacity>
            ))
          ) : (
            <Text style={styles.noEventsText}>No upcoming events scheduled.</Text>
          )}
        </View>
      </ScrollView>

      <View style={styles.footer}>
        <TouchableOpacity
          style={[styles.joinBtn, joining && styles.joinBtnDisabled]}
          onPress={handleJoinRequest}
          disabled={joining}
        >
          {joining ? (
            <ActivityIndicator color={isDark ? theme.background : "#FFFFFF"} />
          ) : (
            <Text style={styles.joinBtnText}>Request to Join Club</Text>
          )}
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
  clubInfo: {
    paddingHorizontal: 20,
    marginTop: 20,
  },
  avatarPlaceholder: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: theme.primary,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
    marginBottom: 16,
  },
  avatarText: {
    fontSize: 32,
    fontWeight: '800',
    color: isDark ? theme.background : '#FFFFFF',
  },
  name: {
    fontSize: 24,
    fontWeight: '800',
    color: theme.text,
    textAlign: 'center',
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
    justifyContent: 'space-around',
    marginBottom: 32,
  },
  statBox: {
    alignItems: 'center',
    backgroundColor: theme.card,
    paddingVertical: 16,
    paddingHorizontal: 24,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: theme.border,
    minWidth: 120,
  },
  statVal: {
    fontSize: 18,
    fontWeight: '700',
    color: theme.text,
    marginTop: 8,
  },
  statLabel: {
    fontSize: 13,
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
  eventCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.card,
    padding: 16,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: theme.border,
    marginBottom: 12,
  },
  eventInfo: {
    flex: 1,
  },
  eventTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: theme.text,
  },
  eventTime: {
    fontSize: 14,
    color: theme.mutedText,
    marginTop: 4,
  },
  noEventsText: {
    fontSize: 15,
    color: theme.mutedText,
    fontStyle: 'italic',
  },
  footer: {
    padding: 20,
    backgroundColor: theme.card,
    borderTopWidth: 1,
    borderTopColor: theme.border,
    paddingBottom: 40,
  },
  joinBtn: {
    backgroundColor: theme.primary,
    paddingVertical: 16,
    borderRadius: 16,
    alignItems: 'center',
  },
  joinBtnDisabled: {
    opacity: 0.7,
  },
  joinBtnText: {
    color: isDark ? theme.background : '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
  },
});
