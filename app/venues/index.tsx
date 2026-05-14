import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'expo-router';
import { ActivityIndicator, FlatList, RefreshControl, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { getAllAvailableSports, getVenues, type Venue } from '@/services/venues';
import VenueCard from '@/components/VenueCard';

const facilityOptions = ['All', 'Indoor', 'Outdoor'] as const;

type FacilityOption = (typeof facilityOptions)[number];

export default function VenuesScreen() {
  const router = useRouter();
  const [venues, setVenues] = useState<Venue[]>([]);
  const [sports, setSports] = useState<string[]>([]);
  const [selectedSport, setSelectedSport] = useState<string | null>(null);
  const [selectedFacility, setSelectedFacility] = useState<FacilityOption>('All');
  const [searchText, setSearchText] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    loadVenues();
  }, []);

  const loadVenues = async () => {
    setError(null);
    setLoading(true);

    try {
      const venuesData = await getVenues();
      setVenues(venuesData);
    } catch (err: any) {
      console.error('Failed to load venues:', err);
      setError(err?.message || 'Unable to load venues');
    } finally {
      setLoading(false);
    }

    try {
      const sportsData = await getAllAvailableSports();
      setSports(sportsData);
    } catch (err: any) {
      console.warn('Failed to load sports filters:', err);
    }
  };

  const filteredVenues = useMemo(() => {
    return venues.filter((venue) => {
      const facilityFilter = selectedFacility.toLowerCase();
      const normalizedSports = [
        ...(venue.sports_supported || []),
        ...(venue.sports || []),
      ]
        .filter(Boolean)
        .map((item) => item.toLowerCase());

      if (selectedSport) {
        if (!normalizedSports.includes(selectedSport.toLowerCase())) {
          return false;
        }
      }

      if (facilityFilter !== 'all') {
        const facilities = (venue.facilities || [])
          .map((item) => item.toLowerCase());
        if (!facilities.includes(facilityFilter)) {
          return false;
        }
      }

      if (searchText.trim()) {
        const search = searchText.toLowerCase();
        const location = (venue.location || venue.address || '').toLowerCase();
        return (
          venue.name.toLowerCase().includes(search) ||
          location.includes(search) ||
          (venue.description || '').toLowerCase().includes(search)
        );
      }

      return true;
    });
  }, [venues, selectedSport, selectedFacility, searchText]);

  const onRefresh = async () => {
    setRefreshing(true);
    await loadVenues();
    setRefreshing(false);
  };

  const renderVenueCard = ({ item }: { item: Venue }) => (
    <VenueCard venue={item} onPress={() => router.push(`/venues/${item.id}` as any)} />
  );

  if (loading) {
    return (
      <View style={styles.container}>
        <View style={styles.header}>
          <Text style={styles.headerTitle}>Venues</Text>
          <Text style={styles.headerSubtitle}>Find sports facilities nearby</Text>
        </View>
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#16A34A" />
        </View>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Venues</Text>
        <Text style={styles.headerSubtitle}>{filteredVenues.length} facilities found</Text>
      </View>

      <View style={styles.searchSection}>
        <View style={styles.searchBar}>
          <Ionicons name="search" size={18} color="#999" />
          <TextInput
            style={styles.searchInput}
            placeholder="Search venue, location or facility"
            placeholderTextColor="#999"
            value={searchText}
            onChangeText={setSearchText}
          />
          {searchText ? (
            <TouchableOpacity onPress={() => setSearchText('')}>
              <Ionicons name="close-circle" size={18} color="#999" />
            </TouchableOpacity>
          ) : null}
        </View>
      </View>

      <View style={styles.filterSection}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterContent}>
          {['All', ...sports].map((sport) => {
            const active = selectedSport === sport;
            return (
              <TouchableOpacity
                key={sport}
                style={[styles.filterButton, active && styles.filterButtonActive]}
                onPress={() => setSelectedSport(active ? null : sport)}
              >
                <Text style={[styles.filterButtonText, active && styles.filterButtonTextActive]}>{sport}</Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      <View style={styles.subFilterSection}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterContent}>
          {facilityOptions.map((option) => {
            const active = selectedFacility === option;
            return (
              <TouchableOpacity
                key={option}
                style={[styles.filterButton, active && styles.filterButtonActive]}
                onPress={() => setSelectedFacility(option)}
              >
                <Text style={[styles.filterButtonText, active && styles.filterButtonTextActive]}>{option}</Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      {error ? <Text style={styles.errorText}>{error}</Text> : null}

      <FlatList
        data={filteredVenues}
        keyExtractor={(item) => item.id}
        renderItem={renderVenueCard}
        contentContainerStyle={styles.listContent}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={['#16A34A']} />}
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <MaterialCommunityIcons name="stadium" size={48} color="#CBD5E1" />
            <Text style={styles.emptyTitle}>No venues found</Text>
            <Text style={styles.emptySubtitle}>Try adjusting your filters or search terms.</Text>
          </View>
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  header: {
    backgroundColor: '#16A34A',
    paddingTop: 18,
    paddingBottom: 16,
    paddingHorizontal: 16,
  },
  headerTitle: {
    fontSize: 28,
    fontWeight: '800',
    color: '#FFFFFF',
    marginBottom: 4,
  },
  headerSubtitle: {
    fontSize: 14,
    color: 'rgba(255, 255, 255, 0.9)',
  },
  searchSection: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: '#FFFFFF',
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F1F5F9',
    borderRadius: 10,
    paddingHorizontal: 12,
    height: 44,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  searchInput: {
    flex: 1,
    marginHorizontal: 8,
    fontSize: 14,
    color: '#0F172A',
  },
  filterSection: {
    backgroundColor: '#FFFFFF',
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  subFilterSection: {
    backgroundColor: '#FFFFFF',
    paddingBottom: 10,
    paddingHorizontal: 12,
    borderTopWidth: 1,
    borderTopColor: '#E5E7EB',
  },
  filterContent: {
    paddingVertical: 8,
  },
  filterButton: {
    marginRight: 8,
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#D1D5DB',
    backgroundColor: '#FFFFFF',
  },
  filterButtonActive: {
    backgroundColor: '#16A34A',
    borderColor: '#16A34A',
  },
  filterButtonText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#475569',
  },
  filterButtonTextActive: {
    color: '#FFFFFF',
  },
  listContent: {
    paddingHorizontal: 12,
    paddingTop: 8,
    paddingBottom: 24,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  errorText: {
    color: '#B91C1C',
    paddingHorizontal: 16,
    marginTop: 10,
  },
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 80,
    paddingHorizontal: 18,
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#0F172A',
    marginTop: 14,
  },
  emptySubtitle: {
    color: '#64748B',
    fontSize: 13,
    marginTop: 6,
    textAlign: 'center',
  },
});
