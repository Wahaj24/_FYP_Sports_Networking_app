import {
  getSlotsByVenueAndDate,
  getVenueById,
  resolveVenueSlotForAction,
  subscribeToVenueSlots,
  formatVenueHours,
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
  FlatList,
  Linking,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from 'react-native';
import { useTheme } from '@/constants/theme';
import { LinearGradient } from 'expo-linear-gradient';
import { VenueDetailsSkeleton } from '@/components/ui/LoadingState';
import { useToast } from '@/hooks/useToast';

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
  const { theme, isDark } = useTheme();
  const styles = getStyles(theme, isDark);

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
            <Ionicons name="close-circle-outline" size={12} color={theme.danger} style={{ marginRight: 3 }} />
            <Text style={styles.badgeBookedText}>Booked</Text>
          </View>
        )}
        {isBlocked && (
          <View style={styles.badgeBlocked}>
            <Ionicons name="ban-outline" size={12} color={theme.mutedText} style={{ marginRight: 3 }} />
            <Text style={styles.badgeBlockedText}>Unavailable</Text>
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
  const { theme, isDark, gradients } = useTheme();
  const styles = getStyles(theme, isDark, gradients);
  const { showToast } = useToast();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [venue, setVenue] = useState<Venue | null>(null);
  const [slots, setSlots] = useState<VenueSlot[]>([]);
  const [selectedDate, setSelectedDate] = useState<Date>(new Date());
  const [loadingVenue, setLoadingVenue] = useState(true);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [photoIndex, setPhotoIndex] = useState(0);
  const [failedImages, setFailedImages] = useState<Record<number, boolean>>({});
  const { width } = useWindowDimensions();
  const days = getNext7Days();
  const unsubRef = useRef<(() => void) | null>(null);

  // Load venue
  useEffect(() => {
    if (!id) return;
    setLoadingVenue(true);
    getVenueById(id)
      .then((v) => {
        if (!v) {
          if (__DEV__) {
            console.error("[VenueDetail] Venue not found:", id);
          }
        }
        setVenue(v);
      })
      .catch(err => {
        if (__DEV__) {
          console.error("[VenueDetail] Failed to load venue:", err);
        }
      })
      .finally(() => {
        setLoadingVenue(false);
      });
  }, [id]);

  // Load slots & subscribe to realtime when venue or date changes
  useEffect(() => {
    if (!venue) return;
    const dateStr = formatDate(selectedDate);
    const isToday = dateStr === formatDate(new Date());

    // Unsubscribe from previous
    unsubRef.current?.();

    setLoadingSlots(true);
    getSlotsByVenueAndDate(venue.id, dateStr)
      .then((s) => {
        let filtered = s || [];
        if (isToday) {
          const now = new Date();
          const currentHour = now.getHours();
          const currentMinute = now.getMinutes();
          filtered = filtered.filter(slot => {
            const [hour, minute] = slot.start_time.split(':').map(Number);
            if (hour > currentHour) return true;
            if (hour === currentHour && minute > currentMinute) return true;
            return false;
          });
        }
        setSlots(filtered);
      })
      .catch(err => {
        if (__DEV__) {
          console.error("[VenueDetail] Failed to load slots:", err);
        }
        setSlots([]);
      })
      .finally(() => {
        setLoadingSlots(false);
      });

    // Realtime subscription
    unsubRef.current = subscribeToVenueSlots(venue.id, dateStr, (updated) => {
      let filtered = updated || [];
      if (isToday) {
        const now = new Date();
        const currentHour = now.getHours();
        const currentMinute = now.getMinutes();
        filtered = filtered.filter(slot => {
          const [hour, minute] = slot.start_time.split(':').map(Number);
          if (hour > currentHour) return true;
          if (hour === currentHour && minute > currentMinute) return true;
          return false;
        });
      }
      setSlots(filtered);
    });

    return () => { unsubRef.current?.(); };
  }, [venue, selectedDate]);

  const handleBook = async (slot: VenueSlot) => {
    // Check if slot start time is in the past
    const slotDateStr = slot.date; // e.g. "2026-05-24"
    const slotTimeStr = slot.start_time; // e.g. "12:00:00"
    const slotDateTime = new Date(`${slotDateStr}T${slotTimeStr}`);
    if (slotDateTime.getTime() < Date.now()) {
      showToast({ message: 'This time slot has already passed.', type: 'warning' });
      return;
    }

    const resolvedSlot = await resolveVenueSlotForAction(slot);
    if (!resolvedSlot) {
      showToast({ 
        message: 'This venue slot is not published yet.', 
        type: 'warning' 
      });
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
        showToast({ message: 'Location details are not fully available for this venue.', type: 'warning' });
        return;
      }
      query = encodeURIComponent(parts.join(' '));
    }

    const url = `https://www.google.com/maps/search/?api=1&query=${query}`;
    Linking.openURL(url).catch((err) => {
      if (__DEV__) {
        console.error("[VenueDetail] Could not open Maps:", err);
      }
      showToast({ message: 'Could not open Google Maps.', type: 'error' });
    });
  };

  if (loadingVenue || !venue) {
    return (
      <View style={[styles.screen, { backgroundColor: theme.background }]}>
        <View style={styles.loadingHeader}>
          <TouchableOpacity style={styles.loadingBackBtn} onPress={() => router.back()}>
            <Ionicons name="arrow-back" size={22} color={isDark ? theme.background : "#FFFFFF"} />
          </TouchableOpacity>
          <Text style={styles.loadingHeaderTitle}>Venue Details</Text>
          <View style={{ width: 22 }} />
        </View>
        <VenueDetailsSkeleton />
      </View>
    );
  }

  const photos = venue.photos?.filter(Boolean) || [];
  const price = Number(venue.price_per_hour) || 0;
  const availableCount = slots.filter((s) => s.status === 'available').length;

  const getVenueFallbackImage = (sports: string[] = []): string => {
    const s = sports.join(" ").toLowerCase();
    if (s.includes("foot") || s.includes("soccer")) {
      return "https://images.unsplash.com/photo-1508098682722-e99c43a406b2?auto=format&fit=crop&w=800&q=80"; // Soccer field
    }
    if (s.includes("cricket")) {
      return "https://images.unsplash.com/photo-1531415080290-b9b682e547ac?auto=format&fit=crop&w=800&q=80"; // Cricket ground
    }
    if (s.includes("badminton")) {
      return "https://images.unsplash.com/photo-1626224583764-f87db24ac4ea?auto=format&fit=crop&w=800&q=80"; // Badminton court
    }
    if (s.includes("tennis")) {
      return "https://images.unsplash.com/photo-1595435934249-5df7ed86e1c0?auto=format&fit=crop&w=800&q=80"; // Tennis court
    }
    if (s.includes("basket")) {
      return "https://images.unsplash.com/photo-1546519638-68e109498ffc?auto=format&fit=crop&w=800&q=80"; // Basketball court
    }
    return "https://images.unsplash.com/photo-1517649763962-0c623066013b?auto=format&fit=crop&w=800&q=80";
  };

  const galleryPhotos = photos.length > 0 ? photos : [getVenueFallbackImage(venue.sports)];

  return (
    <View style={styles.screen}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 40 }}>
        {/* Photo Header */}
        <View style={styles.photoContainer}>
          <ScrollView
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            nestedScrollEnabled
            scrollEventThrottle={16}
            onMomentumScrollEnd={(e) => {
              const index = Math.round(e.nativeEvent.contentOffset.x / width);
              setPhotoIndex(index);
            }}
          >
            {galleryPhotos.map((item, index) => {
              const isFailed = failedImages[index];
              if (isFailed) {
                return (
                  <LinearGradient
                    key={index}
                    colors={gradients.primary as any}
                    style={[styles.photo, { width }]}
                  />
                );
              }
              return (
                <Image
                  key={index}
                  source={{ uri: item }}
                  style={[styles.photo, { width }]}
                  contentFit="cover"
                  transition={300}
                  onError={() => {
                    setFailedImages(prev => ({ ...prev, [index]: true }));
                  }}
                />
              );
            })}
          </ScrollView>

          {/* Back button */}
          <TouchableOpacity style={styles.backBtn} onPress={() => router.back()}>
            <Ionicons name="arrow-back" size={20} color="#FFFFFF" />
          </TouchableOpacity>

          {/* Photo counter */}
          {galleryPhotos.length > 1 && (
            <View style={styles.photoCounter}>
              <Text style={styles.photoCounterText}>{photoIndex + 1} / {galleryPhotos.length}</Text>
            </View>
          )}

          {/* Dot indicator row */}
          {galleryPhotos.length > 1 && (
            <View style={styles.dotIndicatorRow}>
              {galleryPhotos.map((_, i) => (
                <View 
                  key={i} 
                  style={[
                    styles.dotIndicator, 
                    i === photoIndex ? styles.dotIndicatorActive : null
                  ]} 
                />
              ))}
            </View>
          )}
        </View>

        {/* Venue Info Card */}
        <View style={styles.infoCard}>
          <Text style={styles.venueName}>{venue.name}</Text>

          <View style={styles.infoRow}>
            <Ionicons name="location-outline" size={15} color={theme.mutedText} />
            <Text style={styles.infoText}>{venue.address}</Text>
          </View>

          <View style={styles.infoRow}>
            <Ionicons name="time-outline" size={15} color={theme.mutedText} />
            <Text style={styles.infoText}>{formatVenueHours(venue.open_time, venue.close_time, venue.hours)}</Text>
          </View>

          <TouchableOpacity 
            style={styles.mapButton} 
            onPress={openGoogleMaps}
            activeOpacity={0.7}
          >
            <Ionicons name="map-outline" size={16} color={theme.primary} />
            <Text style={styles.mapButtonText}>Open in Google Maps</Text>
          </TouchableOpacity>

          {venue.surface_type && (
            <View style={styles.infoRow}>
              <Ionicons name="layers-outline" size={15} color={theme.mutedText} />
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
              <Ionicons name="star" size={16} color={theme.warning} />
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
              if (isSelected) {
                return (
                  <TouchableOpacity
                    key={i}
                    onPress={() => setSelectedDate(d)}
                  >
                    <LinearGradient
                      colors={gradients.primary as any}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 0 }}
                      style={styles.dateChipSelectedGradient}
                    >
                      <Text style={styles.dateChipTextSelected}>
                        {i === 0 ? 'Today' : formatDisplayDate(d)}
                      </Text>
                    </LinearGradient>
                  </TouchableOpacity>
                );
              }
              return (
                <TouchableOpacity
                  key={i}
                  style={styles.dateChip}
                  onPress={() => setSelectedDate(d)}
                >
                  <Text style={styles.dateChipText}>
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
              <ActivityIndicator color={theme.primary} />
              <Text style={styles.loadingText}>Loading slots...</Text>
            </View>
          ) : slots.length === 0 ? (
            <View style={styles.noSlots}>
              <Ionicons name="calendar-outline" size={40} color={theme.mutedText} style={{ marginBottom: 8 }} />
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
            <View style={[styles.legendDot, { backgroundColor: theme.success }]} />
            <Text style={styles.legendText}>Available</Text>
          </View>
          <View style={styles.legendItem}>
            <View style={[styles.legendDot, { backgroundColor: theme.danger }]} />
            <Text style={styles.legendText}>Booked</Text>
          </View>
          <View style={styles.legendItem}>
            <View style={[styles.legendDot, { backgroundColor: theme.mutedText }]} />
            <Text style={styles.legendText}>Blocked</Text>
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

const getStyles = (theme: any, isDark: boolean, gradients?: any) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.background },
  loadingHeader: {
    backgroundColor: theme.primary,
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
    color: isDark ? theme.background : '#FFFFFF',
    fontSize: 18,
    fontWeight: '800',
  },
  loadingScreen: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, backgroundColor: theme.background },
  loadingText: { color: theme.mutedText, fontSize: 14 },

  // Photo header
  photoContainer: { position: 'relative', height: 240, backgroundColor: theme.softGreen },
  photo: { height: 240 },
  photoPlaceholder: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  photoPlaceholderIcon: { fontSize: 64 },
  backBtn: {
    position: 'absolute', top: 48, left: 16,
    backgroundColor: 'rgba(0,0,0,0.45)',
    borderRadius: 20, padding: 8,
    zIndex: 10,
  },
  photoCounter: {
    position: 'absolute', top: 48, right: 16,
    backgroundColor: 'rgba(0,0,0,0.5)',
    paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12,
    zIndex: 10,
  },
  photoCounterText: { color: '#FFF', fontSize: 12, fontWeight: '700' },
  thumbRow: { position: 'absolute', bottom: 0, left: 0, right: 0, height: 56 },
  thumbContent: { paddingHorizontal: 12, gap: 6, alignItems: 'center', paddingBottom: 8 },
  thumb: { width: 48, height: 40, borderRadius: 6, borderWidth: 2, borderColor: 'transparent' },
  thumbActive: { borderColor: theme.primary },

  dotIndicatorRow: {
    position: 'absolute',
    bottom: 12,
    left: 0,
    right: 0,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 6,
    zIndex: 10,
  },
  dotIndicator: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: 'rgba(255, 255, 255, 0.4)',
  },
  dotIndicatorActive: {
    backgroundColor: '#FFFFFF',
    width: 14,
    borderRadius: 3,
  },

  // Info card
  infoCard: {
    backgroundColor: theme.card, margin: 16, borderRadius: 20,
    padding: 18, borderWidth: 1, borderColor: theme.border,
    shadowColor: isDark ? "#000000" : "#1F2937",
    shadowOpacity: isDark ? 0.12 : 0.03,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 3,
  },
  venueName: { fontSize: 20, fontWeight: '800', color: theme.text, marginBottom: 10 },
  infoRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 7, marginBottom: 6 },
  infoText: { fontSize: 13, color: theme.mutedText, flex: 1 },
  priceRow: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    backgroundColor: theme.softGreen, borderRadius: 10, paddingHorizontal: 14, paddingVertical: 10,
    marginTop: 10, marginBottom: 6, borderWidth: 1, borderColor: theme.border,
  },
  priceLabel: { fontSize: 13, color: theme.success, fontWeight: '600' },
  priceValue: { fontSize: 18, color: theme.primary, fontWeight: '800' },
  sportsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 10 },
  sportChip: { backgroundColor: theme.softGreen, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 8 },
  sportChipText: { fontSize: 12, color: theme.success, fontWeight: '700' },
  ratingRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 10 },
  ratingText: { fontSize: 13, color: theme.warning, fontWeight: '600' },

  mapButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 12,
    paddingVertical: 10,
    paddingHorizontal: 14,
    backgroundColor: theme.softGreen,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: theme.border,
    alignSelf: 'flex-start',
  },
  mapButtonText: {
    fontSize: 13,
    color: theme.primary,
    fontWeight: '700',
  },

  // Section
  section: { marginHorizontal: 16, marginBottom: 16 },
  sectionTitle: { fontSize: 16, fontWeight: '800', color: theme.text, marginBottom: 10 },

  // Date strip
  dateRow: { gap: 8, paddingBottom: 4 },
  dateChip: {
    paddingHorizontal: 14, paddingVertical: 8, borderRadius: 20,
    backgroundColor: theme.card, borderWidth: 1, borderColor: theme.border,
  },
  dateChipSelected: { backgroundColor: theme.primary, borderColor: theme.primary },
  dateChipSelectedGradient: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
  },
  dateChipText: { fontSize: 13, color: theme.mutedText, fontWeight: '600' },
  dateChipTextSelected: { color: '#FFFFFF', fontWeight: '700' },

  // Slot grid
  slotHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 },
  availBadge: {
    backgroundColor: theme.softGreen, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12,
  },
  availBadgeEmpty: { backgroundColor: theme.danger + '22' },
  availBadgeText: { fontSize: 12, color: theme.success, fontWeight: '700' },

  slotGrid: { gap: 8 },
  slotCard: {
    borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12,
    borderWidth: 1, flexDirection: 'row', alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: theme.card,
    borderColor: theme.border,
  },
  slotAvailable: { backgroundColor: theme.softGreen, borderColor: theme.primary },
  slotBooked: { backgroundColor: theme.danger + '15', borderColor: theme.danger, opacity: 0.8 },
  slotBlocked: { backgroundColor: theme.chip, borderColor: theme.border, opacity: 0.7 },

  slotTimeRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  slotTime: { fontSize: 14, fontWeight: '700', color: theme.text },
  slotTimeDim: { color: theme.mutedText },
  slotArrow: { fontSize: 12, color: theme.mutedText },

  slotBadgeRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  badgeAvailable: { backgroundColor: theme.success, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 },
  badgeAvailableText: { color: '#FFF', fontSize: 11, fontWeight: '700' },
  slotPrice: { fontSize: 13, color: theme.success, fontWeight: '700' },

  badgeBooked: { backgroundColor: theme.danger + '22', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 },
  badgeBookedText: { color: theme.danger, fontSize: 11, fontWeight: '700' },

  badgeBlocked: { backgroundColor: theme.chip, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 },
  badgeBlockedText: { color: theme.mutedText, fontSize: 11, fontWeight: '700' },

  slotsLoading: { alignItems: 'center', paddingVertical: 24, gap: 8 },
  noSlots: { alignItems: 'center', paddingVertical: 32 },
  noSlotsIcon: { fontSize: 40, marginBottom: 8 },
  noSlotsText: { fontSize: 15, fontWeight: '700', color: theme.text },
  noSlotsSubtext: { fontSize: 12, color: theme.mutedText, marginTop: 4 },

  // Legend
  legend: {
    flexDirection: 'row', justifyContent: 'center', gap: 20,
    marginHorizontal: 16, marginBottom: 8,
    paddingVertical: 10, backgroundColor: theme.card,
    borderRadius: 12, borderWidth: 1, borderColor: theme.border,
  },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  legendDot: { width: 10, height: 10, borderRadius: 5 },
  legendText: { fontSize: 12, color: theme.mutedText, fontWeight: '600' },
});
