import { cancelBooking, getMyBookings, subscribeToMyBookings, type VenueBooking } from '@/services/venues';
import { supabase } from '@/utils/supabase';
import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  RefreshControl,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';

function formatDateTime(booking: VenueBooking): string {
  const slot = (booking as any).slot;
  if (slot?.date && slot?.start_time && slot?.end_time) {
    const d = new Date(slot.date + 'T00:00:00');
    const dateStr = d.toLocaleDateString('en-PK', { weekday: 'short', day: 'numeric', month: 'short' });
    const start = formatTime(slot.start_time);
    const end = formatTime(slot.end_time);
    return `${dateStr} · ${start} – ${end}`;
  }
  if (booking.starts_at) {
    return new Date(booking.starts_at).toLocaleString('en-PK', {
      weekday: 'short', day: 'numeric', month: 'short',
      hour: '2-digit', minute: '2-digit',
    });
  }
  return 'Date unknown';
}

function formatTime(timeStr: string): string {
  const [h, m] = timeStr.split(':').map(Number);
  return `${h % 12 || 12}:${m.toString().padStart(2, '0')} ${h >= 12 ? 'PM' : 'AM'}`;
}

function isUpcoming(booking: VenueBooking): boolean {
  const slot = (booking as any).slot;
  const dateStr = slot?.date || booking.starts_at?.split('T')[0];
  if (!dateStr) return false;
  return new Date(dateStr + 'T23:59:59') >= new Date();
}

type BookingCardProps = {
  booking: VenueBooking;
  onCancel: (id: string) => void;
};

