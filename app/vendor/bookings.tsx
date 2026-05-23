import { cancelBooking } from '@/services/venues';
import { getVendorBookings } from '@/services/vendorService';
import type { VenueBooking } from '@/services/venues';
import { supabase } from '@/utils/supabase';
import { todayYMD } from '@/utils/dates';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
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

type Filter = 'all' | 'today' | 'confirmed' | 'cancelled';

function formatSlotTime(booking: VenueBooking): string {
  const slot = (booking as any).slot;
  if (slot?.date && slot?.start_time) {
    const d = new Date(slot.date + 'T00:00:00');
    const dateStr = d.toLocaleDateString('en-PK', { weekday: 'short', day: 'numeric', month: 'short' });
    const [h, m] = slot.start_time.split(':').map(Number);
    const t = `${h % 12 || 12}:${m.toString().padStart(2, '0')} ${h >= 12 ? 'PM' : 'AM'}`;
    return `${dateStr} · ${t}`;
  }
  if (booking.starts_at) {
    return new Date(booking.starts_at).toLocaleString('en-PK', {
      weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit',
    });
  }
  return 'Unknown date';
}

function toYMD(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function isToday(booking: VenueBooking): boolean {
  const slot = (booking as any).slot;
  const dateStr = slot?.date || (booking.starts_at ? toYMD(booking.starts_at) : null);
  if (!dateStr) return false;
  return dateStr === todayYMD();
}

const statusColors: Record<string, string> = {
  confirmed: '#16A34A',
  pending: '#D97706',
  cancelled: '#EF4444',
  completed: '#6366F1',
};

export default function VendorBookings() {
  const router = useRouter();
  const [bookings, setBookings] = useState<VenueBooking[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [filter, setFilter] = useState<Filter>('all');

  // ── Vendor-only guard ──
  useEffect(() => {
    supabase.auth.getUser().then(({ data: { user } }) => {
      if (!user) { router.replace('/'); return; }
      supabase
        .from('profiles')
        .select('role')
        .eq('id', user.id)
        .single()
        .then(({ data: profile }) => {
          if (!profile || profile.role !== 'vendor') {
            console.warn('[VendorBookings] Access denied — not a vendor');
            router.replace('/(tabs)/home' as any);
          }
        });
    });
  }, []);

  const load = async () => {
    try {
      setLoading(true);
      const { data: { user }, error: userError } = await supabase.auth.getUser();
      if (userError || !user) return;
      const data = await getVendorBookings(user.id);
      setBookings(data || []);
    } catch (err) {
      console.error("[VendorBookings] Load error:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);
  const onRefresh = async () => { setRefreshing(true); await load(); setRefreshing(false); };

  const [cancelModalVisible, setCancelModalVisible] = useState(false);
  const [selectedBookingId, setSelectedBookingId] = useState<string | null>(null);
  const [cancelReasonText, setCancelReasonText] = useState('');
  const [submittingCancel, setSubmittingCancel] = useState(false);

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
    const result = await cancelBooking(selectedBookingId, reason, 'vendor');
    setSubmittingCancel(false);

    if (result.success) {
      setCancelModalVisible(false);
      setSelectedBookingId(null);
      setCancelReasonText('');
      load();
      Alert.alert('Booking Cancelled', 'The venue booking has been successfully cancelled.');
    } else {
      Alert.alert('Cancellation Failed', result.error || 'Could not cancel booking.');
    }
  };

  const filtered = bookings.filter((b) => {
    if (filter === 'today') return isToday(b) && b.status !== 'cancelled';
    if (filter === 'confirmed') return b.status === 'confirmed';
    if (filter === 'cancelled') return b.status === 'cancelled';
    return true;
  });

  const FILTERS: { key: Filter; label: string }[] = [
    { key: 'all', label: 'All' },
    { key: 'today', label: 'Today' },
    { key: 'confirmed', label: 'Confirmed' },
    { key: 'cancelled', label: 'Cancelled' },
  ];

  return (
    <View style={styles.screen}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()}>
          <Ionicons name="arrow-back" size={22} color="#FFFFFF" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>All Bookings</Text>
        <View style={{ width: 22 }} />
      </View>

      {/* Filter chips */}
      <View style={styles.filterRow}>
        {FILTERS.map((f) => (
          <TouchableOpacity
            key={f.key}
            style={[styles.filterChip, filter === f.key && styles.filterChipActive]}
            onPress={() => setFilter(f.key)}
          >
            <Text style={[styles.filterChipText, filter === f.key && styles.filterChipTextActive]}>
              {f.label}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {loading ? (
        <View style={styles.loadingBox}>
          <ActivityIndicator size="large" color="#16A34A" />
          <Text style={styles.loadingText}>Loading bookings...</Text>
        </View>
      ) : (
        <FlatList
          data={filtered}
          keyExtractor={(b) => b.id}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={['#16A34A']} />}
          renderItem={({ item }) => {
            const venue = (item as any).venue;
            const user = (item as any).user;
            return (
              <View style={styles.card}>
                <View style={styles.cardTop}>
                  <View style={styles.cardLeft}>
                    <Text style={styles.venueName} numberOfLines={1}>{venue?.name || 'Venue'}</Text>
                    <Text style={styles.slotTime}>{formatSlotTime(item)}</Text>
                    <View style={styles.userRow}>
                      <Ionicons name="person-outline" size={13} color="#64748B" />
                      <Text style={styles.userName}>{user?.full_name || 'User'}</Text>
                    </View>
                  </View>
                  <View style={styles.cardRight}>
                    <View style={[styles.statusBadge, { backgroundColor: statusColors[item.status] || '#64748B' }]}>
                      <Text style={styles.statusText}>{item.status}</Text>
                    </View>
                    <Text style={styles.priceText}>Rs {Number(item.total_price || 0).toLocaleString()}</Text>
                  </View>
                </View>

                 {item.status === 'cancelled' && (
                  <View style={styles.cancelBanner}>
                    <Ionicons name="information-circle-outline" size={14} color="#EF4444" style={{ marginTop: 2 }} />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.cancelTitle}>Status: Cancelled</Text>
                      <Text style={styles.cancelBy}>
                        Cancelled by: {item.cancelled_by === 'vendor' ? 'You / Vendor' : 'User / Host'}
                      </Text>
                      <Text style={styles.cancelReason}>Reason: {item.cancel_reason || 'No reason provided'}</Text>
                    </View>
                  </View>
                )}

                {/* Cancel button for confirmed bookings */}
                {item.status === 'confirmed' && (
                  <TouchableOpacity style={styles.cancelBtn} onPress={() => handleCancelClick(item.id)}>
                    <Ionicons name="close-circle-outline" size={14} color="#EF4444" />
                    <Text style={styles.cancelBtnText}>Cancel Booking</Text>
                  </TouchableOpacity>
                )}
              </View>
            );
          }}
          ListEmptyComponent={
            <View style={styles.emptyBox}>
              <Text style={styles.emptyIcon}>📋</Text>
              <Text style={styles.emptyTitle}>No bookings found</Text>
              <Text style={styles.emptySub}>Bookings will appear here when users book your slots.</Text>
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
                <Ionicons name="close" size={24} color="#64748B" />
              </TouchableOpacity>
            </View>

            <Text style={styles.modalSubtitle}>
              Please provide a cancellation reason. A reason is required to process this cancellation.
            </Text>

            <TextInput
              style={styles.reasonInput}
              placeholder="e.g. Venue maintenance / Slot conflict"
              placeholderTextColor="#94A3B8"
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

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#F0FDF4' },
  header: {
    backgroundColor: '#16A34A', paddingTop: 50, paddingBottom: 16,
    paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
  },
  headerTitle: { color: '#FFFFFF', fontSize: 18, fontWeight: '800' },

  filterRow: {
    flexDirection: 'row', padding: 12, gap: 8, backgroundColor: '#FFFFFF',
    borderBottomWidth: 1, borderBottomColor: '#E2E8F0',
  },
  filterChip: {
    paddingHorizontal: 14, paddingVertical: 7, borderRadius: 18,
    backgroundColor: '#F1F5F9', borderWidth: 1, borderColor: '#E2E8F0',
  },
  filterChipActive: { backgroundColor: '#16A34A', borderColor: '#16A34A' },
  filterChipText: { fontSize: 12, color: '#475569', fontWeight: '600' },
  filterChipTextActive: { color: '#FFFFFF' },

  listContent: { padding: 16, paddingBottom: 40 },

  card: {
    backgroundColor: '#FFFFFF', borderRadius: 14, marginBottom: 10,
    padding: 14, borderWidth: 1, borderColor: '#E2E8F0', elevation: 1,
  },
  cardTop: { flexDirection: 'row', alignItems: 'flex-start' },
  cardLeft: { flex: 1 },
  cardRight: { alignItems: 'flex-end', gap: 6 },
  venueName: { fontSize: 15, fontWeight: '800', color: '#0F172A', marginBottom: 4 },
  slotTime: { fontSize: 13, color: '#64748B', marginBottom: 4 },
  userRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  userName: { fontSize: 12, color: '#64748B' },
  statusBadge: { paddingHorizontal: 9, paddingVertical: 4, borderRadius: 8 },
  statusText: { color: '#FFFFFF', fontSize: 11, fontWeight: '800' },
  priceText: { fontSize: 14, fontWeight: '800', color: '#0F172A' },

  cancelBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 10,
    paddingVertical: 7, paddingHorizontal: 12, borderRadius: 8,
    backgroundColor: '#FEF2F2', borderWidth: 1, borderColor: '#FECACA', alignSelf: 'flex-start',
  },
  cancelBtnText: { color: '#EF4444', fontSize: 12, fontWeight: '700' },
  cancelBanner: {
    flexDirection: 'row', gap: 8, backgroundColor: '#FEF2F2',
    borderColor: '#FECACA', borderWidth: 1, borderRadius: 10,
    padding: 10, marginTop: 10,
  },
  cancelTitle: { fontSize: 13, fontWeight: '800', color: '#B91C1C', marginBottom: 2 },
  cancelBy: { fontSize: 12, fontWeight: '700', color: '#B91C1C', marginBottom: 2 },
  cancelReason: { fontSize: 12, color: '#B91C1C', fontWeight: '500' },

  loadingBox: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, paddingTop: 60 },
  loadingText: { color: '#64748B', fontSize: 14 },
  emptyBox: { alignItems: 'center', paddingTop: 60 },
  emptyIcon: { fontSize: 48, marginBottom: 12 },
  emptyTitle: { fontSize: 16, fontWeight: '800', color: '#0F172A' },
  emptySub: { fontSize: 13, color: '#64748B', marginTop: 4, textAlign: 'center' },

  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  modalContent: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 20,
    width: '100%',
    shadowColor: '#000',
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
    color: '#0F172A',
  },
  modalSubtitle: {
    fontSize: 14,
    color: '#64748B',
    marginBottom: 16,
    lineHeight: 20,
  },
  reasonInput: {
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    padding: 12,
    fontSize: 14,
    color: '#0F172A',
    height: 100,
    textAlignVertical: 'top',
    backgroundColor: '#F8FAFC',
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
    borderColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
  },
  backBtnText: {
    color: '#475569',
    fontSize: 14,
    fontWeight: '700',
  },
  confirmCancelBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: '#EF4444',
    alignItems: 'center',
    justifyContent: 'center',
  },
  confirmCancelBtnDisabled: {
    backgroundColor: '#FCA5A5',
  },
  confirmCancelBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
});
