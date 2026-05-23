import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, ActivityIndicator, Alert } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { getCoachById, getCoachAvailability, bookCoachSession } from '@/services/coaches';
import { CoachAvailabilitySlot } from '@/types/coaches';
import { formatYMD } from '@/utils/dates';

export default function CoachBookingScreen() {
  const { id } = useLocalSearchParams();
  const router = useRouter();
  const [coach, setCoach] = useState<any>(null);
  const [slots, setSlots] = useState<CoachAvailabilitySlot[]>([]);
  const [loading, setLoading] = useState(true);
  const [booking, setBooking] = useState(false);
  const [selectedSlot, setSelectedSlot] = useState<string | null>(null);

  // Generate the next 7 days for the date picker
  const [dates] = useState(() => {
    const arr = [];
    for (let i = 0; i < 7; i++) {
      const d = new Date();
      d.setDate(d.getDate() + i);
      arr.push(formatYMD(d));
    }
    return arr;
  });
  const [selectedDate, setSelectedDate] = useState<string>(dates[0]);

  useEffect(() => {
    fetchData();
  }, [id, selectedDate]);

  const fetchData = async () => {
    if (!id) return;
    setLoading(true);
    
    if (!coach) {
      const coachRes = await getCoachById(id as string);
      if (!coachRes.error) setCoach(coachRes.data);
    }
    
    const slotsRes = await getCoachAvailability(id as string, selectedDate);
    if (!slotsRes.error) {
      setSlots(slotsRes.data);
    }
    
    setLoading(false);
  };

  const handleBook = async () => {
    if (!selectedSlot || !coach) return;
    setBooking(true);
    
    const { error } = await bookCoachSession({
      coachId: coach.id,
      slotId: selectedSlot,
      venueId: coach.main_venue_id,
    });
    
    setBooking(false);
    
    if (error) {
      Alert.alert('Booking Failed', error.message);
    } else {
      Alert.alert('Success', 'Your session has been booked!', [
        { text: 'OK', onPress: () => router.replace('/my-coach-bookings' as any) }
      ]);
    }
  };

  if (loading && !coach) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color="#16A34A" />
      </View>
    );
  }

  if (!coach) return null;

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={24} color="#0F172A" />
        </TouchableOpacity>
        <Text style={styles.title}>Book Session</Text>
        <View style={{ width: 40 }} />
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent}>
        <View style={styles.coachHeader}>
          <Text style={styles.coachName}>{coach.profiles?.full_name || coach.full_name}</Text>
          <Text style={styles.coachSport}>{coach.sport} Coach</Text>
          <Text style={styles.price}>${coach.price_per_session} <Text style={styles.priceSub}>/ session</Text></Text>
        </View>

        <Text style={styles.sectionTitle}>Select Date</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.datesRow}>
          {dates.map((date) => {
            const isSelected = selectedDate === date;
            const dateObj = new Date(date);
            const dayName = dateObj.toLocaleDateString('en-US', { weekday: 'short' });
            const dayNum = dateObj.getDate();
            return (
              <TouchableOpacity
                key={date}
                style={[styles.dateCard, isSelected && styles.dateCardActive]}
                onPress={() => { setSelectedDate(date); setSelectedSlot(null); }}
              >
                <Text style={[styles.dayName, isSelected && styles.dateTextActive]}>{dayName}</Text>
                <Text style={[styles.dayNum, isSelected && styles.dateTextActive]}>{dayNum}</Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        <Text style={styles.sectionTitle}>Available Slots</Text>
        {loading ? (
          <ActivityIndicator color="#16A34A" style={styles.loader} />
        ) : slots.length > 0 ? (
          <View style={styles.slotsGrid}>
            {slots.map((slot) => {
              const isSelected = selectedSlot === slot.id;
              return (
                <TouchableOpacity
                  key={slot.id}
                  style={[styles.slotCard, isSelected && styles.slotCardActive]}
                  onPress={() => setSelectedSlot(slot.id)}
                >
                  <Text style={[styles.slotTime, isSelected && styles.slotTextActive]}>
                    {slot.start_time.substring(0, 5)}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        ) : (
          <Text style={styles.noSlots}>No available slots for this date.</Text>
        )}
      </ScrollView>

      <View style={styles.footer}>
        <TouchableOpacity
          style={[styles.bookBtn, (!selectedSlot || booking) && styles.bookBtnDisabled]}
          onPress={handleBook}
          disabled={!selectedSlot || booking}
        >
          {booking ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <Text style={styles.bookBtnText}>Confirm Booking</Text>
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
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 60,
    paddingBottom: 16,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  backBtn: {
    padding: 4,
  },
  title: {
    fontSize: 20,
    fontWeight: '800',
    color: '#0F172A',
  },
  coachHeader: {
    padding: 24,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
    marginBottom: 24,
  },
  coachName: {
    fontSize: 22,
    fontWeight: '800',
    color: '#0F172A',
  },
  coachSport: {
    fontSize: 15,
    color: '#64748B',
    marginTop: 4,
    marginBottom: 12,
  },
  price: {
    fontSize: 24,
    fontWeight: '800',
    color: '#16A34A',
  },
  priceSub: {
    fontSize: 14,
    color: '#64748B',
    fontWeight: '500',
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#0F172A',
    marginBottom: 16,
    paddingHorizontal: 20,
  },
  datesRow: {
    paddingHorizontal: 20,
    paddingBottom: 24,
  },
  dateCard: {
    width: 64,
    height: 80,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  dateCardActive: {
    backgroundColor: '#16A34A',
    borderColor: '#16A34A',
  },
  dayName: {
    fontSize: 13,
    color: '#64748B',
    marginBottom: 4,
    fontWeight: '600',
  },
  dayNum: {
    fontSize: 18,
    color: '#0F172A',
    fontWeight: '800',
  },
  dateTextActive: {
    color: '#FFFFFF',
  },
  loader: {
    marginTop: 20,
  },
  slotsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingHorizontal: 16,
  },
  slotCard: {
    width: '30%',
    margin: '1.6%',
    backgroundColor: '#FFFFFF',
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  slotCardActive: {
    backgroundColor: '#ECFDF5',
    borderColor: '#16A34A',
  },
  slotTime: {
    fontSize: 16,
    color: '#334155',
    fontWeight: '600',
  },
  slotTextActive: {
    color: '#16A34A',
  },
  noSlots: {
    fontSize: 15,
    color: '#64748B',
    paddingHorizontal: 20,
    fontStyle: 'italic',
  },
  footer: {
    padding: 20,
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
    paddingBottom: 40,
  },
  bookBtn: {
    backgroundColor: '#16A34A',
    paddingVertical: 16,
    borderRadius: 16,
    alignItems: 'center',
  },
  bookBtnDisabled: {
    opacity: 0.5,
  },
  bookBtnText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
  },
});
