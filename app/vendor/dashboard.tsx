import { useEffect, useMemo, useState } from "react";
import { useRouter } from "expo-router";
import { ActivityIndicator, FlatList, RefreshControl, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import BookingCard from "@/components/BookingCard";
import { getVendorBookings, getVendorVenues, type Venue, type VenueBooking } from "@/services/venues";

export default function VendorDashboardPage() {
  const router = useRouter();
  const [venues, setVenues] = useState<Venue[]>([]);
  const [bookings, setBookings] = useState<VenueBooking[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadVendorData = async () => {
    try {
      setError(null);
      setLoading(true);
      const [venuesData, bookingsData] = await Promise.all([getVendorVenues(), getVendorBookings()]);
      setVenues(venuesData || []);
      setBookings(bookingsData || []);
    } catch (err: any) {
      setError(err?.message || "Unable to load vendor dashboard");
      setVenues([]);
      setBookings([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadVendorData();
  }, []);

  const refresh = async () => {
    setRefreshing(true);
    await loadVendorData();
    setRefreshing(false);
  };

  const todaysBookings = useMemo(() => {
    const today = new Date().toISOString().slice(0, 10);
    return bookings.filter((booking) => booking.booking_date?.startsWith(today));
  }, [bookings]);

  const upcomingBookings = useMemo(() => {
    const today = new Date().toISOString().slice(0, 10);
    return bookings.filter((booking) => booking.booking_date && booking.booking_date > today);
  }, [bookings]);

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color="#16A34A" size="large" />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.topBar}>
        <Text style={styles.pageTitle}>Vendor Dashboard</Text>
        <TouchableOpacity style={styles.manageButton} onPress={() => router.push("/vendor/manage-slots" as any)}>
          <Text style={styles.manageText}>Manage Slots</Text>
        </TouchableOpacity>
      </View>

      {error ? <Text style={styles.errorText}>{error}</Text> : null}

      <Text style={styles.sectionTitle}>Venues</Text>
      <View style={styles.tagRow}>
        {venues.slice(0, 3).map((venue) => (
          <View key={venue.id} style={styles.venueTag}>
            <Text style={styles.venueTagText}>{venue.name}</Text>
          </View>
        ))}
        {venues.length > 3 && (
          <View style={styles.venueTag}> 
            <Text style={styles.venueTagText}>+{venues.length - 3}</Text>
          </View>
        )}
      </View>

      <Text style={styles.sectionTitle}>Today's Bookings</Text>
      {todaysBookings.length === 0 ? (
        <Text style={styles.emptyNotice}>No bookings scheduled for today.</Text>
      ) : (
        <FlatList
          data={todaysBookings}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => <BookingCard booking={item} showUser />}
          scrollEnabled={false}
        />
      )}

      <Text style={styles.sectionTitle}>Upcoming Bookings</Text>
      <FlatList
        data={upcomingBookings}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => <BookingCard booking={item} showUser />}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} colors={['#16A34A']} />}
        ListEmptyComponent={
          <Text style={styles.emptyNotice}>No upcoming bookings yet.</Text>
        }
        contentContainerStyle={styles.listContent}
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
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  pageTitle: {
    fontSize: 24,
    fontWeight: '800',
    color: '#0F172A',
  },
  manageButton: {
    backgroundColor: '#16A34A',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 14,
  },
  manageText: {
    color: '#FFFFFF',
    fontWeight: '800',
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0F172A',
    marginTop: 18,
    marginBottom: 10,
  },
  tagRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  venueTag: {
    borderRadius: 14,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    paddingHorizontal: 10,
    paddingVertical: 8,
    marginBottom: 8,
  },
  venueTagText: {
    color: '#0F172A',
    fontSize: 12,
    fontWeight: '700',
  },
  emptyNotice: {
    color: '#64748B',
    fontSize: 13,
    marginBottom: 10,
  },
  listContent: {
    paddingBottom: 24,
  },
  errorText: {
    color: '#B91C1C',
    marginBottom: 10,
  },
  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
  },
});
