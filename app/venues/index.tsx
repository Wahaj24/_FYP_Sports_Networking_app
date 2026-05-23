import { getAllAvailableSports, getAllVenueCities, getVenues, Venue } from '@/services/venues';
import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';

const SPORT_ICONS: Record<string, string> = {
  Football: '⚽',
  Cricket: '🏏',
  Tennis: '🎾',
  Basketball: '🏀',
  Badminton: '🏸',
  Swimming: '🏊',
  Volleyball: '🏐',
  Squash: '🎯',
  Golf: '⛳',
  Gym: '💪',
};

function VenueCard({ item, onPress }: { item: Venue; onPress: () => void }) {
  const photo = item.photos && item.photos.length > 0 ? item.photos[0] : null;

  return (
    <TouchableOpacity style={styles.card} activeOpacity={0.82} onPress={onPress}>
      {/* Image / Placeholder */}
      <View style={styles.cardImage}>
        {photo ? (
          <Image
            source={{ uri: photo }}
            style={styles.venuePhoto}
            contentFit="cover"
            transition={200}
          />
        ) : (
          <View style={styles.photoPlaceholder}>
            <Text style={styles.photoPlaceholderIcon}>🏟️</Text>
          </View>
        )}
        {/* Price badge */}
        {item.price_per_hour != null && Number(item.price_per_hour) > 0 && (
          <View style={styles.priceBadge}>
            <Text style={styles.priceText}>Rs {item.price_per_hour}/hr</Text>
          </View>
        )}
        {/* Rating overlay */}
        {item.rating != null && Number(item.rating) > 0 && (
          <View style={styles.ratingOverlay}>
            <Text style={styles.ratingOverlayText}>⭐ {Number(item.rating).toFixed(1)}</Text>
          </View>
        )}
      </View>

      {/* Info */}
      <View style={styles.cardBody}>
        <Text style={styles.venueName} numberOfLines={1}>{item.name}</Text>

        <View style={styles.metaRow}>
          <Ionicons name="location-outline" size={13} color="#64748B" />
          <Text style={styles.metaText} numberOfLines={1}>{item.address}</Text>
        </View>

        {item.hours && (
          <View style={styles.metaRow}>
            <Ionicons name="time-outline" size={13} color="#64748B" />
            <Text style={styles.metaText} numberOfLines={1}>{item.hours}</Text>
          </View>
        )}

        {/* Sports chips */}
        {item.sports && item.sports.length > 0 && (
          <View style={styles.sportsRow}>
            {item.sports.slice(0, 4).map((sport) => (
              <View key={sport} style={styles.sportChip}>
                <Text style={styles.sportChipText}>
                  {SPORT_ICONS[sport] ?? '🏅'} {sport}
                </Text>
              </View>
            ))}
            {item.sports.length > 4 && (
              <View style={[styles.sportChip, styles.sportChipMore]}>
                <Text style={styles.sportChipText}>+{item.sports.length - 4}</Text>
              </View>
            )}
          </View>
        )}

        {/* Book CTA */}
        <TouchableOpacity style={styles.bookBtn} onPress={onPress}>
          <Ionicons name="calendar-outline" size={14} color="#FFFFFF" />
          <Text style={styles.bookBtnText}>View & Book Slots</Text>
        </TouchableOpacity>
      </View>
    </TouchableOpacity>
  );
}

