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
  Modal,
  TextInput,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { useTheme } from '@/constants/theme';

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

function getBookingEndDate(booking: VenueBooking): Date | null {
  const slot = (booking as any).slot;

  if (slot?.date && slot?.end_time) {
    const endDate = new Date(`${slot.date}T${slot.end_time}`);
    if (!Number.isNaN(endDate.getTime())) {
      return endDate;
    }
  }

  if (booking.starts_at) {
    const startDate = new Date(booking.starts_at);
    if (!Number.isNaN(startDate.getTime())) {
      const durationMinutes = Number(booking.duration_minutes || 0);
      return durationMinutes > 0
        ? new Date(startDate.getTime() + durationMinutes * 60 * 1000)
        : startDate;
    }
  }

  return null;
}

function isUpcoming(booking: VenueBooking): boolean {
  const endDate = getBookingEndDate(booking);
  if (!endDate) return false;
  return endDate.getTime() > Date.now();
}

type BookingCardProps = {
  booking: VenueBooking;
  onCancel: (id: string) => void;
};

function CalendarIcon() {
  const now = new Date();
  const month = now.toLocaleString('en-US', { month: 'long' });
  const day = now.getDate();
  const { theme, isDark } = useTheme();
  const calStyles = getCalStyles(theme, isDark);
  return (
    <View style={calStyles.wrapper}>
      <View style={calStyles.header}>
        <Text style={calStyles.month}>{month}</Text>
      </View>
      <View style={calStyles.body}>
        <Text style={calStyles.day}>{day}</Text>
      </View>
    </View>
  );
}

const getCalStyles = (theme: any, isDark: boolean) => StyleSheet.create({
  wrapper: {
    width: 72, height: 72, borderRadius: 14, overflow: 'hidden',
    borderWidth: 1.5, borderColor: theme.border, marginBottom: 12,
    elevation: 3, shadowColor: theme.shadow, shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.12, shadowRadius: 4,
  },
  header: {
    backgroundColor: theme.danger, alignItems: 'center',
    paddingVertical: 5,
  },
  month: { color: '#FFFFFF', fontSize: 12, fontWeight: '800', letterSpacing: 0.5 },
  body: {
    flex: 1, backgroundColor: theme.card, alignItems: 'center', justifyContent: 'center',
  },
  day: { fontSize: 28, fontWeight: '900', color: theme.text },
});

