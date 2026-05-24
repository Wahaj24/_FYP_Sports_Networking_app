import { generateDailySlots, getVendorSlots, subscribeToVendorSlots, toggleSlot } from '@/services/vendorService';
import type { Venue, VenueSlot } from '@/services/venues';
import { supabase } from '@/utils/supabase';
import { formatYMD } from '@/utils/dates';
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
import { useTheme } from '@/constants/theme';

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

function fmtDate(d: Date) { return formatYMD(d); }
function fmtDisplay(d: Date) {
  return d.toLocaleDateString('en-PK', { weekday: 'short', day: 'numeric', month: 'short' });
}

export default function ManageSlots() {
  const router = useRouter();
  const { theme, isDark } = useTheme();
  const styles = getStyles(theme, isDark);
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

  const getSelectedDateLabel = () => {
    const todayStr = fmtDate(new Date());
    const selectedStr = fmtDate(selectedDate);
    const formatted = selectedDate.toLocaleDateString('en-US', {
      weekday: 'long',
      month: 'short',
      day: 'numeric',
      year: 'numeric'
    });
    
    if (todayStr === selectedStr) {
      return `Today, ${formatted}`;
    }
    return formatted;
  };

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
      </View>

      <ScrollView showsVerticalScrollIndicator={false}>
        {/* Section 1: Venue Selector/Display Card */}
        {venue && (
          <View style={styles.venueSection}>
            <View style={styles.venueCardHeader}>
              <View style={styles.venueIconBg}>
                <Ionicons name="business" size={20} color={theme.primary} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.venueNameText}>{venue.name}</Text>
                <Text style={styles.venueAddressText} numberOfLines={1}>{venue.address}</Text>
              </View>
            </View>
          </View>
        )}

        {/* Section 2: Date Selector Section */}
        <View style={styles.dateSelectorSection}>
          <View style={styles.sectionHeaderRow}>
            <Ionicons name="calendar-number-outline" size={18} color={theme.primary} />
            <Text style={styles.sectionTitleText}>Select Date</Text>
          </View>
          <Text style={styles.selectedDateDisplay}>{getSelectedDateLabel()}</Text>
          
          <ScrollView 
            horizontal 
            showsHorizontalScrollIndicator={false} 
            style={styles.dateStrip} 
            contentContainerStyle={styles.dateStripContent}
          >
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
        </View>

        {/* Section 3: Status Summary Badges Section */}
        <View style={styles.statusBadgesSection}>
          <View style={[styles.statusBadgeCard, { backgroundColor: theme.success + '22', borderColor: theme.success + '44' }]}>
            <Text style={[styles.statusBadgeCount, { color: theme.success }]}>{available}</Text>
            <Text style={[styles.statusBadgeLabel, { color: theme.success }]}>Available</Text>
          </View>
          <View style={[styles.statusBadgeCard, { backgroundColor: theme.danger + '22', borderColor: theme.danger + '44' }]}>
            <Text style={[styles.statusBadgeCount, { color: theme.danger }]}>{booked}</Text>
            <Text style={[styles.statusBadgeLabel, { color: theme.danger }]}>Booked</Text>
          </View>
          <View style={[styles.statusBadgeCard, { backgroundColor: theme.chip, borderColor: theme.border }]}>
            <Text style={[styles.statusBadgeCount, { color: theme.mutedText }]}>{blocked}</Text>
            <Text style={[styles.statusBadgeLabel, { color: theme.mutedText }]}>Blocked</Text>
          </View>
        </View>

        {/* Section 4: Generate Slots Quick Actions Panel */}
        {slots.length > 0 && (
          <View style={styles.actionsPanel}>
            <View style={{ flex: 1 }}>
              <Text style={styles.actionsPanelTitle}>Slots Actions</Text>
              <Text style={styles.actionsPanelSub}>Re-initialize or fill slots for this date</Text>
            </View>
            <TouchableOpacity
              style={styles.actionGenerateButton}
              onPress={handleGenerate}
              disabled={generating}
            >
              {generating ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <>
                  <Ionicons name="refresh-circle-outline" size={18} color="#FFFFFF" />
                  <Text style={styles.actionGenerateButtonText}>Generate</Text>
                </>
              )}
            </TouchableOpacity>
          </View>
        )}

        {/* Section 5: Slots List/Grid Container */}
        <View style={styles.slotList}>
          {loading ? (
            <View style={styles.loadingBox}>
              <ActivityIndicator color={theme.primary} />
              <Text style={styles.loadingText}>Loading slots...</Text>
            </View>
          ) : slots.length === 0 ? (
            <View style={styles.emptyBox}>
              <View style={styles.emptyIconContainer}>
                <Ionicons name="calendar-outline" size={44} color={theme.primary} />
              </View>
              <Text style={styles.emptyTitle}>No slots for this date</Text>
              <Text style={styles.emptySubtitle}>
                Tap below to initialize hourly slots for {getSelectedDateLabel()}.
              </Text>
              
              <TouchableOpacity
                style={styles.emptyGenerateBtn}
                onPress={handleGenerate}
                disabled={generating}
              >
                {generating ? (
                  <ActivityIndicator color="#FFFFFF" size="small" />
                ) : (
                  <>
                    <Ionicons name="flash-outline" size={18} color="#FFFFFF" />
                    <Text style={styles.emptyGenerateBtnText}>Generate Daily Slots</Text>
                  </>
                )}
              </TouchableOpacity>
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
                    styles.slotCard,
                    isBooked && styles.slotCardBooked,
                    isBlocked && styles.slotCardBlocked,
                  ]}
                >
                  {/* Time Indicator */}
                  <View style={styles.slotTimeCol}>
                    <View style={styles.timeIconRow}>
                      <Ionicons 
                        name="time-outline" 
                        size={14} 
                        color={isBooked ? theme.danger : isBlocked ? theme.mutedText : theme.success} 
                      />
                      <Text style={[
                        styles.slotTimeStart,
                        isBooked && { color: theme.danger },
                        isBlocked && { color: theme.mutedText },
                        isAvailable && { color: theme.success }
                      ]}>
                        {formatTime(slot.start_time)}
                      </Text>
                    </View>
                    <Text style={styles.slotTimeEnd}>to {formatTime(slot.end_time)}</Text>
                  </View>

                  {/* Status Indicator */}
                  <View style={styles.slotDetailsCol}>
                    {isBooked ? (
                      <View style={statusStyleHelper().statusContent}>
                        <View style={[styles.badgeContainer, { backgroundColor: theme.danger + '22', borderColor: theme.danger + '44' }]}>
                          <View style={[styles.statusDot, { backgroundColor: theme.danger }]} />
                          <Text style={[styles.badgeLabelText, { color: theme.danger }]}>Booked</Text>
                        </View>
                        {slot.booking?.user?.full_name && (
                          <View style={styles.userRow}>
                            <Ionicons name="person-circle-outline" size={14} color={theme.mutedText} />
                            <Text style={styles.userNameText} numberOfLines={1}>
                              {slot.booking.user.full_name}
                            </Text>
                          </View>
                        )}
                      </View>
                    ) : isBlocked ? (
                      <View style={statusStyleHelper().statusContent}>
                        <View style={[styles.badgeContainer, { backgroundColor: theme.chip, borderColor: theme.border }]}>
                          <View style={[styles.statusDot, { backgroundColor: theme.mutedText }]} />
                          <Text style={[styles.badgeLabelText, { color: theme.mutedText }]}>Blocked</Text>
                        </View>
                        <Text style={styles.statusSubText}>Unavailable for booking</Text>
                      </View>
                    ) : (
                      <View style={statusStyleHelper().statusContent}>
                        <View style={[styles.badgeContainer, { backgroundColor: theme.success + '22', borderColor: theme.success + '44' }]}>
                          <View style={[styles.statusDot, { backgroundColor: theme.success }]} />
                          <Text style={[styles.badgeLabelText, { color: theme.success }]}>Available</Text>
                        </View>
                        <Text style={styles.statusSubText}>Open for bookings</Text>
                      </View>
                    )}
                  </View>

                  {/* Action button */}
                  {!isBooked && (
                    <TouchableOpacity
                      style={[
                        styles.slotActionButton,
                        isBlocked ? styles.slotActionUnblock : styles.slotActionBlock
                      ]}
                      onPress={() => handleToggle(slot)}
                      disabled={toggling}
                    >
                      {toggling ? (
                        <ActivityIndicator size="small" color="#FFFFFF" />
                      ) : (
                        <>
                          <Ionicons 
                            name={isBlocked ? "lock-open-outline" : "ban-outline"} 
                            size={14} 
                            color="#FFFFFF" 
                          />
                          <Text style={styles.slotActionButtonText}>
                            {isBlocked ? 'Unblock' : 'Block'}
                          </Text>
                        </>
                      )}
                    </TouchableOpacity>
                  )}
                </View>
              );
            })
          )}
        </View>
      </ScrollView>
    </View>
  );
}

