import { bookSlot, getSlotsByVenueAndDate, getVenueById, type Venue, type VenueSlot } from '@/services/venues';
import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@/constants/theme';

function formatTime(timeStr: string): string {
  const [h, m] = timeStr.split(':').map(Number);
  const period = h >= 12 ? 'PM' : 'AM';
  return `${h % 12 || 12}:${m.toString().padStart(2, '0')} ${period}`;
}

function formatDate(dateStr: string): string {
  const d = new Date(dateStr + 'T00:00:00');
  return d.toLocaleDateString('en-PK', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

export default function VenueBookingConfirm() {
  const router = useRouter();
  const { theme, isDark } = useTheme();
  const styles = getStyles(theme, isDark);
  const { id: slotId, venueId } = useLocalSearchParams<{ id: string; venueId: string }>();
  const [venue, setVenue] = useState<Venue | null>(null);
  const [slot, setSlot] = useState<VenueSlot | null>(null);
  const [loading, setLoading] = useState(true);
  const [booking, setBooking] = useState(false);
  const [retryCount, setRetryCount] = useState(0);
  const insets = useSafeAreaInsets();

  useEffect(() => {
    if (!slotId || !venueId) return;
    
    let isMounted = true;
    setLoading(true);

    const loadData = async () => {
      try {
        const { supabase } = await import('@/utils/supabase');
        const [venueRes, slotRes] = await Promise.all([
          getVenueById(venueId),
          supabase
            .from('venue_slots')
            .select('*')
            .eq('id', slotId)
            .single()
        ]);

        if (!isMounted) return;

        if (venueRes) {
          setVenue(venueRes);
        } else {
          console.warn('[VenueBookingConfirm] getVenueById returned null');
        }

        if (slotRes.data && !slotRes.error) {
          setSlot(slotRes.data as VenueSlot);
        } else {
          console.error('[VenueBookingConfirm] Slot fetch error or no data:', slotRes.error);
        }
      } catch (err) {
        console.error('[VenueBookingConfirm] Failed to load booking details:', err);
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    };

    loadData();

    return () => {
      isMounted = false;
    };
  }, [slotId, venueId, retryCount]);

  const handleConfirm = async () => {
    if (!slot) return;

    // Check if slot start time is in the past
    const slotDateStr = slot.date; // e.g. "2026-05-24"
    const slotTimeStr = slot.start_time; // e.g. "12:00:00"
    const slotDateTime = new Date(`${slotDateStr}T${slotTimeStr}`);
    if (slotDateTime.getTime() < Date.now()) {
      Alert.alert(
        'Slot Expired',
        'This time slot has already passed.'
      );
      return;
    }

    if (slot.status !== 'available') {
      Alert.alert(
        'Slot Unavailable',
        'This slot has just been booked by someone else. Please go back and choose a different slot.'
      );
      return;
    }

    setBooking(true);
    const result = await bookSlot(slotId!);
    setBooking(false);

    if (result.success) {
      Alert.alert(
        '🎉 Booking Confirmed!',
        `${venue?.name || 'Venue'}\n${formatDate(slot.date)}\n${formatTime(slot.start_time)} – ${formatTime(slot.end_time)}\n\nTotal: Rs ${Number(result.total_price || 0).toLocaleString()}`,
        [
          {
            text: 'View My Bookings',
            onPress: () => router.replace('/my-bookings' as any),
          },
        ]
      );
    } else {
      const msg =
        result.error === 'slot_not_available'
          ? 'This slot was just booked by someone else. Please choose another slot.'
          : result.error === 'not_authenticated'
          ? 'You must be logged in to book.'
          : `Booking failed: ${result.error}`;
      Alert.alert('Booking Failed', msg);
    }
  };

  if (loading) {
    return (
      <View style={styles.screen}>
        <View style={styles.header}>
          <TouchableOpacity onPress={() => router.back()}>
            <Ionicons name="arrow-back" size={22} color={isDark ? theme.background : "#FFFFFF"} />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Confirm Booking</Text>
          <View style={{ width: 22 }} />
        </View>
        <View style={styles.loadingScreen}>
          <ActivityIndicator size="large" color={theme.primary} />
          <Text style={styles.loadingText}>Loading booking details...</Text>
        </View>
      </View>
    );
  }

  if (!slot) {
    return (
      <View style={styles.screen}>
        <View style={styles.header}>
          <TouchableOpacity onPress={() => router.back()}>
            <Ionicons name="arrow-back" size={22} color={isDark ? theme.background : "#FFFFFF"} />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Confirm Booking</Text>
          <View style={{ width: 22 }} />
        </View>
        <View style={styles.loadingScreen}>
          <Ionicons name="alert-circle-outline" size={48} color={theme.danger} />
          <Text style={styles.errorText}>Could not load booking details.</Text>
          <Text style={styles.errorSubtext}>The slot may not exist or network is offline.</Text>
          <TouchableOpacity style={styles.retryBtn} onPress={() => setRetryCount(prev => prev + 1)}>
            <Text style={styles.retryBtnText}>Retry Fetch</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.backLink} onPress={() => router.back()}>
            <Text style={styles.backLinkText}>← Go Back</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  const price = venue ? (Number(venue.price_per_hour) || 0) : 0;
  const photo = venue?.photos?.[0];
  const isStillAvailable = slot.status === 'available';

  return (
    <View style={styles.screen}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()}>
          <Ionicons name="arrow-back" size={22} color={isDark ? theme.background : "#FFFFFF"} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Confirm Booking</Text>
        <View style={{ width: 22 }} />
      </View>

      <View style={styles.body}>
        {/* Venue Photo */}
        <View style={styles.photoWrap}>
          {photo ? (
            <Image source={{ uri: photo }} style={styles.photo} contentFit="cover" transition={200} />
          ) : (
            <View style={styles.photoPlaceholder}>
              <Ionicons name="business-outline" size={48} color={theme.mutedText} />
            </View>
          )}
        </View>

        {/* Summary Card */}
        <View style={styles.card}>
          <Text style={styles.venueName}>{venue?.name || 'Venue Info Unavailable'}</Text>
          <Text style={styles.venueAddress}>{venue?.address || 'Address unavailable'}</Text>

          <View style={styles.divider} />

          {/* Booking details */}
          <View style={styles.detailRow}>
            <Ionicons name="calendar-outline" size={18} color={theme.primary} />
            <View style={styles.detailTexts}>
              <Text style={styles.detailLabel}>Date</Text>
              <Text style={styles.detailValue}>{formatDate(slot.date)}</Text>
            </View>
          </View>

          <View style={styles.detailRow}>
            <Ionicons name="time-outline" size={18} color={theme.primary} />
            <View style={styles.detailTexts}>
              <Text style={styles.detailLabel}>Time Slot</Text>
              <Text style={styles.detailValue}>
                {formatTime(slot.start_time)} – {formatTime(slot.end_time)}
              </Text>
            </View>
          </View>

          <View style={styles.detailRow}>
            <Ionicons name="hourglass-outline" size={18} color={theme.primary} />
            <View style={styles.detailTexts}>
              <Text style={styles.detailLabel}>Duration</Text>
              <Text style={styles.detailValue}>1 hour</Text>
            </View>
          </View>

          <View style={styles.divider} />

          {/* Total */}
          <View style={styles.totalRow}>
            <Text style={styles.totalLabel}>Total Amount</Text>
            <Text style={styles.totalValue}>Rs {price.toLocaleString()}</Text>
          </View>

          {/* Status warning */}
          {!isStillAvailable && (
            <View style={styles.warningBox}>
              <Ionicons name="warning-outline" size={16} color={theme.warning} />
              <Text style={styles.warningText}>
                This slot is no longer available. Please go back and choose another slot.
              </Text>
            </View>
          )}

          {/* Policies */}
          <View style={styles.policyBox}>
            <Text style={styles.policyTitle}>Booking Policy</Text>
            <Text style={styles.policyText}>• Bookings are confirmed instantly.</Text>
            <Text style={styles.policyText}>• You can cancel from My Bookings.</Text>
            <Text style={styles.policyText}>• Payment Method: Pay at Venue</Text>
          </View>
        </View>
      </View>

      {/* Confirm Button */}
      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 16) }]}>
        <TouchableOpacity
          style={[styles.confirmBtn, (!isStillAvailable || booking) && styles.confirmBtnDisabled]}
          onPress={handleConfirm}
          disabled={!isStillAvailable || booking}
        >
          {booking ? (
            <ActivityIndicator color={isDark ? theme.background : "#FFFFFF"} />
          ) : (
            <>
              <Ionicons name="checkmark-circle-outline" size={20} color={isDark ? theme.background : "#FFFFFF"} />
              <Text style={styles.confirmBtnText}>
                {isStillAvailable ? 'Confirm Booking' : 'Slot Taken'}
              </Text>
            </>
          )}
        </TouchableOpacity>
        <TouchableOpacity style={styles.cancelLink} onPress={() => router.back()}>
          <Text style={styles.cancelLinkText}>← Choose different slot</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const getStyles = (theme: any, isDark: boolean) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.background },
  loadingScreen: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, backgroundColor: theme.background },
  loadingText: { color: theme.mutedText, fontSize: 14 },
  errorText: { color: theme.danger, fontSize: 15, fontWeight: '700' },
  errorSubtext: { color: theme.mutedText, fontSize: 13, marginTop: 4, marginBottom: 16 },
  retryBtn: {
    backgroundColor: theme.primary,
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 8,
    marginBottom: 8,
  },
  retryBtnText: { color: isDark ? theme.background : '#FFFFFF', fontWeight: '700', fontSize: 14 },
  backLink: { marginTop: 12 },
  backLinkText: { color: theme.primary, fontWeight: '700' },

  header: {
    backgroundColor: theme.primary, paddingTop: 50, paddingBottom: 16,
    paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center',
    justifyContent: 'space-between',
  },
  headerTitle: { color: isDark ? theme.background : '#FFFFFF', fontSize: 18, fontWeight: '800' },

  body: { flex: 1 },
  photoWrap: { height: 180 },
  photo: { width: '100%', height: '100%' },
  photoPlaceholder: { flex: 1, backgroundColor: theme.softGreen, alignItems: 'center', justifyContent: 'center' },
  photoIcon: { fontSize: 52 },

  card: {
    backgroundColor: theme.card, margin: 16, borderRadius: 16,
    padding: 18, borderWidth: 1, borderColor: theme.border,
    elevation: 2, shadowColor: theme.shadow, shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06, shadowRadius: 8,
  },
  venueName: { fontSize: 19, fontWeight: '800', color: theme.text, marginBottom: 4 },
  venueAddress: { fontSize: 13, color: theme.mutedText, marginBottom: 14 },
  divider: { height: 1, backgroundColor: theme.border, marginVertical: 14 },

  detailRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, marginBottom: 12 },
  detailTexts: { flex: 1 },
  detailLabel: { fontSize: 11, color: theme.mutedText, fontWeight: '600', textTransform: 'uppercase', marginBottom: 2 },
  detailValue: { fontSize: 15, color: theme.text, fontWeight: '700' },

  totalRow: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    backgroundColor: theme.softGreen, padding: 14, borderRadius: 12,
    borderWidth: 1, borderColor: theme.border,
  },
  totalLabel: { fontSize: 15, fontWeight: '700', color: theme.success },
  totalValue: { fontSize: 22, fontWeight: '800', color: theme.primary },

  warningBox: {
    flexDirection: 'row', alignItems: 'flex-start', gap: 8,
    backgroundColor: theme.warning + '22', borderRadius: 10, padding: 12,
    marginTop: 12, borderWidth: 1, borderColor: theme.warning,
  },
  warningText: { fontSize: 13, color: theme.warning, flex: 1 },

  policyBox: { marginTop: 16 },
  policyTitle: { fontSize: 13, fontWeight: '700', color: theme.text, marginBottom: 6 },
  policyText: { fontSize: 12, color: theme.mutedText, marginBottom: 3 },

  footer: { padding: 16, backgroundColor: theme.card, borderTopWidth: 1, borderTopColor: theme.border },
  confirmBtn: {
    backgroundColor: theme.primary, borderRadius: 14, paddingVertical: 15,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
  },
  confirmBtnDisabled: { backgroundColor: theme.chip },
  confirmBtnText: { color: isDark ? theme.background : '#FFFFFF', fontSize: 16, fontWeight: '800' },
  cancelLink: { alignItems: 'center', marginTop: 10 },
  cancelLinkText: { color: theme.mutedText, fontSize: 13, fontWeight: '600' },
});
