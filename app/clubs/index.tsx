import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  FlatList,
  Image,
  RefreshControl,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { Club } from '@/types/clubs';
import {
  getClubs,
  getClubMembershipStatus,
  requestJoinClub,
} from '@/services/clubs';
import { useTheme } from '@/constants/theme';
import { useToast } from '@/hooks/useToast';
import AppContainer from '@/components/ui/AppContainer';
import SearchBar from '@/components/ui/SearchBar';
import SectionHeader from '@/components/ui/SectionHeader';
import EmptyState from '@/components/ui/EmptyState';
import { ShimmerCard } from '@/components/ui/LoadingState';
import { ClubCard } from '@/components/ClubCard';

const SPORT_FILTERS = ['All', 'Football', 'Cricket', 'Tennis', 'Basketball', 'Badminton'];

export default function ClubsListScreen() {
  const router = useRouter();
  const { theme, typography, spacing } = useTheme();
  const { showToast, showErrorToast } = useToast();

  const [clubs, setClubs] = useState<Club[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [search, setSearch] = useState('');
  const [sportFilter, setSportFilter] = useState('All');
  const [cityFilter, setCityFilter] = useState('All Cities');
  const [statusMap, setStatusMap] = useState<Record<string, string | null>>({});
  const [joiningClubId, setJoiningClubId] = useState('');

  const loadMembershipStatuses = useCallback(async (items: Club[]) => {
    const entries = await Promise.all(
      items.map(async (club) => {
        const result = await getClubMembershipStatus(club.id);
        return [club.id, result.data] as const;
      })
    );

    setStatusMap(Object.fromEntries(entries));
  }, []);

  const loadClubs = useCallback(async (isRefresh = false) => {
    if (isRefresh) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }

    const selectedSport = sportFilter === 'All' ? undefined : sportFilter;
    const selectedCity = cityFilter === 'All Cities' ? undefined : cityFilter;
    const { data, error } = await getClubs({
      sport: selectedSport,
      city: selectedCity,
      search,
    });

    if (error) {
      showErrorToast(error, 'Could not load clubs right now.');
    }

    const nextClubs = data ?? [];
    setClubs(nextClubs);
    await loadMembershipStatuses(nextClubs);

    setLoading(false);
    setRefreshing(false);
  }, [cityFilter, loadMembershipStatuses, search, showErrorToast, sportFilter]);

  useEffect(() => {
    void loadClubs();
  }, [loadClubs]);

  const cityOptions = useMemo(() => {
    const cities = Array.from(new Set(clubs.map((club) => club.city).filter(Boolean)));
    return ['All Cities', ...cities];
  }, [clubs]);

  const featuredClub = clubs[0] ?? null;
  const remainingClubs = featuredClub ? clubs.slice(1) : clubs;

  const getJoinLabel = useCallback((clubId: string) => {
    const status = statusMap[clubId];
    if (status === 'approved') return 'Member';
    if (status === 'pending') return 'Request Pending';
    if (status === 'rejected') return 'Request Again';
    return 'Request to Join';
  }, [statusMap]);

  const handleJoin = useCallback(async (club: Club) => {
    setJoiningClubId(club.id);
    const { error } = await requestJoinClub(club.id);
    setJoiningClubId('');

    if (error) {
      showErrorToast(error, 'Unable to send join request.');
      return;
    }

    setStatusMap((current) => ({ ...current, [club.id]: 'pending' }));
    showToast({ type: 'success', message: 'Join request submitted' });
  }, [showErrorToast, showToast]);

  const renderChip = (label: string, isActive: boolean, onPress: () => void) => (
    <TouchableOpacity
      key={label}
      onPress={onPress}
      activeOpacity={0.86}
      style={[
        styles.filterChip,
        {
          backgroundColor: isActive ? theme.primary : theme.card,
          borderColor: isActive ? theme.primary : theme.border,
        },
      ]}
    >
      <Text
        style={[
          typography.chip,
          {
            color: isActive ? '#FFFFFF' : theme.text,
          },
        ]}
      >
        {label}
      </Text>
    </TouchableOpacity>
  );

  const renderHeader = () => (
    <View style={styles.headerContent}>
      <View style={styles.headerRow}>
        <TouchableOpacity onPress={() => router.back()} style={[styles.iconButton, { borderColor: theme.border, backgroundColor: theme.card }]}>
          <Ionicons name="arrow-back" size={22} color={theme.text} />
        </TouchableOpacity>
        <TouchableOpacity
          onPress={() => router.push('/my-clubs' as any)}
          style={[styles.linkButton, { backgroundColor: theme.softGreen }]}
        >
          <Text style={[typography.chip, { color: theme.primary }]}>My Clubs</Text>
        </TouchableOpacity>
      </View>

      <SectionHeader
        title="Clubs & Academies"
        subtitle="Join sports communities near you"
        style={{ marginTop: spacing.md }}
      />

      <SearchBar
        value={search}
        onChangeText={setSearch}
        placeholder="Search club name, sport, or city"
        style={{ marginBottom: spacing.md }}
      />

      <FlatList
        data={SPORT_FILTERS}
        horizontal
        keyExtractor={(item) => item}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.chipsRow}
        renderItem={({ item }) =>
          renderChip(item, sportFilter === item, () => {
            setSportFilter(item);
          })
        }
      />

      <FlatList
        data={cityOptions}
        horizontal
        keyExtractor={(item) => item}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={[styles.chipsRow, { paddingBottom: spacing.md }]}
        renderItem={({ item }) =>
          renderChip(item, cityFilter === item, () => {
            setCityFilter(item);
          })
        }
      />

      {featuredClub ? (
        <TouchableOpacity
          activeOpacity={0.92}
          onPress={() => router.push(`/clubs/${featuredClub.id}` as any)}
          style={[styles.featuredCard, { borderColor: theme.border }]}
        >
          <Image
            source={{ uri: featuredClub.cover_image_url || featuredClub.logo_url || 'https://images.unsplash.com/photo-1522778119026-d647f0596c20?auto=format&fit=crop&w=1200&q=80' }}
            style={styles.featuredImage}
          />
          <View style={styles.featuredOverlay} />
          <View style={styles.featuredContent}>
            <View style={[styles.featuredBadge, { backgroundColor: 'rgba(255,255,255,0.18)' }]}>
              <Ionicons name="sparkles" size={14} color="#FFFFFF" />
              <Text style={[typography.chip, { color: '#FFFFFF', marginLeft: 6 }]}>Featured Club</Text>
            </View>
            <Text style={[typography.headingLG, styles.featuredTitle]} numberOfLines={2}>
              {featuredClub.name}
            </Text>
            <Text style={[typography.bodyMD, styles.featuredSubtitle]} numberOfLines={2}>
              {featuredClub.description}
            </Text>
            <View style={styles.featuredStats}>
              <View style={styles.featuredStat}>
                <Ionicons name="location-outline" size={14} color="#D1FAE5" />
                <Text style={[typography.caption, styles.featuredStatText]}>
                  {featuredClub.city} · {featuredClub.venue_name || featuredClub.main_venue?.name}
                </Text>
              </View>
              <View style={styles.featuredStat}>
                <Ionicons name="people-outline" size={14} color="#D1FAE5" />
                <Text style={[typography.caption, styles.featuredStatText]}>
                  {featuredClub.current_members} members
                </Text>
              </View>
            </View>
          </View>
        </TouchableOpacity>
      ) : null}

      <SectionHeader
        title="Browse Clubs"
        subtitle="Explore active communities, academies, and training groups"
        style={{ marginTop: spacing.lg }}
      />
    </View>
  );

  return (
    <AppContainer scrollable={false} contentContainerStyle={{ paddingHorizontal: 0 }}>
      <View style={styles.container}>
        {loading ? (
          <View style={styles.loadingWrap}>
            {Array.from({ length: 4 }).map((_, index) => (
              <ShimmerCard key={index} style={{ marginHorizontal: 20, marginBottom: 12 }} />
            ))}
          </View>
        ) : (
          <FlatList
            data={remainingClubs}
            keyExtractor={(item) => item.id}
            ListHeaderComponent={renderHeader}
            contentContainerStyle={{ paddingBottom: 120 }}
            refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void loadClubs(true)} tintColor={theme.primary} />}
            renderItem={({ item }) => (
              <View style={{ paddingHorizontal: 20 }}>
                <ClubCard
                  club={item}
                  onPress={() => router.push(`/clubs/${item.id}` as any)}
                  onJoinPress={() => void handleJoin(item)}
                  joinLabel={joiningClubId === item.id ? 'Sending...' : getJoinLabel(item.id)}
                  joinDisabled={joiningClubId === item.id || statusMap[item.id] === 'approved' || statusMap[item.id] === 'pending'}
                />
              </View>
            )}
            ListEmptyComponent={
              <EmptyState
                iconName="business-outline"
                title="No clubs found"
                description="Try a different sport or city filter to discover more communities."
                actionLabel="Clear Search"
                onActionPress={() => {
                  setSearch('');
                  setSportFilter('All');
                  setCityFilter('All Cities');
                }}
                style={{ paddingHorizontal: 20, marginTop: 40 }}
              />
            }
          />
        )}
      </View>
    </AppContainer>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  loadingWrap: {
    paddingTop: 24,
  },
  headerContent: {
    paddingHorizontal: 20,
    paddingTop: 12,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  iconButton: {
    width: 42,
    height: 42,
    borderRadius: 21,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  linkButton: {
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  chipsRow: {
    paddingBottom: 10,
    gap: 10,
  },
  filterChip: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 10,
    marginRight: 10,
  },
  featuredCard: {
    height: 240,
    borderRadius: 26,
    overflow: 'hidden',
    marginTop: 6,
    borderWidth: 1,
  },
  featuredImage: {
    ...StyleSheet.absoluteFillObject,
    width: undefined,
    height: undefined,
  },
  featuredOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(6, 78, 59, 0.45)',
  },
  featuredContent: {
    flex: 1,
    justifyContent: 'flex-end',
    padding: 20,
  },
  featuredBadge: {
    alignSelf: 'flex-start',
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 8,
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  featuredTitle: {
    color: '#FFFFFF',
    fontWeight: '800',
  },
  featuredSubtitle: {
    color: 'rgba(255,255,255,0.92)',
    marginTop: 8,
    lineHeight: 20,
  },
  featuredStats: {
    marginTop: 14,
    gap: 8,
  },
  featuredStat: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  featuredStatText: {
    color: '#ECFDF5',
    marginLeft: 8,
  },
});
