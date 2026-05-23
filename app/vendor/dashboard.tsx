import { getMyVenues, getVendorStats } from '@/services/vendorService';
import type { Venue } from '@/services/venues';
import { supabase } from '@/utils/supabase';
import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';

type Stats = {
  totalVenues: number;
  todayBookings: number;
  totalBookings: number;
  totalRevenue: number;
};

const renderCalendarIcon = () => {
  const now = new Date();
  const month = now.toLocaleString('en-US', { month: 'short' }).toUpperCase();
  const day = now.getDate();
  return (
    <View style={styles.calendarIconContainer}>
      <View style={styles.calendarIconHeader}>
        <Text style={styles.calendarIconHeaderText}>{month}</Text>
      </View>
      <View style={styles.calendarIconBody}>
        <Text style={styles.calendarIconBodyText}>{day}</Text>
      </View>
    </View>
  );
};

export default function VendorDashboard() {
  const router = useRouter();
  const [venues, setVenues] = useState<Venue[]>([]);
  const [stats, setStats] = useState<Stats | null>(null);
  const [vendorName, setVendorName] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  const load = async () => {
    try {
      setLoading(true);
      const { data: { user }, error: userError } = await supabase.auth.getUser();
      if (userError || !user) {
        router.replace("/");
        return;
      }

      const { data: profile, error: profileError } = await supabase
        .from('profiles')
        .select('full_name, role')
        .eq('id', user.id)
        .single();

      if (profileError || !profile || profile.role !== 'vendor') {
        console.warn("[VendorDashboard] Not a vendor or profile error:", profileError);
        router.replace('/(tabs)/profile' as any);
        return;
      }

      setVendorName(profile.full_name || 'Vendor');

      const [venuesData, statsData] = await Promise.all([
        getMyVenues(),
        getVendorStats(user.id),
      ]);

      setVenues(venuesData || []);
      setStats(statsData);
    } catch (err) {
      console.error("[VendorDashboard] Unexpected error:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();

    // Unique channel name per mount — prevents "cannot add callbacks after subscribe()" error
    // which occurs when a static channel name is reused across component re-mounts (e.g. tab switches).
    const channelName = `vendor_dashboard:${Math.random().toString(36).slice(2)}`;

    const channel = supabase
      .channel(channelName)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'venue_bookings' },
        () => load()
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'venue_slots' },
        () => load()
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  const onRefresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  const filteredVenues = venues.filter((venue) => {
    const query = searchQuery.trim().toLowerCase();
    if (!query) return true;

    const matchesName = venue.name?.toLowerCase().includes(query);
    const matchesAddress = venue.address?.toLowerCase().includes(query);
    const matchesSports = (venue.sports || []).some((s) => s.toLowerCase().includes(query));

    return matchesName || matchesAddress || matchesSports;
  });

  if (loading) {
    return (
      <View style={styles.loadingScreen}>
        <ActivityIndicator size="large" color="#16A34A" />
        <Text style={styles.loadingText}>Loading dashboard...</Text>
      </View>
    );
  }

  return (
    <View style={styles.screen}>
      {/* Header — no back button since this renders inside the Home tab */}
      <View style={styles.header}>
        <View style={{ flex: 1, marginRight: 8 }}>
          <Text style={styles.headerTitle} numberOfLines={2}>
            Sports Matchmaking & Networking Platform
          </Text>
          <Text style={styles.headerSub}>
            Vendor Dashboard · Welcome back, {vendorName} 👋
          </Text>
        </View>
        <TouchableOpacity
          style={styles.headerAction}
          onPress={() => router.push('/vendor/bookings' as any)}
        >
          <Ionicons name="receipt-outline" size={22} color="#FFFFFF" />
        </TouchableOpacity>
      </View>

      <FlatList
        data={filteredVenues}
        keyExtractor={(v) => v.id}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={['#16A34A']} />}
        ListHeaderComponent={
          <>
            {/* Stats row */}
            {stats && (
              <View style={styles.statsGrid}>
                <View style={styles.statCard}>
                  <Text style={styles.statIcon}>🏟️</Text>
                  <Text style={styles.statValue}>{stats.totalVenues}</Text>
                  <Text style={styles.statLabel}>Venues</Text>
                </View>
                <View style={styles.statCard}>
                  {renderCalendarIcon()}
                  <Text style={styles.statValue}>{stats.todayBookings}</Text>
                  <Text style={styles.statLabel}>Today, {new Date().toLocaleString('en-US', { month: 'short', day: 'numeric' })}</Text>
                </View>
                <View style={styles.statCard}>
                  <Text style={styles.statIcon}>📋</Text>
                  <Text style={styles.statValue}>{stats.totalBookings}</Text>
                  <Text style={styles.statLabel}>Total</Text>
                </View>
                <View style={[styles.statCard, styles.statCardGreen]}>
                  <Text style={styles.statIcon}>💰</Text>
                  <Text style={[styles.statValue, { color: '#16A34A' }]}>
                    {stats.totalRevenue > 0 ? `Rs ${(stats.totalRevenue / 1000).toFixed(0)}k` : '0'}
                  </Text>
                  <Text style={styles.statLabel}>Revenue</Text>
                </View>
              </View>
            )}

            {/* Quick actions */}
            <View style={styles.actionRow}>
              <TouchableOpacity
                style={styles.actionBtn}
                onPress={() => router.push('/vendor/bookings' as any)}
              >
                <Ionicons name="receipt-outline" size={20} color="#16A34A" />
                <Text style={styles.actionBtnText}>All Bookings</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.actionBtn, styles.actionBtnTeal]}
                onPress={() => router.push('/vendor/add-venue' as any)}
              >
                <Ionicons name="add-circle-outline" size={20} color="#0F766E" />
                <Text style={[styles.actionBtnText, { color: '#0F766E' }]}>Add Venue</Text>
              </TouchableOpacity>
            </View>

            {/* Search Bar */}
            <View style={styles.searchBarContainer}>
              <Ionicons name="search-outline" size={18} color="#94A3B8" style={styles.searchIcon} />
              <TextInput
                placeholder="Search venues by name, location, or sport..."
                placeholderTextColor="#94A3B8"
                style={styles.searchInput}
                value={searchQuery}
                onChangeText={setSearchQuery}
              />
              {searchQuery.trim().length > 0 && (
                <TouchableOpacity onPress={() => setSearchQuery('')} style={styles.clearSearchBtn}>
                  <Ionicons name="close-circle" size={18} color="#94A3B8" />
                </TouchableOpacity>
              )}
            </View>

            <Text style={styles.sectionTitle}>Your Venues</Text>
          </>
        }
        renderItem={({ item }) => (
          <View style={styles.venueCard}>
            {/* Photo */}
            <View style={styles.venuePhoto}>
              {item.photos?.[0] ? (
                <Image source={{ uri: item.photos[0] }} style={{ flex: 1 }} contentFit="cover" />
              ) : (
                <View style={styles.photoPlaceholder}>
                  <Text style={{ fontSize: 32 }}>🏟️</Text>
                </View>
              )}
              <View style={styles.priceBadge}>
                <Text style={styles.priceBadgeText}>Rs {item.price_per_hour}/hr</Text>
              </View>
            </View>

            <View style={styles.venueBody}>
              <Text style={styles.venueName} numberOfLines={1}>{item.name}</Text>
              <Text style={styles.venueAddress} numberOfLines={1}>{item.address}</Text>

              <View style={styles.sportRow}>
                {(item.sports || []).slice(0, 3).map((s) => (
                  <View key={s} style={styles.sportChip}>
                    <Text style={styles.sportChipText}>{s}</Text>
                  </View>
                ))}
              </View>

              <View style={styles.venueBtnRow}>
                <TouchableOpacity
                  style={styles.manageSlotsBtn}
                  onPress={() => router.push(`/vendor/manage-slots?venueId=${item.id}` as any)}
                >
                  <Ionicons name="grid-outline" size={15} color="#FFFFFF" />
                  <Text style={styles.manageSlotsBtnText}>Manage Slots</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.editVenueBtn}
                  onPress={() => router.push(`/vendor/edit-venue?venueId=${item.id}` as any)}
                >
                  <Ionicons name="create-outline" size={15} color="#0F766E" />
                  <Text style={styles.editVenueBtnText}>Edit</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        )}
        ListEmptyComponent={
          searchQuery.trim() ? (
            <View style={styles.empty}>
              <Text style={styles.emptyIcon}>🏟️</Text>
              <Text style={styles.emptyTitle}>No venues found</Text>
              <Text style={styles.emptySubtitle}>Try adjusting your search or clear it to view all venues.</Text>
              <TouchableOpacity
                style={styles.emptyClearBtn}
                onPress={() => setSearchQuery('')}
              >
                <Ionicons name="close-circle-outline" size={18} color="#FFFFFF" />
                <Text style={styles.emptyClearBtnText}>Clear Search</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <View style={styles.empty}>
              <Text style={styles.emptyIcon}>🏟️</Text>
              <Text style={styles.emptyTitle}>No venues yet</Text>
              <Text style={styles.emptySubtitle}>Tap "Add Venue" above to register your first venue.</Text>
              <TouchableOpacity
                style={styles.emptyAddBtn}
                onPress={() => router.push('/vendor/add-venue' as any)}
              >
                <Ionicons name="add-circle-outline" size={18} color="#FFFFFF" />
                <Text style={styles.emptyAddBtnText}>Add Your First Venue</Text>
              </TouchableOpacity>
            </View>
          )
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#F0FDF4' },
  loadingScreen: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 },
  loadingText: { color: '#64748B', fontSize: 14 },

  header: {
    backgroundColor: '#16A34A', paddingTop: 50, paddingBottom: 16,
    paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center',
    justifyContent: 'space-between',
  },
  headerTitle: { color: '#FFFFFF', fontSize: 18, fontWeight: '800', textAlign: 'left' },
  headerSub: { color: 'rgba(255,255,255,0.8)', fontSize: 12, textAlign: 'left' },
  headerAction: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },

  listContent: { padding: 16, paddingBottom: 40 },

  statsGrid: { flexDirection: 'row', gap: 10, marginBottom: 16 },
  statCard: {
    flex: 1, backgroundColor: '#FFFFFF', borderRadius: 14, padding: 12,
    alignItems: 'center', borderWidth: 1, borderColor: '#E2E8F0',
    elevation: 1,
  },
  statCardGreen: { borderColor: '#DCFCE7', backgroundColor: '#F0FDF4' },
  statIcon: { fontSize: 20, marginBottom: 4 },
  statValue: { fontSize: 20, fontWeight: '800', color: '#0F172A' },
  statLabel: { fontSize: 11, color: '#64748B', marginTop: 2, textAlign: 'center' },

  calendarIconContainer: {
    width: 32,
    height: 34,
    borderRadius: 6,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
    marginBottom: 6,
    backgroundColor: '#FFFFFF',
  },
  calendarIconHeader: {
    backgroundColor: '#EF4444',
    width: '100%',
    paddingVertical: 1,
    alignItems: 'center',
  },
  calendarIconHeaderText: {
    color: '#FFFFFF',
    fontSize: 8,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  calendarIconBody: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  calendarIconBodyText: {
    color: '#0F172A',
    fontSize: 14,
    fontWeight: '800',
  },

  actionRow: { flexDirection: 'row', gap: 10, marginBottom: 20 },
  actionBtn: {
    flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    gap: 8, backgroundColor: '#DCFCE7', borderRadius: 12, paddingVertical: 12,
    borderWidth: 1, borderColor: '#86EFAC',
  },
  actionBtnText: { color: '#166534', fontWeight: '700', fontSize: 14 },

  sectionTitle: { fontSize: 17, fontWeight: '800', color: '#0F172A', marginBottom: 12 },

  venueCard: {
    backgroundColor: '#FFFFFF', borderRadius: 16, marginBottom: 14,
    overflow: 'hidden', borderWidth: 1, borderColor: '#E2E8F0',
    elevation: 2,
  },
  venuePhoto: { height: 140, position: 'relative' },
  photoPlaceholder: { flex: 1, backgroundColor: '#DCFCE7', alignItems: 'center', justifyContent: 'center' },
  priceBadge: {
    position: 'absolute', bottom: 10, left: 10,
    backgroundColor: '#16A34A', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 8,
  },
  priceBadgeText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },

  venueBody: { padding: 14 },
  venueName: { fontSize: 16, fontWeight: '800', color: '#0F172A', marginBottom: 4 },
  venueAddress: { fontSize: 12, color: '#64748B', marginBottom: 8 },
  sportRow: { flexDirection: 'row', gap: 6, flexWrap: 'wrap', marginBottom: 12 },
  sportChip: { backgroundColor: '#DCFCE7', paddingHorizontal: 9, paddingVertical: 4, borderRadius: 6 },
  sportChipText: { fontSize: 11, color: '#166534', fontWeight: '600' },

  manageSlotsBtn: {
    flex: 1,
    backgroundColor: '#16A34A', borderRadius: 10, paddingVertical: 10,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6,
  },
  manageSlotsBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 13 },

  venueBtnRow: { flexDirection: 'row', gap: 8 },
  editVenueBtn: {
    backgroundColor: '#F0FDF9',
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    borderWidth: 1,
    borderColor: '#99F6E4',
  },
  editVenueBtnText: { color: '#0F766E', fontWeight: '700', fontSize: 13 },

  actionBtnTeal: {
    backgroundColor: '#F0FDF9',
    borderColor: '#99F6E4',
  },

  empty: { alignItems: 'center', paddingTop: 60 },
  emptyIcon: { fontSize: 52, marginBottom: 12 },
  emptyTitle: { fontSize: 17, fontWeight: '800', color: '#0F172A' },
  emptySubtitle: { fontSize: 13, color: '#64748B', marginTop: 4, textAlign: 'center', marginHorizontal: 20 },
  emptyAddBtn: {
    marginTop: 16,
    backgroundColor: '#0F766E',
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 20,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  emptyAddBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 14 },
  searchBarContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    elevation: 1,
  },
  searchIcon: { marginRight: 8 },
  searchInput: {
    flex: 1,
    fontSize: 14,
    color: '#0F172A',
    padding: 0,
  },
  clearSearchBtn: { padding: 4 },
  emptyClearBtn: {
    marginTop: 16,
    backgroundColor: '#64748B',
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 20,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  emptyClearBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 14 },
});
