import {
  getSlotsByVenueAndDate,
  getVenueById,
  resolveVenueSlotForAction,
  subscribeToVenueSlots,
  type Venue,
  type VenueSlot,
} from '@/services/venues';
import { formatYMD } from '@/utils/dates';
import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Linking,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';

// ────────────────────────────
// Helpers
// ────────────────────────────

function formatDate(date: Date): string {
  return formatYMD(date);
}

function formatDisplayDate(date: Date): string {
  return date.toLocaleDateString('en-PK', { weekday: 'short', day: 'numeric', month: 'short' });
}

function formatTime(timeStr: string): string {
  const [h, m] = timeStr.split(':').map(Number);
  const period = h >= 12 ? 'PM' : 'AM';
  const hour = h % 12 || 12;
  return `${hour}:${m.toString().padStart(2, '0')} ${period}`;
}

function getNext7Days(): Date[] {
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() + i);
    return d;
  });
}

// ────────────────────────────
// Slot Card Component
// ────────────────────────────

type SlotCardProps = {
  slot: VenueSlot;
  pricePerHour: number;
  onBook: (slot: VenueSlot) => void;
};

function SlotCard({ slot, pricePerHour, onBook }: SlotCardProps) {
  const isAvailable = slot.status === 'available';
  const isBooked = slot.status === 'booked';
  const isBlocked = slot.status === 'blocked';

  return (
    <TouchableOpacity
      style={[
        styles.slotCard,
        isAvailable && styles.slotAvailable,
        isBooked && styles.slotBooked,
        isBlocked && styles.slotBlocked,
      ]}
      disabled={!isAvailable}
      onPress={() => isAvailable && onBook(slot)}
      activeOpacity={0.75}
    >
      <View style={styles.slotTimeRow}>
        <Text style={[styles.slotTime, !isAvailable && styles.slotTimeDim]}>
          {formatTime(slot.start_time)}
        </Text>
        <Text style={[styles.slotArrow, !isAvailable && styles.slotTimeDim]}>→</Text>
        <Text style={[styles.slotTime, !isAvailable && styles.slotTimeDim]}>
          {formatTime(slot.end_time)}
        </Text>
      </View>

      <View style={styles.slotBadgeRow}>
        {isAvailable && (
          <>
            <View style={styles.badgeAvailable}>
              <Text style={styles.badgeAvailableText}>Available</Text>
            </View>
            <Text style={styles.slotPrice}>Rs {pricePerHour.toLocaleString()}</Text>
          </>
        )}
        {isBooked && (
          <View style={styles.badgeBooked}>
            <Text style={styles.badgeBookedText}>🔴 Booked</Text>
          </View>
        )}
        {isBlocked && (
          <View style={styles.badgeBlocked}>
            <Text style={styles.badgeBlockedText}>🚫 Unavailable</Text>
          </View>
        )}
      </View>
    </TouchableOpacity>
  );
}

// ────────────────────────────
// Main Screen
// ────────────────────────────