export default function VenuesScreen() {
  const router = useRouter();
  const [venues, setVenues] = useState<Venue[]>([]);
  const [sports, setSports] = useState<string[]>([]);
  const [cities, setCities] = useState<string[]>([]);
  const [selectedSport, setSelectedSport] = useState<string | null>(null);
  const [selectedCity, setSelectedCity] = useState<string | null>(null);
  const [searchText, setSearchText] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => { loadData(); }, []);

  const filteredVenues = useMemo(() => {
    let list = venues;
    if (selectedSport) list = list.filter((v) => v.sports?.includes(selectedSport));
    if (selectedCity) list = list.filter((v) => v.city === selectedCity);
    if (searchText.trim()) {
      const s = searchText.toLowerCase();
      list = list.filter(
        (v) =>
          v.name.toLowerCase().includes(s) ||
          v.address?.toLowerCase().includes(s)
      );
    }
    return list;
  }, [venues, selectedSport, selectedCity, searchText]);

  const loadData = async () => {
    try {
      setLoading(true);
      const venuesData = await getVenues();
      setVenues(venuesData);
      setLoading(false);

      // Load filter categories in the background
      Promise.all([
        getAllAvailableSports(),
        getAllVenueCities(),
      ])
        .then(([sportsData, citiesData]) => {
          setSports(sportsData);
          setCities(citiesData);
        })
        .catch((err) => {
          console.error('Failed to load filters in background:', err);
        });
    } catch (e) {
      console.error('Failed to load venues:', e);
      setLoading(false);
    }
  };

  const onRefresh = async () => {
    setRefreshing(true);
    await loadData();
    setRefreshing(false);
  };

  if (loading) {
    return (
      <View style={styles.container}>
        <View style={styles.header}>
          <Text style={styles.headerTitle}>Venues</Text>
          <Text style={styles.headerSubtitle}>Find Sports Facilities</Text>
        </View>
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#16A34A" />
          <Text style={styles.loadingText}>Loading venues...</Text>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <View>
          <Text style={styles.headerTitle}>Book a Venue</Text>
          <Text style={styles.headerSubtitle}>
            {filteredVenues.length} facilities in Lahore
          </Text>
        </View>
        <TouchableOpacity
          style={styles.myBookingsBtn}
          onPress={() => router.push('/my-bookings' as any)}
        >
          <Ionicons name="receipt-outline" size={18} color="#16A34A" />
          <Text style={styles.myBookingsBtnText}>My Bookings</Text>
        </TouchableOpacity>
      </View>

      {/* Search bar */}
      <View style={styles.searchContainer}>
        <View style={styles.searchBar}>
          <Ionicons name="search" size={16} color="#94A3B8" />
          <TextInput
            style={styles.searchInput}
            placeholder="Search venues..."
            placeholderTextColor="#94A3B8"
            value={searchText}
            onChangeText={setSearchText}
          />
          {searchText ? (
            <TouchableOpacity onPress={() => setSearchText('')}>
              <Ionicons name="close-circle" size={16} color="#94A3B8" />
            </TouchableOpacity>
          ) : null}
        </View>
      </View>

      {/* Sport filter chips */}
      {sports.length > 0 && (
        <View style={styles.filterSection}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterContent}>
            <TouchableOpacity
              style={[styles.filterChip, !selectedSport && styles.filterChipActive]}
              onPress={() => setSelectedSport(null)}
            >
              <Text style={[styles.filterChipText, !selectedSport && styles.filterChipTextActive]}>
                All Sports
              </Text>
            </TouchableOpacity>
            {sports.map((s) => (
              <TouchableOpacity
                key={s}
                style={[styles.filterChip, selectedSport === s && styles.filterChipActive]}
                onPress={() => setSelectedSport(selectedSport === s ? null : s)}
              >
                <Text style={[styles.filterChipText, selectedSport === s && styles.filterChipTextActive]}>
                  {SPORT_ICONS[s] ?? '🏅'} {s}
                </Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        </View>
      )}

      {/* Venue list */}
      <FlatList
        data={filteredVenues}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => (
          <VenueCard
            item={item}
            onPress={() => router.push(`/venues/${item.id}` as any)}
          />
        )}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={['#16A34A']} />
        }
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <Text style={styles.emptyIcon}>🏟️</Text>
            <Text style={styles.emptyTitle}>No venues found</Text>
            <Text style={styles.emptySubtitle}>Try adjusting your search filters</Text>
          </View>
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F0FDF4' },

  header: {
    backgroundColor: '#16A34A',
    paddingTop: 14,
    paddingBottom: 16,
    paddingHorizontal: 16,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
  },
  headerTitle: { fontSize: 26, fontWeight: '800', color: '#FFFFFF' },
  headerSubtitle: { fontSize: 13, color: 'rgba(255,255,255,0.85)', marginTop: 2 },

  myBookingsBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 20,
    gap: 6,
  },
  myBookingsBtnText: { color: '#16A34A', fontWeight: '700', fontSize: 12 },

  searchContainer: {
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#E5E7EB',
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F1F5F9',
    borderRadius: 10,
    paddingHorizontal: 12,
    height: 40,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 8,
  },
  searchInput: { flex: 1, fontSize: 14, color: '#0F172A' },

  filterSection: {
    backgroundColor: '#FFFFFF',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#E5E7EB',
  },
  filterContent: { paddingHorizontal: 12, gap: 8, flexDirection: 'row' },
  filterChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  filterChipActive: { backgroundColor: '#16A34A', borderColor: '#16A34A' },
  filterChipText: { fontSize: 12, color: '#475569', fontWeight: '600' },
  filterChipTextActive: { color: '#FFFFFF' },

  listContent: { padding: 12, paddingBottom: 32 },

  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    marginBottom: 14,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
  },
  cardImage: { position: 'relative', height: 160 },
  venuePhoto: { width: '100%', height: '100%' },
  photoPlaceholder: {
    flex: 1,
    backgroundColor: '#DCFCE7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  photoPlaceholderIcon: { fontSize: 48 },

  priceBadge: {
    position: 'absolute',
    bottom: 10,
    left: 10,
    backgroundColor: '#16A34A',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
  },
  priceText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },

  ratingOverlay: {
    position: 'absolute',
    top: 10,
    right: 10,
    backgroundColor: 'rgba(0,0,0,0.55)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  ratingOverlayText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },

  cardBody: { padding: 14 },
  venueName: { fontSize: 16, fontWeight: '800', color: '#0F172A', marginBottom: 6 },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 5, marginBottom: 4 },
  metaText: { fontSize: 12, color: '#64748B', flex: 1 },

  sportsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8, marginBottom: 12 },
  sportChip: {
    backgroundColor: '#DCFCE7',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 6,
  },
  sportChipMore: { backgroundColor: '#F1F5F9' },
  sportChipText: { fontSize: 11, color: '#166534', fontWeight: '600' },

  bookBtn: {
    backgroundColor: '#16A34A',
    borderRadius: 10,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginTop: 4,
  },
  bookBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 13 },

  loadingContainer: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 },
  loadingText: { color: '#64748B', fontSize: 14 },

  emptyContainer: { alignItems: 'center', justifyContent: 'center', paddingVertical: 60 },
  emptyIcon: { fontSize: 52, marginBottom: 12 },
  emptyTitle: { fontSize: 16, fontWeight: '700', color: '#0F172A' },
  emptySubtitle: { fontSize: 13, color: '#64748B', marginTop: 4 },
});