// Inline style helper to avoid typescript warning about non-existent nested properties during fast development
const statusStyleHelper = () => ({
  statusContent: {
    alignItems: 'flex-start' as const,
    gap: 4,
  }
});

const getStyles = (theme: any, isDark: boolean) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.background },
  headerCenter: { flex: 1 },

  header: {
    backgroundColor: theme.primary, 
    paddingTop: 50, 
    paddingBottom: 14,
    paddingHorizontal: 16, 
    flexDirection: 'row', 
    alignItems: 'center', 
    gap: 12,
    borderBottomLeftRadius: 16,
    borderBottomRightRadius: 16,
    elevation: 4,
    shadowColor: theme.shadow,
    shadowOpacity: 0.1,
    shadowOffset: { width: 0, height: 2 },
    shadowRadius: 4,
  },
  headerTitle: { color: '#FFFFFF', fontSize: 18, fontWeight: '800' },
  headerSub: { color: 'rgba(255,255,255,0.9)', fontSize: 12, marginTop: 2 },

  // Venue Section
  venueSection: {
    backgroundColor: theme.card,
    marginHorizontal: 16,
    marginTop: 16,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: theme.border,
    shadowColor: theme.shadow,
    shadowOpacity: 0.04,
    shadowOffset: { width: 0, height: 2 },
    shadowRadius: 8,
    elevation: 2,
  },
  venueCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  venueIconBg: {
    width: 40,
    height: 40,
    borderRadius: 10,
    backgroundColor: theme.chip,
    alignItems: 'center',
    justifyContent: 'center',
  },
  venueNameText: {
    fontSize: 16,
    fontWeight: '800',
    color: theme.text,
  },
  venueAddressText: {
    fontSize: 12,
    color: theme.mutedText,
    marginTop: 2,
  },

  // Actions Panel
  actionsPanel: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.softGreen,
    borderWidth: 1,
    borderColor: theme.border,
    marginHorizontal: 16,
    marginTop: 12,
    padding: 12,
    borderRadius: 12,
    gap: 12,
  },
  actionsPanelTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: theme.text,
  },
  actionsPanelSub: {
    fontSize: 11,
    color: theme.mutedText,
    marginTop: 1,
  },
  actionGenerateButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: theme.primary,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    shadowColor: theme.shadow,
    shadowOpacity: 0.2,
    shadowOffset: { width: 0, height: 2 },
    shadowRadius: 4,
    elevation: 2,
  },
  actionGenerateButtonText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 12,
  },

  // Date Selector Section
  dateSelectorSection: {
    backgroundColor: theme.card,
    marginHorizontal: 16,
    marginTop: 12,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: theme.border,
    shadowColor: theme.shadow,
    shadowOpacity: 0.04,
    shadowOffset: { width: 0, height: 2 },
    shadowRadius: 8,
    elevation: 2,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  sectionTitleText: {
    fontSize: 14,
    fontWeight: '800',
    color: theme.text,
  },
  selectedDateDisplay: {
    fontSize: 16,
    fontWeight: '800',
    color: theme.primary,
    marginTop: 8,
    marginBottom: 12,
  },
  dateStrip: { 
    maxHeight: 44, 
    marginTop: 2 
  },
  dateStripContent: { 
    gap: 8, 
    flexDirection: 'row',
    paddingRight: 16,
  },
  dateChip: {
    paddingHorizontal: 14, 
    paddingVertical: 8, 
    borderRadius: 20,
    backgroundColor: theme.chip, 
    borderWidth: 1, 
    borderColor: theme.border,
    justifyContent: 'center',
    alignItems: 'center',
  },
  dateChipActive: { 
    backgroundColor: theme.primary, 
    borderColor: theme.primary,
    shadowColor: theme.shadow,
    shadowOpacity: 0.2,
    shadowOffset: { width: 0, height: 2 },
    shadowRadius: 4,
    elevation: 2,
  },
  dateChipText: { 
    fontSize: 12, 
    color: theme.mutedText, 
    fontWeight: '700' 
  },
  dateChipTextActive: { 
    color: '#FFFFFF' 
  },

  // Status Badges Bar
  statusBadgesSection: {
    flexDirection: 'row',
    gap: 8,
    marginHorizontal: 16,
    marginTop: 12,
  },
  statusBadgeCard: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    paddingHorizontal: 8,
    borderRadius: 12,
    borderWidth: 1,
    shadowColor: theme.shadow,
    shadowOpacity: 0.02,
    shadowOffset: { width: 0, height: 1 },
    shadowRadius: 2,
    elevation: 1,
  },
  statusBadgeCount: {
    fontSize: 16,
    fontWeight: '800',
  },
  statusBadgeLabel: {
    fontSize: 11,
    fontWeight: '700',
  },

  // Slots List
  slotList: { 
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 40 
  },
  slotCard: {
    flexDirection: 'row', 
    alignItems: 'center', 
    gap: 12,
    backgroundColor: theme.card, 
    borderRadius: 16, 
    padding: 16,
    marginBottom: 10, 
    borderWidth: 1, 
    borderColor: theme.border,
    shadowColor: theme.shadow,
    shadowOpacity: 0.03,
    shadowOffset: { width: 0, height: 2 },
    shadowRadius: 4,
    elevation: 1,
  },
  slotCardBooked: { 
    backgroundColor: theme.danger + '11', 
    borderColor: theme.danger + '33' 
  },
  slotCardBlocked: { 
    backgroundColor: theme.chip, 
    borderColor: theme.border, 
  },
  slotTimeCol: { 
    width: 90 
  },
  timeIconRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  slotTimeStart: { 
    fontSize: 14, 
    fontWeight: '800', 
    color: theme.text 
  },
  slotTimeEnd: { 
    fontSize: 11, 
    color: theme.mutedText, 
    marginTop: 2,
    marginLeft: 18,
  },
  slotDetailsCol: { 
    flex: 1 
  },
  badgeContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 0.5,
  },
  statusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  badgeLabelText: {
    fontSize: 10,
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: 0.3,
  },
  userNameText: {
    fontSize: 12,
    fontWeight: '700',
    color: theme.text,
  },
  userRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 2,
  },
  statusSubText: {
    fontSize: 11,
    color: theme.mutedText,
    marginTop: 2,
  },
  slotActionButton: { 
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 12, 
    paddingVertical: 8, 
    borderRadius: 8, 
    minWidth: 80, 
  },
  slotActionBlock: { 
    backgroundColor: theme.danger 
  },
  slotActionUnblock: { 
    backgroundColor: theme.primary 
  },
  slotActionButtonText: { 
    color: '#FFFFFF', 
    fontWeight: '800', 
    fontSize: 12 
  },

  loadingBox: { alignItems: 'center', paddingVertical: 60, gap: 12 },
  loadingText: { color: theme.mutedText, fontSize: 14, fontWeight: '600' },
  
  // Empty State
  emptyBox: { 
    alignItems: 'center', 
    backgroundColor: theme.card,
    borderRadius: 20,
    padding: 32,
    marginTop: 24,
    borderWidth: 1,
    borderColor: theme.border,
    shadowColor: theme.shadow,
    shadowOpacity: 0.04,
    shadowOffset: { width: 0, height: 4 },
    shadowRadius: 12,
    elevation: 3,
  },
  emptyIconContainer: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: theme.chip,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
    borderWidth: 1,
    borderColor: theme.border,
  },
  emptyTitle: { fontSize: 16, fontWeight: '800', color: theme.text },
  emptySubtitle: { 
    fontSize: 13, 
    color: theme.mutedText, 
    marginTop: 6, 
    textAlign: 'center', 
    lineHeight: 18,
    marginBottom: 20,
  },
  emptyGenerateBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: theme.primary,
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 12,
    shadowColor: theme.shadow,
    shadowOpacity: 0.25,
    shadowOffset: { width: 0, height: 4 },
    shadowRadius: 8,
    elevation: 3,
  },
  emptyGenerateBtnText: {
    color: '#FFFFFF',
    fontWeight: '800',
    fontSize: 14,
  },
});
