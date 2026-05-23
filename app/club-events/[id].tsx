import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ActivityIndicator, Alert, ScrollView } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { supabase } from '@/utils/supabase';
import { joinClubEvent } from '@/services/clubs';
import { ClubEvent } from '@/types/clubs';

export default function ClubEventDetailsScreen() {
  const { id } = useLocalSearchParams();
  const router = useRouter();
  const [event, setEvent] = useState<ClubEvent | null>(null);
  const [loading, setLoading] = useState(true);
  const [joining, setJoining] = useState(false);

  useEffect(() => {
    fetchEventDetails();
  }, [id]);

  const fetchEventDetails = async () => {
    if (!id) return;
    setLoading(true);
    const { data, error } = await supabase
      .from('club_events')
      .select('*, club:clubs(name)')
      .eq('id', id)
      .single();
      
    if (!error) {
      setEvent(data);
    } else {
      Alert.alert('Error', 'Failed to load event details.');
      router.back();
    }
    setLoading(false);
  };

  const handleJoin = async () => {
    if (!event) return;
    setJoining(true);
    const { error } = await joinClubEvent(event.id);
    setJoining(false);

    if (error) {
      Alert.alert('Cannot Join', error.message);
    } else {
      Alert.alert('Success', 'You have joined the event!');
      fetchEventDetails(); // refresh capacity
    }
  };

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color="#16A34A" />
      </View>
    );
  }

  if (!event) return null;

  const isFull = event.current_participants >= event.max_participants;

  return (
    <View style={styles.container}>
      <ScrollView contentContainerStyle={styles.scrollContent}>
        <View style={styles.header}>
          <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
            <Ionicons name="arrow-back" size={24} color="#0F172A" />
          </TouchableOpacity>
        </View>

        <View style={styles.infoContainer}>
          <View style={styles.badge}>
            <Text style={styles.badgeText}>{event.sport}</Text>
          </View>
          <Text style={styles.title}>{event.title}</Text>
          <Text style={styles.clubName}>Organized by {(event as any).club?.name}</Text>

          <View style={styles.detailsBox}>
            <View style={styles.detailRow}>
              <Ionicons name="calendar-outline" size={20} color="#64748B" />
              <Text style={styles.detailText}>{new Date(event.event_date).toLocaleDateString()}</Text>
            </View>
            <View style={styles.detailRow}>
              <Ionicons name="time-outline" size={20} color="#64748B" />
              <Text style={styles.detailText}>{event.start_time} - {event.end_time}</Text>
            </View>
            <View style={styles.detailRow}>
              <Ionicons name="people-outline" size={20} color="#64748B" />
              <Text style={styles.detailText}>
                {event.current_participants} / {event.max_participants} Participants
              </Text>
            </View>
          </View>

          <Text style={styles.sectionTitle}>Event Details</Text>
          <Text style={styles.description}>{event.description || 'No description provided.'}</Text>
        </View>
      </ScrollView>

      <View style={styles.footer}>
        <TouchableOpacity
          style={[styles.joinBtn, (joining || isFull) && styles.joinBtnDisabled]}
          onPress={handleJoin}
          disabled={joining || isFull}
        >
          {joining ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <Text style={styles.joinBtnText}>
              {isFull ? 'Event Full' : 'Join Event'}
            </Text>
          )}
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
  },
  container: {
    flex: 1,
    backgroundColor: '#F8FAFC',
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
    backgroundColor: '#FFFFFF',
    padding: 8,
    borderRadius: 20,
    shadowColor: '#000',
    shadowOpacity: 0.05,
    shadowOffset: { width: 0, height: 2 },
    shadowRadius: 4,
    elevation: 2,
  },
  infoContainer: {
    paddingHorizontal: 20,
    marginTop: 20,
  },
  badge: {
    alignSelf: 'flex-start',
    backgroundColor: '#ECFDF5',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 12,
    marginBottom: 12,
  },
  badgeText: {
    color: '#16A34A',
    fontWeight: '700',
    fontSize: 12,
  },
  title: {
    fontSize: 24,
    fontWeight: '800',
    color: '#0F172A',
  },
  clubName: {
    fontSize: 15,
    color: '#64748B',
    marginTop: 4,
    marginBottom: 24,
  },
  detailsBox: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginBottom: 24,
  },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  detailText: {
    marginLeft: 12,
    fontSize: 15,
    color: '#334155',
    fontWeight: '500',
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#0F172A',
    marginBottom: 12,
  },
  description: {
    fontSize: 15,
    color: '#475569',
    lineHeight: 22,
  },
  footer: {
    padding: 20,
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
    paddingBottom: 40,
  },
  joinBtn: {
    backgroundColor: '#16A34A',
    paddingVertical: 16,
    borderRadius: 16,
    alignItems: 'center',
  },
  joinBtnDisabled: {
    opacity: 0.7,
  },
  joinBtnText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
  },
});
