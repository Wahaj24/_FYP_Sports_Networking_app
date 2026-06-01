import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { getCoachAvailability, getCoachById, bookCoachSession } from '@/services/coaches';
import { formatYMD } from '@/utils/dates';
import { useTheme } from '@/constants/theme';
import { useToast } from '@/hooks/useToast';
import AppContainer from '@/components/ui/AppContainer';
import EmptyState from '@/components/ui/EmptyState';
import LoadingState from '@/components/ui/LoadingState';
import SectionHeader from '@/components/ui/SectionHeader';
import PrimaryButton from '@/components/ui/PrimaryButton';
import CoachAvailabilityPicker from '@/components/CoachAvailabilityPicker';

export default function CoachBookingScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { theme, typography } = useTheme();
  const { showToast, showErrorToast } = useToast();

  const [coach, setCoach] = useState<any>(null);
  const [slots, setSlots] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [booking, setBooking] = useState(false);
  const [selectedSlotId, setSelectedSlotId] = useState<string | null>(null);

  const dates = useMemo(() => {
    return Array.from({ length: 7 }).map((_, index) => {
      const date = new Date();
      date.setDate(date.getDate() + index);
      return formatYMD(date);
    });
  }, []);

  const [selectedDate, setSelectedDate] = useState(dates[0]);

  const loadData = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    const [coachResult, availabilityResult] = await Promise.all([
      getCoachById(id),
      getCoachAvailability(id, selectedDate),
    ]);

    setCoach(coachResult.data);
    setSlots(availabilityResult.data ?? []);
    setLoading(false);
  }, [id, selectedDate]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const selectedSlot = slots.find((slot) => slot.id === selectedSlotId) ?? null;

  const handleBook = useCallback(async () => {
    if (!coach || !selectedSlot) return;

    setBooking(true);
    const { data, error } = await bookCoachSession({
      coachId: coach.id,
      slotId: selectedSlot.id,
      venueId: coach.main_venue_id,
    });
    setBooking(false);

    if (error) {
      showErrorToast(error, 'Could not book this session.');
      return;
    }

    if (data?.is_demo) {
      showToast({ type: 'success', message: 'Coach booking request saved for demo' });
    } else {
      showToast({ type: 'success', message: 'Your session has been booked!' });
    }

    router.replace('/my-coach-bookings' as any);
  }, [coach, router, selectedSlot, showErrorToast, showToast]);

  if (loading) {
    return <LoadingState />;
  }

  if (!coach) {
    return (
      <AppContainer>
        <EmptyState
          iconName="calendar-outline"
          title="Booking unavailable"
          description="We could not load this coach booking flow right now."
          actionLabel="Browse Coaches"
          onActionPress={() => router.replace('/coaches' as any)}
        />
      </AppContainer>
    );
  }

  const coachName = coach.profiles?.full_name || coach.full_name;

  return (
    <AppContainer scrollable={false}>
      <View style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 140, paddingTop: 20 }}>
          <TouchableOpacity onPress={() => router.back()} style={[styles.backButton, { borderColor: theme.border, backgroundColor: theme.card }]}>
            <Ionicons name="arrow-back" size={22} color={theme.text} />
          </TouchableOpacity>

          <View style={[styles.summaryCard, { backgroundColor: theme.card, borderColor: theme.border, marginTop: 16 }]}>
            <Text style={[typography.headingLG, { color: theme.text }]}>{coachName}</Text>
            <Text style={[typography.bodyMD, { color: theme.mutedText, marginTop: 6 }]}>
              {coach.sport} coach · Rs. {coach.price_per_session}/session
            </Text>
            <View style={styles.summaryRow}>
              <View style={styles.summaryPill}>
                <Ionicons name="star" size={14} color={theme.warning} />
                <Text style={[typography.chip, { color: theme.text, marginLeft: 6 }]}>
                  {coach.rating > 0 ? coach.rating.toFixed(1) : 'New'}
                </Text>
              </View>
              <View style={styles.summaryPill}>
                <Ionicons name="location-outline" size={14} color={theme.primary} />
                <Text style={[typography.chip, { color: theme.text, marginLeft: 6 }]}>
                  {coach.main_venue?.name || coach.city}
                </Text>
              </View>
            </View>
          </View>

          <View style={[styles.sectionCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
            <SectionHeader title="Select Date" subtitle="Choose the day for your session" />
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              {dates.map((date) => {
                const isSelected = selectedDate === date;
                const dateObj = new Date(date);
                return (
                  <TouchableOpacity
                    key={date}
                    onPress={() => {
                      setSelectedDate(date);
                      setSelectedSlotId(null);
                    }}
                    style={[
                      styles.dateCard,
                      {
                        backgroundColor: isSelected ? theme.primary : theme.background,
                        borderColor: isSelected ? theme.primary : theme.border,
                      },
                    ]}
                  >
                    <Text style={[typography.caption, { color: isSelected ? '#FFFFFF' : theme.mutedText }]}>
                      {dateObj.toLocaleDateString('en-US', { weekday: 'short' })}
                    </Text>
                    <Text style={[typography.headingMD, { color: isSelected ? '#FFFFFF' : theme.text, marginTop: 6 }]}>
                      {dateObj.getDate()}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </View>

          <View style={[styles.sectionCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
            <SectionHeader title="Available Slots" subtitle="Tap a session time to continue" />
            {slots.length > 0 ? (
              <CoachAvailabilityPicker
                slots={slots}
                selectedSlotId={selectedSlotId}
                onSelectSlot={setSelectedSlotId}
              />
            ) : (
              <Text style={[typography.bodyMD, { color: theme.mutedText }]}>
                Demo slots will appear here once availability is refreshed.
              </Text>
            )}
          </View>

          <View style={[styles.sectionCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
            <SectionHeader title="Booking Summary" subtitle="Review before confirming" />
            {selectedSlot ? (
              <>
                <View style={styles.detailRow}>
                  <Ionicons name="calendar-outline" size={16} color={theme.primary} />
                  <Text style={[typography.bodyMD, { color: theme.text, marginLeft: 10 }]}>
                    {new Date(selectedDate).toLocaleDateString()}
                  </Text>
                </View>
                <View style={styles.detailRow}>
                  <Ionicons name="time-outline" size={16} color={theme.secondary} />
                  <Text style={[typography.bodyMD, { color: theme.text, marginLeft: 10 }]}>
                    {selectedSlot.start_time.slice(0, 5)} - {selectedSlot.end_time.slice(0, 5)}
                  </Text>
                </View>
                <View style={styles.detailRow}>
                  <Ionicons name="cash-outline" size={16} color={theme.warning} />
                  <Text style={[typography.bodyMD, { color: theme.text, marginLeft: 10 }]}>
                    Rs. {coach.price_per_session}
                  </Text>
                </View>
              </>
            ) : (
              <EmptyState
                iconName="time-outline"
                title="Choose a slot"
                description="Pick an available time above to build your booking summary."
                style={{ paddingHorizontal: 0, paddingVertical: 10 }}
              />
            )}
          </View>
        </ScrollView>

        <View style={[styles.footer, { backgroundColor: theme.card, borderTopColor: theme.border }]}>
          <PrimaryButton
            title={booking ? 'Saving...' : 'Confirm Booking'}
            onPress={() => void handleBook()}
            loading={booking}
            disabled={!selectedSlot}
            iconName="checkmark-circle"
          />
        </View>
      </View>
    </AppContainer>
  );
}

const styles = StyleSheet.create({
  backButton: {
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
    padding: 20,
  },
  summaryRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginTop: 14,
  },
  summaryPill: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  sectionCard: {
    borderWidth: 1,
    borderRadius: 22,
    padding: 18,
    marginTop: 16,
  },
  dateCard: {
    width: 72,
    borderRadius: 18,
    borderWidth: 1,
    paddingVertical: 14,
    alignItems: 'center',
    marginRight: 10,
  },
  detailRow: {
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