export default function VenueDetail() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [venue, setVenue] = useState<Venue | null>(null);
  const [slots, setSlots] = useState<VenueSlot[]>([]);
  const [selectedDate, setSelectedDate] = useState<Date>(new Date());
  const [loadingVenue, setLoadingVenue] = useState(true);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [photoIndex, setPhotoIndex] = useState(0);
  const days = getNext7Days();
  const unsubRef = useRef<(() => void) | null>(null);

  // Load venue
  useEffect(() => {
    if (!id) return;
    setLoadingVenue(true);
    getVenueById(id)
      .then((v) => {
        if (!v) {
          console.error("[VenueDetail] Venue not found:", id);
        }
        setVenue(v);
      })
      .catch(err => {
        console.error("[VenueDetail] Failed to load venue:", err);
      })
      .finally(() => {
        setLoadingVenue(false);
      });
  }, [id]);

  // Load slots & subscribe to realtime when venue or date changes
  useEffect(() => {
    if (!venue) return;
    const dateStr = formatDate(selectedDate);

    // Unsubscribe from previous
    unsubRef.current?.();

    setLoadingSlots(true);
    getSlotsByVenueAndDate(venue.id, dateStr)
      .then((s) => {
        setSlots(s || []);
      })
      .catch(err => {
        console.error("[VenueDetail] Failed to load slots:", err);
        setSlots([]);
      })
      .finally(() => {
        setLoadingSlots(false);
      });

    // Realtime subscription
    unsubRef.current = subscribeToVenueSlots(venue.id, dateStr, (updated) => {
      setSlots(updated);
    });

    return () => { unsubRef.current?.(); };
  }, [venue, selectedDate]);

  const handleBook = async (slot: VenueSlot) => {
    const resolvedSlot = await resolveVenueSlotForAction(slot);
    if (!resolvedSlot) {
      Alert.alert(
        'Slots Not Published Yet',
        'This venue schedule is visible, but the backend slot records are not ready yet. Ask the venue to publish availability or run the venue slot migration.'
      );
      return;
    }

    router.push(`/venue-booking/${resolvedSlot.id}?venueId=${venue!.id}` as any);
  };

  const openGoogleMaps = () => {
    if (!venue) return;

    const hasCoords = 
      venue.latitude && 
      venue.longitude && 
      Number(venue.latitude) !== 0 && 
      Number(venue.longitude) !== 0;

    let query = '';
    if (hasCoords) {
      query = `${venue.latitude},${venue.longitude}`;
    } else {
      const parts = [
        venue.name,
        venue.address,
        venue.city,
        'Pakistan'
      ].filter(p => p && p.trim() !== '');

      if (parts.length < 2) {
        Alert.alert("Location Error", "Location details are not fully available for this venue.");
        return;
      }
      query = encodeURIComponent(parts.join(' '));
    }

    const url = `https://www.google.com/maps/search/?api=1&query=${query}`;
    Linking.openURL(url).catch((err) => {
      console.error("[VenueDetail] Could not open Maps:", err);
      Alert.alert("Error", "Could not open Google Maps.");
    });
  };

  if (loadingVenue || !venue) {
    return (
      <View style={styles.screen}>
        <View style={styles.loadingHeader}>
          <TouchableOpacity style={styles.loadingBackBtn} onPress={() => router.back()}>
            <Ionicons name="arrow-back" size={22} color="#FFFFFF" />
          </TouchableOpacity>
          <Text style={styles.loadingHeaderTitle}>Venue Details</Text>
          <View style={{ width: 22 }} />
        </View>
        <View style={styles.loadingScreen}>
          <ActivityIndicator size="large" color="#16A34A" />
          <Text style={styles.loadingText}>Loading venue...</Text>
        </View>
      </View>
    );
  }

  const photos = venue.photos?.filter(Boolean) || [];
  const price = Number(venue.price_per_hour) || 0;

  const availableCount = slots.filter((s) => s.status === 'available').length;

  return (
    <View style={styles.screen}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 40 }}>
        {/* Photo Header */}
        <View style={styles.photoContainer}>
          {photos.length > 0 ? (
            <Image
              source={{ uri: photos[photoIndex] }}
              style={styles.photo}
              contentFit="cover"
              transition={300}
            />
          ) : (
            <View style={styles.photoPlaceholder}>
              <Text style={styles.photoPlaceholderIcon}>🏟️</Text>
            </View>
          )}

          {/* Back button */}
          <TouchableOpacity style={styles.backBtn} onPress={() => router.back()}>
            <Ionicons name="arrow-back" size={20} color="#FFFFFF" />
          </TouchableOpacity>

          {/* Photo counter */}
          {photos.length > 1 && (
            <View style={styles.photoCounter}>
              <Text style={styles.photoCounterText}>{photoIndex + 1}/{photos.length}</Text>
            </View>
          )}

          {/* Thumbnail row */}
          {photos.length > 1 && (
            <ScrollView
              horizontal
              style={styles.thumbRow}
              contentContainerStyle={styles.thumbContent}
              showsHorizontalScrollIndicator={false}
            >
              {photos.map((p, i) => (
                <TouchableOpacity key={i} onPress={() => setPhotoIndex(i)}>
                  <Image
                    source={{ uri: p }}
                    style={[styles.thumb, i === photoIndex && styles.thumbActive]}
                    contentFit="cover"
                  />
                </TouchableOpacity>
              ))}
            </ScrollView>
          )}
        </View>

        {/* Venue Info Card */}
        <View style={styles.infoCard}>
          <Text style={styles.venueName}>{venue.name}</Text>

          <View style={styles.infoRow}>
            <Ionicons name="location-outline" size={15} color="#64748B" />
            <Text style={styles.infoText}>{venue.address}</Text>
          </View>

          {venue.hours && (
            <View style={styles.infoRow}>
              <Ionicons name="time-outline" size={15} color="#64748B" />
              <Text style={styles.infoText}>{venue.hours}</Text>
            </View>
          )}

          <TouchableOpacity 
            style={styles.mapButton} 
            onPress={openGoogleMaps}
            activeOpacity={0.7}
          >
            <Ionicons name="map-outline" size={16} color="#16A34A" />
            <Text style={styles.mapButtonText}>Open in Google Maps</Text>
          </TouchableOpacity>

          {venue.surface_type && (
            <View style={styles.infoRow}>
              <Ionicons name="layers-outline" size={15} color="#64748B" />
              <Text style={styles.infoText}>Surface: {venue.surface_type}</Text>
            </View>
          )}

          {price > 0 && (
            <View style={styles.priceRow}>
              <Text style={styles.priceLabel}>Price per hour</Text>
              <Text style={styles.priceValue}>Rs {price.toLocaleString()}</Text>
            </View>
          )}

          {/* Sports chips */}
          {venue.sports && venue.sports.length > 0 && (
            <View style={styles.sportsRow}>
              {venue.sports.map((sport) => (
                <View key={sport} style={styles.sportChip}>
                  <Text style={styles.sportChipText}>{sport}</Text>
                </View>
              ))}
            </View>
          )}

          {/* Rating */}
          {venue.rating != null && Number(venue.rating) > 0 && (
            <View style={styles.ratingRow}>
              <Ionicons name="star" size={16} color="#F59E0B" />
              <Text style={styles.ratingText}>
                {Number(venue.rating).toFixed(1)} rating
                {venue.reviews_count ? ` · ${venue.reviews_count} reviews` : ''}
              </Text>
            </View>
          )}
        </View>

        {/* ── Date Selector ── */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Select Date</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.dateRow}>
            {days.map((d, i) => {
              const isSelected = formatDate(d) === formatDate(selectedDate);
              return (
                <TouchableOpacity
                  key={i}
                  style={[styles.dateChip, isSelected && styles.dateChipSelected]}
                  onPress={() => setSelectedDate(d)}
                >
                  <Text style={[styles.dateChipText, isSelected && styles.dateChipTextSelected]}>
                    {i === 0 ? 'Today' : formatDisplayDate(d)}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </View>

        {/* ── Slot Grid ── */}
        <View style={styles.section}>
          <View style={styles.slotHeader}>
            <Text style={styles.sectionTitle}>
              Available Slots — {formatDisplayDate(selectedDate)}
            </Text>
            {!loadingSlots && (
              <View style={[styles.availBadge, availableCount === 0 && styles.availBadgeEmpty]}>
                <Text style={styles.availBadgeText}>
                  {availableCount} free
                </Text>
              </View>
            )}
          </View>

          {loadingSlots ? (
            <View style={styles.slotsLoading}>
              <ActivityIndicator color="#16A34A" />
              <Text style={styles.loadingText}>Loading slots...</Text>
            </View>
          ) : slots.length === 0 ? (
            <View style={styles.noSlots}>
              <Text style={styles.noSlotsIcon}>📅</Text>
              <Text style={styles.noSlotsText}>No slots for this date</Text>
              <Text style={styles.noSlotsSubtext}>Try another date or ask the venue to publish availability.</Text>
            </View>
          ) : (
            <View style={styles.slotGrid}>
              {slots.map((slot) => (
                <SlotCard
                  key={slot.id}
                  slot={slot}
                  pricePerHour={price}
                  onBook={handleBook}
                />
              ))}
            </View>
          )}
        </View>

        {/* Legend */}
        <View style={styles.legend}>
          <View style={styles.legendItem}>
            <View style={[styles.legendDot, { backgroundColor: '#16A34A' }]} />
            <Text style={styles.legendText}>Available</Text>
          </View>
          <View style={styles.legendItem}>
            <View style={[styles.legendDot, { backgroundColor: '#EF4444' }]} />
            <Text style={styles.legendText}>Booked</Text>
          </View>
          <View style={styles.legendItem}>
            <View style={[styles.legendDot, { backgroundColor: '#94A3B8' }]} />
            <Text style={styles.legendText}>Blocked</Text>
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#F0FDF4' },
  loadingHeader: {
    backgroundColor: '#16A34A',
    paddingTop: 50,
    paddingBottom: 16,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  loadingBackBtn: {
    padding: 4,
  },
  loadingHeaderTitle: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: '800',
  },
  loadingScreen: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 },
  loadingText: { color: '#64748B', fontSize: 14 },

  // Photo header
  photoContainer: { position: 'relative', height: 240, backgroundColor: '#DCFCE7' },
  photo: { width: '100%', height: '100%' },
  photoPlaceholder: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  photoPlaceholderIcon: { fontSize: 64 },
  backBtn: {
    position: 'absolute', top: 48, left: 16,
    backgroundColor: 'rgba(0,0,0,0.45)',
    borderRadius: 20, padding: 8,
  },
  photoCounter: {
    position: 'absolute', top: 16, right: 16,
    backgroundColor: 'rgba(0,0,0,0.5)',
    paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12,
  },
  photoCounterText: { color: '#FFF', fontSize: 12, fontWeight: '700' },
  thumbRow: { position: 'absolute', bottom: 0, left: 0, right: 0, height: 56 },
  thumbContent: { paddingHorizontal: 12, gap: 6, alignItems: 'center', paddingBottom: 8 },
  thumb: { width: 48, height: 40, borderRadius: 6, borderWidth: 2, borderColor: 'transparent' },
  thumbActive: { borderColor: '#16A34A' },

  // Info card
  infoCard: {
    backgroundColor: '#FFFFFF', margin: 16, borderRadius: 16,
    padding: 16, borderWidth: 1, borderColor: '#E2E8F0',
    elevation: 1,
  },
  venueName: { fontSize: 20, fontWeight: '800', color: '#0F172A', marginBottom: 10 },
  infoRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 7, marginBottom: 6 },
  infoText: { fontSize: 13, color: '#64748B', flex: 1 },
  priceRow: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    backgroundColor: '#F0FDF4', borderRadius: 10, paddingHorizontal: 14, paddingVertical: 10,
    marginTop: 10, marginBottom: 6, borderWidth: 1, borderColor: '#DCFCE7',
  },
  priceLabel: { fontSize: 13, color: '#166534', fontWeight: '600' },
  priceValue: { fontSize: 18, color: '#15803D', fontWeight: '800' },
  sportsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 10 },
  sportChip: { backgroundColor: '#DCFCE7', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 8 },
  sportChipText: { fontSize: 12, color: '#166534', fontWeight: '700' },
  ratingRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 10 },
  ratingText: { fontSize: 13, color: '#92400E', fontWeight: '600' },

  mapButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 12,
    paddingVertical: 10,
    paddingHorizontal: 14,
    backgroundColor: '#F0FDF4',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#DCFCE7',
    alignSelf: 'flex-start',
  },
  mapButtonText: {
    fontSize: 13,
    color: '#16A34A',
    fontWeight: '700',
  },

  // Section
  section: { marginHorizontal: 16, marginBottom: 16 },
  sectionTitle: { fontSize: 16, fontWeight: '800', color: '#0F172A', marginBottom: 10 },

  // Date strip
  dateRow: { gap: 8, paddingBottom: 4 },
  dateChip: {
    paddingHorizontal: 14, paddingVertical: 8, borderRadius: 20,
    backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E2E8F0',
  },
  dateChipSelected: { backgroundColor: '#16A34A', borderColor: '#16A34A' },
  dateChipText: { fontSize: 13, color: '#475569', fontWeight: '600' },
  dateChipTextSelected: { color: '#FFFFFF' },

  // Slot grid
  slotHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 },
  availBadge: {
    backgroundColor: '#DCFCE7', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12,
  },
  availBadgeEmpty: { backgroundColor: '#FEF2F2' },
  availBadgeText: { fontSize: 12, color: '#166534', fontWeight: '700' },

  slotGrid: { gap: 8 },
  slotCard: {
    borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12,
    borderWidth: 1, flexDirection: 'row', alignItems: 'center',
    justifyContent: 'space-between',
  },
  slotAvailable: { backgroundColor: '#F0FDF4', borderColor: '#86EFAC' },
  slotBooked: { backgroundColor: '#FEF2F2', borderColor: '#FECACA', opacity: 0.8 },
  slotBlocked: { backgroundColor: '#F8FAFC', borderColor: '#E2E8F0', opacity: 0.7 },

  slotTimeRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  slotTime: { fontSize: 14, fontWeight: '700', color: '#0F172A' },
  slotTimeDim: { color: '#94A3B8' },
  slotArrow: { fontSize: 12, color: '#94A3B8' },

  slotBadgeRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  badgeAvailable: { backgroundColor: '#16A34A', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 },
  badgeAvailableText: { color: '#FFF', fontSize: 11, fontWeight: '700' },
  slotPrice: { fontSize: 13, color: '#166534', fontWeight: '700' },

  badgeBooked: { backgroundColor: '#FEE2E2', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 },
  badgeBookedText: { color: '#DC2626', fontSize: 11, fontWeight: '700' },

  badgeBlocked: { backgroundColor: '#F1F5F9', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 },
  badgeBlockedText: { color: '#64748B', fontSize: 11, fontWeight: '700' },

  slotsLoading: { alignItems: 'center', paddingVertical: 24, gap: 8 },
  noSlots: { alignItems: 'center', paddingVertical: 32 },
  noSlotsIcon: { fontSize: 40, marginBottom: 8 },
  noSlotsText: { fontSize: 15, fontWeight: '700', color: '#0F172A' },
  noSlotsSubtext: { fontSize: 12, color: '#64748B', marginTop: 4 },

  // Legend
  legend: {
    flexDirection: 'row', justifyContent: 'center', gap: 20,
    marginHorizontal: 16, marginBottom: 8,
    paddingVertical: 10, backgroundColor: '#FFFFFF',
    borderRadius: 12, borderWidth: 1, borderColor: '#E2E8F0',
  },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  legendDot: { width: 10, height: 10, borderRadius: 5 },
  legendText: { fontSize: 12, color: '#475569', fontWeight: '600' },
});
