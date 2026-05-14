import { generateDailySlots, getVendorSlots, subscribeToVendorSlots, toggleSlot } from '@/services/vendorService';
import type { Venue, VenueSlot } from '@/services/venues';
import { supabase } from '@/utils/supabase';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';

type SlotWithBooking = VenueSlot & {
  booking?: { id: string; status: string; total_price?: number; user?: { full_name: string } };
};

function formatTime(t: string): string {
  const [h, m] = t.split(':').map(Number);
  return `${h % 12 || 12}:${m.toString().padStart(2, '0')} ${h >= 12 ? 'PM' : 'AM'}`;
}

function getNext14Days(): Date[] {
  return Array.from({ length: 14 }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() + i);
    return d;
  });
}

function fmtDate(d: Date) { return d.toISOString().split('T')[0]; }
function fmtDisplay(d: Date) {
  return d.toLocaleDateString('en-PK', { weekday: 'short', day: 'numeric', month: 'short' });
}

export default function ManageSlots() {
  const router = useRouter();
  const { venueId } = useLocalSearchParams<{ venueId: string }>();
  const [venue, setVenue] = useState<Venue | null>(null);
  const [slots, setSlots] = useState<SlotWithBooking[]>([]);
  const [selectedDate, setSelectedDate] = useState(new Date());
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const unsubRef = useRef<(() => void) | null>(null);
  const days = getNext14Days();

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
            console.warn('[ManageSlots] Access denied — not a vendor');
            router.replace('/(tabs)/home' as any);
          }
        });
    });
  }, []);

  // Load venue
  useEffect(() => {
    if (!venueId) return;
    supabase.from('venues').select('*').eq('id', venueId).single().then(({ data }) => {
      setVenue(data as Venue);
    });
  }, [venueId]);

  // Load slots + realtime
  const loadSlots = async () => {
    if (!venueId) return;
    setLoading(true);
    const data = await getVendorSlots(venueId, fmtDate(selectedDate));
    setSlots(data as SlotWithBooking[]);
    setLoading(false);
  };

  useEffect(() => {
    unsubRef.current?.();
    loadSlots();

    if (venueId) {
      unsubRef.current = subscribeToVendorSlots(venueId, fmtDate(selectedDate), loadSlots);
    }
    return () => { unsubRef.current?.(); };
  }, [venueId, selectedDate]);

  const handleGenerate = async () => {
    if (!venue) return;
    setGenerating(true);
    const result = await generateDailySlots(venue, fmtDate(selectedDate));
    setGenerating(false);
    if (result.error) {
      Alert.alert('Error', result.error);
    } else {
      Alert.alert('Done', `Created ${result.created} slots. ${result.skipped} already existed.`);
      loadSlots();
    }
  };

  const handleToggle = async (slot: SlotWithBooking) => {
    const action = slot.status === 'blocked' ? 'unblock' : 'block';
    if (action === 'block' && slot.status === 'booked') {
      Alert.alert('Cannot Block', 'This slot is already booked by a customer.');
      return;
    }

    Alert.alert(
      action === 'block' ? 'Block Slot?' : 'Unblock Slot?',
      action === 'block'
        ? `Block ${formatTime(slot.start_time)} – ${formatTime(slot.end_time)}? Users won't be able to book it.`
        : `Unblock ${formatTime(slot.start_time)}? It will be available for booking again.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: action === 'block' ? 'Block' : 'Unblock',
          style: action === 'block' ? 'destructive' : 'default',
          onPress: async () => {
            setTogglingId(slot.id);
            const result = await toggleSlot(slot.id, action);
            setTogglingId(null);
            if (!result.success) {
              Alert.alert('Error', result.error || 'Something went wrong.');
            } else {
              loadSlots();
            }
          },
        },
      ]
    );
  };

  const available = slots.filter((s) => s.status === 'available').length;
  const booked = slots.filter((s) => s.status === 'booked').length;
  const blocked = slots.filter((s) => s.status === 'blocked').length;

  return (
    <View style={styles.screen}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()}>
          <Ionicons name="arrow-back" size={22} color="#FFFFFF" />
        </TouchableOpacity>
        <View style={styles.headerCenter}>
          <Text style={styles.headerTitle}>Manage Slots</Text>
          {venue && <Text style={styles.headerSub} numberOfLines={1}>{venue.name}</Text>}
        </View>
        <TouchableOpacity
          style={styles.generateBtn}
          onPress={handleGenerate}
          disabled={generating}
        >
          {generating
            ? <ActivityIndicator size="small" color="#16A34A" />
            : <><Ionicons name="add-outline" size={16} color="#16A34A" /><Text style={styles.generateBtnText}>Generate</Text></>
          }
        </TouchableOpacity>
      </View>

      {/* Date strip */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.dateStrip} contentContainerStyle={styles.dateStripContent}>
        {days.map((d, i) => {
          const active = fmtDate(d) === fmtDate(selectedDate);
          return (
            <TouchableOpacity
              key={i}
              style={[styles.dateChip, active && styles.dateChipActive]}
              onPress={() => setSelectedDate(d)}
            >
              <Text style={[styles.dateChipText, active && styles.dateChipTextActive]}>
                {i === 0 ? 'Today' : fmtDisplay(d)}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      {/* Summary bar */}
      <View style={styles.summaryBar}>
        <View style={styles.summaryItem}>
          <View style={[styles.dot, { backgroundColor: '#16A34A' }]} />
          <Text style={styles.summaryText}>{available} Available</Text>
        </View>
        <View style={styles.summaryItem}>
          <View style={[styles.dot, { backgroundColor: '#EF4444' }]} />
          <Text style={styles.summaryText}>{booked} Booked</Text>
        </View>
        <View style={styles.summaryItem}>
          <View style={[styles.dot, { backgroundColor: '#94A3B8' }]} />
          <Text style={styles.summaryText}>{blocked} Blocked</Text>
        </View>
      </View>

      {/* Slot list */}
      <ScrollView contentContainerStyle={styles.slotList} showsVerticalScrollIndicator={false}>
        {loading ? (
          <View style={styles.loadingBox}>
            <ActivityIndicator color="#16A34A" />
            <Text style={styles.loadingText}>Loading slots...</Text>
          </View>
        ) : slots.length === 0 ? (
          <View style={styles.emptyBox}>
            <Text style={styles.emptyIcon}>📅</Text>
            <Text style={styles.emptyTitle}>No slots for this date</Text>
            <Text style={styles.emptySubtitle}>Tap "Generate" to create 1-hour slots.</Text>
          </View>
        ) : (
          slots.map((slot) => {
            const isBooked = slot.status === 'booked';
            const isBlocked = slot.status === 'blocked';
            const isAvailable = slot.status === 'available';
            const toggling = togglingId === slot.id;

            return (
              <View
                key={slot.id}
                style={[
                  styles.slotRow,
                  isBooked && styles.slotRowBooked,
                  isBlocked && styles.slotRowBlocked,
                ]}
              >
                {/* Time */}
                <View style={styles.slotTime}>
                  <Text style={styles.slotTimeText}>
                    {formatTime(slot.start_time)}
                  </Text>
                  <Text style={styles.slotTimeSub}>{formatTime(slot.end_time)}</Text>
                </View>

                {/* Status / user */}
                <View style={styles.slotMid}>
                  {isBooked && (
                    <>
                      <View style={styles.badgeBooked}>
                        <Text style={styles.badgeText}>🔴 Booked</Text>
                      </View>
                      {slot.booking?.user?.full_name && (
                        <Text style={styles.bookedUser}>{slot.booking.user.full_name}</Text>
                      )}
                    </>
                  )}
                  {isBlocked && (
                    <View style={styles.badgeBlocked}>
                      <Text style={styles.badgeText}>🚫 Blocked</Text>
                    </View>
                  )}
                  {isAvailable && (
                    <View style={styles.badgeAvailable}>
                      <Text style={styles.badgeText}>✅ Available</Text>
                    </View>
                  )}
                </View>

                {/* Action button */}
                {!isBooked && (
                  <TouchableOpacity
                    style={[styles.toggleBtn, isBlocked ? styles.toggleBtnUnblock : styles.toggleBtnBlock]}
                    onPress={() => handleToggle(slot)}
                    disabled={toggling}
                  >
                    {toggling
                      ? <ActivityIndicator size="small" color="#FFFFFF" />
                      : <Text style={styles.toggleBtnText}>
                          {isBlocked ? 'Unblock' : 'Block'}
                        </Text>
                    }
                  </TouchableOpacity>
                )}
              </View>
            );
          })
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#F0FDF4' },

  header: {
    backgroundColor: '#16A34A', paddingTop: 50, paddingBottom: 14,
    paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 10,
  },
  headerCenter: { flex: 1 },
  headerTitle: { color: '#FFFFFF', fontSize: 17, fontWeight: '800' },
  headerSub: { color: 'rgba(255,255,255,0.8)', fontSize: 12, marginTop: 2 },
  generateBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 5,
    backgroundColor: '#FFFFFF', paddingHorizontal: 12, paddingVertical: 7, borderRadius: 10,
  },
  generateBtnText: { color: '#16A34A', fontWeight: '700', fontSize: 13 },

  dateStrip: { maxHeight: 52, backgroundColor: '#FFFFFF', borderBottomWidth: 1, borderBottomColor: '#E2E8F0' },
  dateStripContent: { paddingHorizontal: 12, paddingVertical: 8, gap: 8, flexDirection: 'row' },
  dateChip: {
    paddingHorizontal: 14, paddingVertical: 6, borderRadius: 18,
    backgroundColor: '#F1F5F9', borderWidth: 1, borderColor: '#E2E8F0',
  },
  dateChipActive: { backgroundColor: '#16A34A', borderColor: '#16A34A' },
  dateChipText: { fontSize: 12, color: '#475569', fontWeight: '600' },
  dateChipTextActive: { color: '#FFFFFF' },

  summaryBar: {
    flexDirection: 'row', justifyContent: 'space-around', paddingVertical: 10,
    backgroundColor: '#FFFFFF', borderBottomWidth: 1, borderBottomColor: '#E2E8F0',
  },
  summaryItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot: { width: 10, height: 10, borderRadius: 5 },
  summaryText: { fontSize: 13, color: '#475569', fontWeight: '600' },

  slotList: { padding: 16, paddingBottom: 40 },

  slotRow: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    backgroundColor: '#FFFFFF', borderRadius: 12, padding: 14,
    marginBottom: 8, borderWidth: 1, borderColor: '#E2E8F0',
  },
  slotRowBooked: { backgroundColor: '#FEF2F2', borderColor: '#FECACA' },
  slotRowBlocked: { backgroundColor: '#F8FAFC', borderColor: '#E2E8F0', opacity: 0.8 },

  slotTime: { width: 80 },
  slotTimeText: { fontSize: 14, fontWeight: '800', color: '#0F172A' },
  slotTimeSub: { fontSize: 12, color: '#64748B', marginTop: 2 },

  slotMid: { flex: 1 },

  badgeAvailable: { backgroundColor: '#DCFCE7', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6, alignSelf: 'flex-start' },
  badgeBooked: { backgroundColor: '#FEE2E2', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6, alignSelf: 'flex-start' },
  badgeBlocked: { backgroundColor: '#F1F5F9', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6, alignSelf: 'flex-start' },
  badgeText: { fontSize: 12, fontWeight: '700', color: '#0F172A' },
  bookedUser: { fontSize: 11, color: '#64748B', marginTop: 4 },

  toggleBtn: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 8, minWidth: 72, alignItems: 'center' },
  toggleBtnBlock: { backgroundColor: '#EF4444' },
  toggleBtnUnblock: { backgroundColor: '#16A34A' },
  toggleBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 13 },

  loadingBox: { alignItems: 'center', paddingVertical: 40, gap: 10 },
  loadingText: { color: '#64748B', fontSize: 14 },
  emptyBox: { alignItems: 'center', paddingTop: 60 },
  emptyIcon: { fontSize: 48, marginBottom: 12 },
  emptyTitle: { fontSize: 16, fontWeight: '800', color: '#0F172A' },
  emptySubtitle: { fontSize: 13, color: '#64748B', marginTop: 4 },
});
