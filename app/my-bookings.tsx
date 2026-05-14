import { useEffect, useState } from "react";
import { ActivityIndicator, FlatList, RefreshControl, StyleSheet, Text, View } from "react-native";
import BookingCard from "@/components/BookingCard";
import { cancelVenueBooking, getUserBookings, type VenueBooking } from "@/services/venues";

export default function MyBookingsPage() {
  const [bookings, setBookings] = useState<VenueBooking[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadBookings = async () => {
    try {
      setError(null);
      setLoading(true);
      const { data, error } = await getUserBookings();
      if (error) {
        setError(error.message);
        setBookings([]);
      } else {
        setBookings(data || []);
      }
    } catch (err: any) {
      setError(err?.message || "Failed to load bookings");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadBookings();
  }, []);

  const refresh = async () => {
    setRefreshing(true);
    await loadBookings();
    setRefreshing(false);
  };

  const handleCancel = async (booking: VenueBooking) => {
    if (!booking.id || !booking.slot_id) return;
    try {
      const { error } = await cancelVenueBooking(booking.id, booking.slot_id);
      if (error) {
        setError(error.message);
        return;
      }
      await loadBookings();
    } catch (err: any) {
      setError(err?.message || "Unable to cancel booking");
    }
  };

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color="#16A34A" size="large" />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <Text style={styles.pageTitle}>My Bookings</Text>
      {error ? <Text style={styles.errorText}>{error}</Text> : null}
      <FlatList
        data={bookings}
        keyExtractor={(item) => item.id}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} colors={['#16A34A']} />}
        contentContainerStyle={bookings.length === 0 ? styles.emptyContainer : styles.listContent}
        ListEmptyComponent={
          <View style={styles.emptyState}>
            <Text style={styles.emptyTitle}>No bookings yet</Text>
            <Text style={styles.emptySubtitle}>Book a venue to see your reservations here.</Text>
          </View>
        }
        renderItem={({ item }) => (
          <BookingCard
            booking={item}
            onCancel={item.booking_status === 'pending' || item.booking_status === 'confirmed' ? () => handleCancel(item) : undefined}
            disabled={item.booking_status !== 'pending' && item.booking_status !== 'confirmed'}
          />
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F8FAFC',
    padding: 16,
  },
  pageTitle: {
    fontSize: 24,
    fontWeight: '800',
    color: '#0F172A',
    marginBottom: 12,
  },
  errorText: {
    color: '#B91C1C',
    marginBottom: 12,
    fontSize: 13,
  },
  listContent: {
    paddingBottom: 24,
  },
  emptyContainer: {
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  emptyState: {
    alignItems: 'center',
    marginTop: 80,
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#0F172A',
  },
  emptySubtitle: {
    color: '#64748B',
    marginTop: 8,
    fontSize: 13,
    textAlign: 'center',
    maxWidth: 260,
  },
  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
  },
});
