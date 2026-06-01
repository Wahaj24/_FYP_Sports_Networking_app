import React, { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  RefreshControl,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { supabase } from '@/utils/supabase';
import { getMyCoachBookings, cancelCoachBooking } from '@/services/coaches';
import { useTheme } from '@/constants/theme';
import { useToast } from '@/hooks/useToast';
import AppContainer from '@/components/ui/AppContainer';
import SectionHeader from '@/components/ui/SectionHeader';
import EmptyState from '@/components/ui/EmptyState';
import LoadingState from '@/components/ui/LoadingState';
import CoachBookingCard from '@/components/CoachBookingCard';
import type { CoachBooking } from '@/types/coaches';

export default function MyCoachBookingsScreen() {
  const router = useRouter();
  const { theme } = useTheme();
  const { showErrorToast, showToast } = useToast();

  const [bookings, setBookings] = useState<CoachBooking[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [processingId, setProcessingId] = useState('');

  const loadBookings = useCallback(async (isRefresh = false) => {
    if (isRefresh) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }

    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      setBookings([]);
      setLoading(false);
      setRefreshing(false);
      return;
    }

    const { data, error } = await getMyCoachBookings(user.id);
    if (error) {
      showErrorToast(error, 'Could not load your bookings.');
    }
    setBookings(data ?? []);
    setLoading(false);
    setRefreshing(false);
  }, [showErrorToast]);

  useEffect(() => {
    void loadBookings();
  }, [loadBookings]);

  const handleCancel = useCallback((bookingId: string) => {
    Alert.alert('Cancel Booking', 'Are you sure you want to cancel this session?', [
      { text: 'No', style: 'cancel' },
      {
        text: 'Yes, Cancel',
        style: 'destructive',
        onPress: async () => {
          setProcessingId(bookingId);
          const { error } = await cancelCoachBooking(bookingId);
          setProcessingId('');
          if (error) {
            showErrorToast(error, 'Could not cancel this session.');
            return;
          }
          showToast({ type: 'success', message: 'Booking cancelled' });
          void loadBookings(true);
        },
      },
    ]);
  }, [loadBookings, showErrorToast, showToast]);

  if (loading) {
    return <LoadingState />;
  }

  return (
    <AppContainer scrollable={false}>
      <View style={{ flex: 1 }}>
        <ScrollView
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void loadBookings(true)} tintColor={theme.primary} />}
          contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 120, paddingTop: 20 }}
          showsVerticalScrollIndicator={false}
        >
          <TouchableOpacity onPress={() => router.back()} style={[styles.backButton, { borderColor: theme.border, backgroundColor: theme.card }]}>
            <Ionicons name="arrow-back" size={22} color={theme.text} />
          </TouchableOpacity>

          <SectionHeader
            title="My Coach Bookings"
            subtitle="Track upcoming sessions, demo requests, and completed coaching plans"
            style={{ marginTop: 16 }}
          />

          {bookings.length > 0 ? (
            bookings.map((booking) => (
              <CoachBookingCard
                key={booking.id}
                booking={booking}
                actionLabel={booking.booking_status === 'cancelled' ? undefined : 'Cancel Session'}
                onActionPress={booking.booking_status === 'cancelled' ? undefined : () => handleCancel(booking.id)}
                actionLoading={processingId === booking.id}
              />
            ))
          ) : (
            <EmptyState
              iconName="calendar-outline"
              title="No coaching sessions yet"
              description="Your upcoming bookings and demo requests will appear here."
              actionLabel="Find Coaches"
              onActionPress={() => router.push('/coaches' as any)}
              style={{ marginTop: 40 }}
            />
          )}
        </ScrollView>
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
});