function BookingCard({ booking, onCancel }: BookingCardProps) {
  const venue = (booking as any).venue;
  const photo = venue?.photos?.[0];
  const upcoming = isUpcoming(booking);
  const { theme, isDark } = useTheme();
  const styles = getStyles(theme, isDark);

  const statusColor: Record<string, string> = {
    confirmed: theme.success,
    pending: theme.warning,
    cancelled: theme.danger,
    completed: theme.primary,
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
        <View style={[styles.statusBadge, { backgroundColor: statusColor[booking.status] || theme.mutedText }]}>
          <Text style={styles.statusText}>{booking.status.toUpperCase()}</Text>
        </View>
      </View>

      <View style={styles.cardBody}>
        <Text style={styles.venueName} numberOfLines={1}>
          {venue?.name || 'Unknown Venue'}
        </Text>

        <View style={styles.infoRow}>
          <Ionicons name="calendar-outline" size={13} color={theme.mutedText} />
          <Text style={styles.infoText}>{formatDateTime(booking)}</Text>
        </View>

        {venue?.address && (
          <View style={styles.infoRow}>
            <Ionicons name="location-outline" size={13} color={theme.mutedText} />
            <Text style={styles.infoText} numberOfLines={1}>{venue.address}</Text>
          </View>
        )}

        <View style={styles.infoRow}>
          <Ionicons name="cash-outline" size={13} color={theme.mutedText} />
          <Text style={styles.infoText}>
            Rs {Number(booking.total_price || 0).toLocaleString()} · {booking.payment_status || 'unpaid'}
          </Text>
        </View>

        {booking.status === 'cancelled' && (
          <View style={styles.cancelBanner}>
            <Ionicons name="information-circle-outline" size={14} color={theme.danger} style={{ marginTop: 2 }} />
            <View style={{ flex: 1 }}>
              <Text style={styles.cancelTitle}>Status: Cancelled</Text>
              <Text style={styles.cancelBy}>
                Cancelled by: {booking.cancelled_by === 'user' ? 'You' : booking.cancelled_by === 'host' ? 'Host' : 'Venue / Vendor'}
              </Text>
              <Text style={styles.cancelReason}>Reason: {booking.cancel_reason || 'No reason provided'}</Text>
            </View>
          </View>
        )}

        {/* Cancel button — only for upcoming confirmed bookings */}
        {upcoming && booking.status === 'confirmed' && (
          <TouchableOpacity
            style={styles.cancelBtn}
            onPress={() => onCancel(booking.id)}
          >
            <Ionicons name="close-circle-outline" size={15} color={theme.danger} />
            <Text style={styles.cancelBtnText}>Cancel Booking</Text>
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
}

export default function MyBookingsScreen() {
  const router = useRouter();
  const { theme, isDark } = useTheme();
  const styles = getStyles(theme, isDark);
  const [bookings, setBookings] = useState<VenueBooking[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [tab, setTab] = useState<'upcoming' | 'past'>('upcoming');
  const unsubRef = useRef<(() => void) | null>(null);

  const [cancelModalVisible, setCancelModalVisible] = useState(false);
  const [selectedBookingId, setSelectedBookingId] = useState<string | null>(null);
  const [cancelReasonText, setCancelReasonText] = useState('');
  const [submittingCancel, setSubmittingCancel] = useState(false);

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

  const handleCancelClick = (bookingId: string) => {
    setSelectedBookingId(bookingId);
    setCancelReasonText('');
    setCancelModalVisible(true);
  };

  const handleConfirmCancel = async () => {
    if (!selectedBookingId) return;
    const reason = cancelReasonText.trim();
    if (!reason) {
      Alert.alert('Reason Required', 'Please enter a valid cancellation reason.');
      return;
    }

    setSubmittingCancel(true);
    const result = await cancelBooking(selectedBookingId, reason, 'user');
    setSubmittingCancel(false);

    if (result.success) {
      setCancelModalVisible(false);
      setSelectedBookingId(null);
      setCancelReasonText('');
      load();
      Alert.alert('Booking Cancelled', 'Your venue booking has been successfully cancelled.');
    } else {
      Alert.alert('Cancellation Failed', result.error || 'Could not cancel booking.');
    }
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
          <ActivityIndicator size="large" color={theme.primary} />
          <Text style={styles.loadingText}>Loading bookings...</Text>
        </View>
      ) : (
        <FlatList
          data={filtered}
          keyExtractor={(b) => b.id}
          renderItem={({ item }) => (
            <BookingCard booking={item} onCancel={handleCancelClick} />
          )}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              colors={[theme.primary]}
              tintColor={theme.primary}
            />
          }
          ListEmptyComponent={
            <View style={styles.empty}>
              {tab === 'upcoming' ? (
                <CalendarIcon />
              ) : (
                <Text style={styles.emptyIcon}>🗓️</Text>
              )}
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

      <Modal
        animationType="slide"
        transparent={true}
        visible={cancelModalVisible}
        onRequestClose={() => setCancelModalVisible(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.modalOverlay}
        >
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Cancel Venue Booking</Text>
              <TouchableOpacity onPress={() => setCancelModalVisible(false)}>
                <Ionicons name="close" size={24} color={theme.mutedText} />
              </TouchableOpacity>
            </View>

            <Text style={styles.modalSubtitle}>
              Please provide a cancellation reason. A reason is required to process this cancellation.
            </Text>

            <TextInput
              style={styles.reasonInput}
              placeholder="e.g. Change of plans / Personal issue"
              placeholderTextColor={theme.placeholder}
              value={cancelReasonText}
              onChangeText={setCancelReasonText}
              multiline
              numberOfLines={3}
              maxLength={200}
            />

            <View style={styles.modalActions}>
              <TouchableOpacity
                style={styles.backBtn}
                onPress={() => setCancelModalVisible(false)}
                disabled={submittingCancel}
              >
                <Text style={styles.backBtnText}>Keep Booking</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.confirmCancelBtn,
                  (!cancelReasonText.trim() || submittingCancel) && styles.confirmCancelBtnDisabled
                ]}
                onPress={handleConfirmCancel}
                disabled={!cancelReasonText.trim() || submittingCancel}
              >
                {submittingCancel ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Text style={styles.confirmCancelBtnText}>Yes, Cancel</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}

const getStyles = (theme: any, isDark: boolean) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.background },

  header: {
    backgroundColor: theme.primary, paddingTop: 50, paddingBottom: 16,
    paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center',
    justifyContent: 'space-between',
  },
  headerTitle: { color: '#FFFFFF', fontSize: 18, fontWeight: '800' },

  tabRow: {
    flexDirection: 'row', backgroundColor: theme.card,
    borderBottomWidth: 1, borderBottomColor: theme.border,
  },
  tab: { flex: 1, paddingVertical: 12, alignItems: 'center' },
  tabActive: { borderBottomWidth: 3, borderBottomColor: theme.primary },
  tabText: { fontSize: 14, color: theme.mutedText, fontWeight: '600' },
  tabTextActive: { color: theme.primary },

  listContent: { padding: 16, paddingBottom: 40 },

  card: {
    backgroundColor: theme.card, borderRadius: 16, marginBottom: 14,
    overflow: 'hidden', borderWidth: 1, borderColor: theme.border,
    elevation: 2, shadowColor: theme.shadow, shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06, shadowRadius: 8,
  },
  cardPhoto: { height: 130, position: 'relative' },
  photo: { width: '100%', height: '100%' },
  photoPlaceholder: { flex: 1, backgroundColor: theme.chip, alignItems: 'center', justifyContent: 'center' },
  photoIcon: { fontSize: 36 },

  statusBadge: {
    position: 'absolute', bottom: 10, right: 10,
    paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8,
  },
  statusText: { color: '#FFFFFF', fontSize: 11, fontWeight: '800' },

  cardBody: { padding: 14 },
  venueName: { fontSize: 16, fontWeight: '800', color: theme.text, marginBottom: 8 },
  infoRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 7, marginBottom: 5 },
  infoText: { fontSize: 13, color: theme.mutedText, flex: 1 },

  cancelBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    marginTop: 10, paddingVertical: 8, paddingHorizontal: 12,
    borderRadius: 8, borderWidth: 1, borderColor: theme.danger + '44',
    backgroundColor: theme.danger + '11', alignSelf: 'flex-start',
  },
  cancelBtnText: { color: theme.danger, fontSize: 13, fontWeight: '700' },
  cancelBanner: {
    flexDirection: 'row', gap: 8, backgroundColor: theme.danger + '11',
    borderColor: theme.danger + '44', borderWidth: 1, borderRadius: 10,
    padding: 10, marginTop: 10,
  },
  cancelTitle: { fontSize: 13, fontWeight: '800', color: theme.danger, marginBottom: 2 },
  cancelBy: { fontSize: 12, fontWeight: '700', color: theme.danger, marginBottom: 2 },
  cancelReason: { fontSize: 12, color: theme.danger, fontWeight: '500' },

  loadingContainer: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 },
  loadingText: { color: theme.mutedText, fontSize: 14 },

  empty: { alignItems: 'center', paddingTop: 60, paddingHorizontal: 24 },
  emptyIcon: { fontSize: 52, marginBottom: 12 },
  emptyTitle: { fontSize: 17, fontWeight: '800', color: theme.text, marginBottom: 6 },
  emptySubtitle: { fontSize: 13, color: theme.mutedText, textAlign: 'center', lineHeight: 20 },
  browseBtn: {
    marginTop: 20, backgroundColor: theme.primary,
    paddingHorizontal: 24, paddingVertical: 12, borderRadius: 12,
  },
  browseBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 14 },

  modalOverlay: {
    flex: 1,
    backgroundColor: theme.overlay,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  modalContent: {
    backgroundColor: theme.card,
    borderRadius: 20,
    padding: 20,
    width: '100%',
    shadowColor: theme.shadow,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 10,
    elevation: 5,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: theme.text,
  },
  modalSubtitle: {
    fontSize: 14,
    color: theme.mutedText,
    marginBottom: 16,
    lineHeight: 20,
  },
  reasonInput: {
    borderWidth: 1,
    borderColor: theme.border,
    borderRadius: 12,
    padding: 12,
    fontSize: 14,
    color: theme.text,
    height: 100,
    textAlignVertical: 'top',
    backgroundColor: theme.input,
    marginBottom: 20,
  },
  modalActions: {
    flexDirection: 'row',
    gap: 12,
  },
  backBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: theme.border,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.card,
  },
  backBtnText: {
    color: theme.mutedText,
    fontSize: 14,
    fontWeight: '700',
  },
  confirmCancelBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: theme.danger,
    alignItems: 'center',
    justifyContent: 'center',
  },
  confirmCancelBtnDisabled: {
    backgroundColor: theme.danger + '88',
  },
  confirmCancelBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
});

