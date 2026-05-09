import { getAllAvailableSports, getVenues, Venue } from '@/services/venues';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Linking,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View
} from 'react-native';

export default function VenuesScreen() {
  const [venues, setVenues] = useState<Venue[]>([]);
  const [filteredVenues, setFilteredVenues] = useState<Venue[]>([]);
  const [sports, setSports] = useState<string[]>([]);
  const [selectedSport, setSelectedSport] = useState<string | null>(null);
  const [searchText, setSearchText] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    loadVenues();
  }, []);

  useEffect(() => {
    filterVenues();
  }, [venues, selectedSport, searchText]);

  const loadVenues = async () => {
    try {
      setLoading(true);
      const [venuesData, sportsData] = await Promise.all([
        getVenues(),
        getAllAvailableSports(),
      ]);
      setVenues(venuesData);
      setSports(sportsData);
    } catch (error) {
      console.error('Failed to load venues:', error);
    } finally {
      setLoading(false);
    }
  };

  const onRefresh = async () => {
    setRefreshing(true);
    await loadVenues();
    setRefreshing(false);
  };

  const filterVenues = () => {
    let filtered = venues;

    if (selectedSport) {
      filtered = filtered.filter(
        (v) => v.sports && v.sports.includes(selectedSport)
      );
    }

    if (searchText) {
      const search = searchText.toLowerCase();
      filtered = filtered.filter(
        (v) =>
          v.name.toLowerCase().includes(search) ||
          v.address.toLowerCase().includes(search) ||
          (v.phone && v.phone.includes(search))
      );
    }

    setFilteredVenues(filtered);
  };

  const renderVenueCard = ({ item }: { item: Venue }) => (
    <TouchableOpacity 
      style={styles.venueCard} 
      activeOpacity={0.7}
      onPress={() => {
        if (item.google_maps_url) {
          Linking.openURL(item.google_maps_url);
        }
      }}
    >
      <View style={styles.cardContent}>
        <View style={styles.cardHeader}>
          <View style={styles.titleSection}>
            <Text style={styles.venueName} numberOfLines={2}>
              {item.name}
            </Text>
            {item.rating && (
              <View style={styles.ratingBadge}>
                <Ionicons name="star" size={14} color="#FFB800" />
                <Text style={styles.ratingText}>{item.rating}</Text>
              </View>
            )}
          </View>
        </View>

        {item.reviews_count && (
          <Text style={styles.reviewCount}>
            ({item.reviews_count} reviews)
          </Text>
        )}

        {item.google_maps_url ? (
          <TouchableOpacity
            style={styles.addressRow}
            activeOpacity={0.7}
            onPress={() => Linking.openURL(item.google_maps_url!)}
          >
            <Ionicons name="location" size={14} color="#666" />
            <Text style={styles.address} numberOfLines={1}>
              {item.address}
            </Text>
          </TouchableOpacity>
        ) : (
          <View style={styles.addressRow}>
            <Ionicons name="location" size={14} color="#666" />
            <Text style={styles.address} numberOfLines={1}>
              {item.address}
            </Text>
          </View>
        )}

        {item.phone && (
          <View style={styles.phoneRow}>
            <Ionicons name="call" size={14} color="#666" />
            <Text style={styles.phone}>{item.phone}</Text>
          </View>
        )}

        {item.hours && (
          <View style={styles.hoursRow}>
            <Ionicons name="time" size={14} color="#666" />
            <Text style={styles.hours} numberOfLines={1}>
              {item.hours}
            </Text>
          </View>
        )}

        {item.sports && item.sports.length > 0 && (
          <View style={styles.sportsContainer}>
            {item.sports.slice(0, 3).map((sport, idx) => (
              <View key={idx} style={styles.sportBadge}>
                <Text style={styles.sportText}>{sport}</Text>
              </View>
            ))}
            {item.sports.length > 3 && (
              <View style={styles.sportBadge}>
                <Text style={styles.sportText}>
                  +{item.sports.length - 3}
                </Text>
              </View>
            )}
          </View>
        )}

        {item.google_maps_url && (
          <TouchableOpacity
            style={styles.mapsButton}
            onPress={() => Linking.openURL(item.google_maps_url!)}
          >
            <MaterialCommunityIcons
              name="google-maps"
              size={16}
              color="#16A34A"
            />
            <Text style={styles.mapsButtonText}>View on Maps</Text>
          </TouchableOpacity>
        )}
      </View>
    </TouchableOpacity>
  );

  const renderSportFilter = ({ item }: { item: string }) => (
    <TouchableOpacity
      style={[
        styles.sportFilterButton,
        selectedSport === item && styles.sportFilterButtonActive,
      ]}
      onPress={() =>
        setSelectedSport(selectedSport === item ? null : item)
      }
    >
      <Text
        style={[
          styles.sportFilterText,
          selectedSport === item && styles.sportFilterTextActive,
        ]}
      >
        {item}
      </Text>
    </TouchableOpacity>
  );

  if (loading) {
    return (
      <View style={styles.container}>
        <View style={styles.header}>
          <Text style={styles.headerTitle}>Venues</Text>
          <Text style={styles.headerSubtitle}>Find Sports Facilities</Text>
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
        <Text style={styles.headerSubtitle}>
          {filteredVenues.length} facilities found
        </Text>
      </View>

      <View style={styles.searchSection}>
        <View style={styles.searchBar}>
          <Ionicons name="search" size={18} color="#999" />
          <TextInput
            style={styles.searchInput}
            placeholder="Search venues..."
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

      {sports.length > 0 && (
        <View style={styles.filterSection}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.filterContent}
          >
            {sports.map((sport) => (
              <TouchableOpacity
                key={sport}
                style={[
                  styles.sportFilterButton,
                  selectedSport === sport &&
                    styles.sportFilterButtonActive,
                ]}
                onPress={() =>
                  setSelectedSport(selectedSport === sport ? null : sport)
                }
              >
                <Text
                  style={[
                    styles.sportFilterText,
                    selectedSport === sport &&
                      styles.sportFilterTextActive,
                  ]}
                >
                  {sport}
                </Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        </View>
      )}

      <FlatList
        data={filteredVenues}
        keyExtractor={(item) => item.id}
        renderItem={renderVenueCard}
        contentContainerStyle={styles.listContent}
        scrollIndicatorInsets={{ right: 1 }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            colors={['#16A34A']}
          />
        }
        ListEmptyState={
          <View style={styles.emptyContainer}>
            <MaterialCommunityIcons
              name="stadium"
              size={48}
              color="#CCC"
            />
            <Text style={styles.emptyText}>No venues found</Text>
            <Text style={styles.emptySubtext}>
              Try adjusting your filters
            </Text>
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
    paddingTop: 12,
    paddingBottom: 16,
    paddingHorizontal: 16,
  },
  headerTitle: {
    fontSize: 28,
    fontWeight: '800',
    color: '#FFF',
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
    height: 40,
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
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#E5E7EB',
  },
  filterContent: {
    paddingHorizontal: 12,
    paddingVertical: 4,
  },
  sportFilterButton: {
    marginHorizontal: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#D1FAE5',
  },
  sportFilterButtonActive: {
    backgroundColor: '#16A34A',
    borderColor: '#16A34A',
  },
  sportFilterText: {
    fontSize: 12,
    color: '#166534',
    fontWeight: '600',
  },
  sportFilterTextActive: {
    color: '#FFFFFF',
  },
  listContent: {
    paddingHorizontal: 12,
    paddingVertical: 12,
  },
  venueCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    overflow: 'hidden',
    marginBottom: 12,
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  photoSection: {
    position: 'relative',
    width: '100%',
    height: 180,
    backgroundColor: '#F1F5F9',
  },
  venuePhoto: {
    width: '100%',
    height: '100%',
    resizeMode: 'cover',
  },
  photoCount: {
    position: 'absolute',
    bottom: 8,
    right: 8,
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  photoCountText: {
    color: '#FFF',
    fontSize: 12,
    fontWeight: '600',
  },
  cardContent: {
    padding: 14,
  },
  cardHeader: {
    marginBottom: 6,
  },
  titleSection: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  venueName: {
    flex: 1,
    fontSize: 16,
    fontWeight: '700',
    color: '#0F172A',
    marginRight: 8,
  },
  ratingBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FEFCE8',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  ratingText: {
    marginLeft: 4,
    fontSize: 12,
    fontWeight: '600',
    color: '#CA8A04',
  },
  reviewCount: {
    fontSize: 11,
    color: '#64748B',
    marginBottom: 6,
  },
  addressRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: 6,
  },
  address: {
    marginLeft: 6,
    fontSize: 12,
    color: '#64748B',
    flex: 1,
  },
  phoneRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 6,
  },
  phone: {
    marginLeft: 6,
    fontSize: 12,
    color: '#64748B',
  },
  hoursRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
  },
  hours: {
    marginLeft: 6,
    fontSize: 12,
    color: '#64748B',
    flex: 1,
  },
  sportsContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginVertical: 8,
  },
  sportBadge: {
    backgroundColor: '#DCFCE7',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    marginRight: 6,
    marginBottom: 4,
  },
  sportText: {
    fontSize: 11,
    color: '#166534',
    fontWeight: '600',
  },
  mapsButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#DCFCE7',
    paddingVertical: 10,
    borderRadius: 10,
    marginTop: 8,
    borderWidth: 1,
    borderColor: '#16A34A',
  },
  mapsButtonText: {
    marginLeft: 6,
    fontSize: 12,
    fontWeight: '600',
    color: '#166534',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 48,
  },
  emptyText: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0F172A',
    marginTop: 12,
  },
  emptySubtext: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 4,
  },
});