function BookingCard({ booking, onCancel }: BookingCardProps) {
  const venue = (booking as any).venue;
  const photo = venue?.photos?.[0];
  const upcoming = isUpcoming(booking);

  const statusColor: Record<string, string> = {
    confirmed: '#16A34A',
    pending: '#D97706',
    cancelled: '#EF4444',
    completed: '#6366F1',
  };

  return (
    <View style={styles.card}>
      {/* Photo strip */}
      <View style={styles.cardPhoto}>
        {photo ? (
          <Image source={{ uri: photo }} style={styles.photo} contentFit="cover" transition={200} />
        ) : (
          <View style={styles.photoPlaceholder}>
            <Text style={styles.photoIcon}>🏟️</Text>
          </View>
        )}
        <View style={[styles.statusBadge, { backgroundColor: statusColor[booking.status] || '#64748B' }]}>
          <Text style={styles.statusText}>{booking.status.toUpperCase()}</Text>
        </View>
      </View>

      <View style={styles.cardBody}>
        <Text style={styles.venueName} numberOfLines={1}>
          {venue?.name || 'Unknown Venue'}
        </Text>

        <View style={styles.infoRow}>
          <Ionicons name="calendar-outline" size={13} color="#64748B" />
          <Text style={styles.infoText}>{formatDateTime(booking)}</Text>
        </View>

        {venue?.address && (
          <View style={styles.infoRow}>
            <Ionicons name="location-outline" size={13} color="#64748B" />
            <Text style={styles.infoText} numberOfLines={1}>{venue.address}</Text>
          </View>
        )}

        <View style={styles.infoRow}>
          <Ionicons name="cash-outline" size={13} color="#64748B" />
          <Text style={styles.infoText}>
            Rs {Number(booking.total_price || 0).toLocaleString()} · {booking.payment_status || 'unpaid'}
          </Text>
        </View>

        {/* Cancel button — only for upcoming confirmed bookings */}
        {upcoming && booking.status === 'confirmed' && (
          <TouchableOpacity
            style={styles.cancelBtn}
            onPress={() => onCancel(booking.id)}
          >
            <Ionicons name="close-circle-outline" size={15} color="#EF4444" />
            <Text style={styles.cancelBtnText}>Cancel Booking</Text>
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
}

export default function MyBookingsScreen() {
  const router = useRouter();
  const [bookings, setBookings] = useState<VenueBooking[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [tab, setTab] = useState<'upcoming' | 'past'>('upcoming');
  const unsubRef = useRef<(() => void) | null>(null);

  const load = async () => {
    const data = await getMyBookings();
    setBookings(data);
    setLoading(false);
  };

  useEffect(() => {
    let isMounted = true;
    load();

    // Realtime subscription
    supabase.auth.getUser().then(({ data: { user } }) => {
      if (!user || !isMounted) return;
      unsubRef.current = subscribeToMyBookings(user.id, () => { load(); });
    });

    return () => { 
      isMounted = false;
      unsubRef.current?.(); 
    };
  }, []);

  const onRefresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  const handleCancel = (bookingId: string) => {
    Alert.alert(
      'Cancel Booking',
      'Are you sure you want to cancel this booking? The slot will be freed up.',
      [
        { text: 'Keep Booking', style: 'cancel' },
        {
          text: 'Yes, Cancel',
          style: 'destructive',
          onPress: async () => {
            const result = await cancelBooking(bookingId);
            if (result.success) {
              load();
              Alert.alert('Cancelled', 'Your booking has been cancelled.');
            } else {
              Alert.alert('Error', result.error || 'Could not cancel booking.');
            }
          },
        },
      ]
    );
  };

  const filtered = bookings.filter((b) =>
    tab === 'upcoming' ? isUpcoming(b) && b.status !== 'cancelled' : !isUpcoming(b) || b.status === 'cancelled'
  );

  return (
    <View style={styles.screen}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()}>
          <Ionicons name="arrow-back" size={22} color="#FFFFFF" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>My Bookings</Text>
        <View style={{ width: 22 }} />
      </View>

      {/* Tabs */}
      <View style={styles.tabRow}>
        <TouchableOpacity
          style={[styles.tab, tab === 'upcoming' && styles.tabActive]}
          onPress={() => setTab('upcoming')}
        >
          <Text style={[styles.tabText, tab === 'upcoming' && styles.tabTextActive]}>
            Upcoming
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.tab, tab === 'past' && styles.tabActive]}
          onPress={() => setTab('past')}
        >
          <Text style={[styles.tabText, tab === 'past' && styles.tabTextActive]}>
            Past & Cancelled
          </Text>
        </TouchableOpacity>
      </View>

      {loading ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#16A34A" />
          <Text style={styles.loadingText}>Loading bookings...</Text>
        </View>
      ) : (
        <FlatList
          data={filtered}
          keyExtractor={(b) => b.id}
          renderItem={({ item }) => (
            <BookingCard booking={item} onCancel={handleCancel} />
          )}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={['#16A34A']} />
          }
          ListEmptyComponent={
            <View style={styles.empty}>
              <Text style={styles.emptyIcon}>{tab === 'upcoming' ? '📅' : '🗓️'}</Text>
              <Text style={styles.emptyTitle}>
                {tab === 'upcoming' ? 'No upcoming bookings' : 'No past bookings'}
              </Text>
              <Text style={styles.emptySubtitle}>
                {tab === 'upcoming' ? 'Browse venues and book a slot!' : 'Your booking history will appear here.'}
              </Text>
              {tab === 'upcoming' && (
                <TouchableOpacity
                  style={styles.browseBtn}
                  onPress={() => router.push('/venues' as any)}
                >
                  <Text style={styles.browseBtnText}>Browse Venues</Text>
                </TouchableOpacity>
              )}
            </View>
          }
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#F0FDF4' },

  header: {
    backgroundColor: '#16A34A', paddingTop: 50, paddingBottom: 16,
    paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center',
    justifyContent: 'space-between',
  },
  headerTitle: { color: '#FFFFFF', fontSize: 18, fontWeight: '800' },

  tabRow: {
    flexDirection: 'row', backgroundColor: '#FFFFFF',
    borderBottomWidth: 1, borderBottomColor: '#E5E7EB',
  },
  tab: { flex: 1, paddingVertical: 12, alignItems: 'center' },
  tabActive: { borderBottomWidth: 3, borderBottomColor: '#16A34A' },
  tabText: { fontSize: 14, color: '#64748B', fontWeight: '600' },
  tabTextActive: { color: '#16A34A' },

  listContent: { padding: 16, paddingBottom: 40 },

  card: {
    backgroundColor: '#FFFFFF', borderRadius: 16, marginBottom: 14,
    overflow: 'hidden', borderWidth: 1, borderColor: '#E2E8F0',
    elevation: 2, shadowColor: '#000', shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06, shadowRadius: 8,
  },
  cardPhoto: { height: 130, position: 'relative' },
  photo: { width: '100%', height: '100%' },
  photoPlaceholder: { flex: 1, backgroundColor: '#DCFCE7', alignItems: 'center', justifyContent: 'center' },
  photoIcon: { fontSize: 36 },

  statusBadge: {
    position: 'absolute', bottom: 10, right: 10,
    paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8,
  },
  statusText: { color: '#FFFFFF', fontSize: 11, fontWeight: '800' },

  cardBody: { padding: 14 },
  venueName: { fontSize: 16, fontWeight: '800', color: '#0F172A', marginBottom: 8 },
  infoRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 7, marginBottom: 5 },
  infoText: { fontSize: 13, color: '#64748B', flex: 1 },

  cancelBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    marginTop: 10, paddingVertical: 8, paddingHorizontal: 12,
    borderRadius: 8, borderWidth: 1, borderColor: '#FECACA',
    backgroundColor: '#FEF2F2', alignSelf: 'flex-start',
  },
  cancelBtnText: { color: '#EF4444', fontSize: 13, fontWeight: '700' },

  loadingContainer: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 },
  loadingText: { color: '#64748B', fontSize: 14 },

  empty: { alignItems: 'center', paddingTop: 60, paddingHorizontal: 24 },
  emptyIcon: { fontSize: 52, marginBottom: 12 },
  emptyTitle: { fontSize: 17, fontWeight: '800', color: '#0F172A', marginBottom: 6 },
  emptySubtitle: { fontSize: 13, color: '#64748B', textAlign: 'center', lineHeight: 20 },
  browseBtn: {
    marginTop: 20, backgroundColor: '#16A34A',
    paddingHorizontal: 24, paddingVertical: 12, borderRadius: 12,
  },
  browseBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 14 },
});
