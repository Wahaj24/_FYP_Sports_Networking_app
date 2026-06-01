import React, { useCallback, useEffect, useState } from 'react';
import {
  FlatList,
  Image,
  RefreshControl,
  StyleSheet,
  Switch,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { Coach } from '@/types/coaches';
import { getCoaches } from '@/services/coaches';
import { useTheme } from '@/constants/theme';
import { useToast } from '@/hooks/useToast';
import AppContainer from '@/components/ui/AppContainer';
import SearchBar from '@/components/ui/SearchBar';
import SectionHeader from '@/components/ui/SectionHeader';
import EmptyState from '@/components/ui/EmptyState';
import { ShimmerCard } from '@/components/ui/LoadingState';
import { CoachCard } from '@/components/CoachCard';

const SPORT_FILTERS = ['All', 'Football', 'Cricket', 'Tennis', 'Basketball', 'Badminton'];
const RATING_FILTERS = [
  { label: 'All Ratings', value: 0 },
  { label: '4.5+', value: 4.5 },
  { label: '4.8+', value: 4.8 },
];

export default function CoachesListScreen() {
  const router = useRouter();
  const { theme, typography, spacing, isDark } = useTheme();
  const { showErrorToast } = useToast();

  const [coaches, setCoaches] = useState<Coach[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [search, setSearch] = useState('');
  const [sportFilter, setSportFilter] = useState('All');
  const [verifiedOnly, setVerifiedOnly] = useState(false);
  const [ratingFilter, setRatingFilter] = useState(0);

  const loadCoaches = useCallback(async (isRefresh = false) => {
    if (isRefresh) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }

    const { data, error } = await getCoaches({
      sport: sportFilter === 'All' ? undefined : sportFilter,
      verifiedOnly,
      search,
      minRating: ratingFilter || undefined,
    });

    if (error) {
      showErrorToast(error, 'Could not load coaches right now.');
    }

    setCoaches(data ?? []);
    setLoading(false);
    setRefreshing(false);
  }, [ratingFilter, search, showErrorToast, sportFilter, verifiedOnly]);

  useEffect(() => {
    void loadCoaches();
  }, [loadCoaches]);

  const featuredCoach = coaches[0] ?? null;
  const remainingCoaches = featuredCoach ? coaches.slice(1) : coaches;

  const renderHeader = () => (
    <View style={styles.headerContent}>
      <View style={styles.headerRow}>
        <TouchableOpacity onPress={() => router.back()} style={[styles.iconButton, { borderColor: theme.border, backgroundColor: theme.card }]}>
          <Ionicons name="arrow-back" size={22} color={theme.text} />
        </TouchableOpacity>
        <TouchableOpacity
          onPress={() => router.push('/my-coach-bookings' as any)}
          style={[styles.linkButton, { backgroundColor: isDark ? 'rgba(14,165,233,0.18)' : 'rgba(14,165,233,0.12)' }]}
        >
          <Text style={[typography.chip, { color: theme.secondary }]}>My Bookings</Text>
        </TouchableOpacity>
      </View>

      <SectionHeader
        title="Find Coaches"
        subtitle="Train with verified sports mentors"
        style={{ marginTop: spacing.md }}
      />

      <SearchBar
        value={search}
        onChangeText={setSearch}
        placeholder="Search coach name, sport, or city"
        style={{ marginBottom: spacing.md }}
      />

      <FlatList
        data={SPORT_FILTERS}
        horizontal
        keyExtractor={(item) => item}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.chipsRow}
        renderItem={({ item }) => (
          <TouchableOpacity
            onPress={() => setSportFilter(item)}
            style={[
              styles.filterChip,
              {
                backgroundColor: sportFilter === item ? theme.primary : theme.card,
                borderColor: sportFilter === item ? theme.primary : theme.border,
              },
            ]}
          >
            <Text style={[typography.chip, { color: sportFilter === item ? '#FFFFFF' : theme.text }]}>{item}</Text>
          </TouchableOpacity>
        )}
      />

      <View style={[styles.toolsRow, { marginBottom: spacing.md }]}>
        <View style={[styles.switchCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
          <View style={{ flex: 1 }}>
            <Text style={[typography.bodyMD, { color: theme.text, fontWeight: '700' }]}>Verified only</Text>
            <Text style={[typography.caption, { color: theme.mutedText, marginTop: 3 }]}>Show trusted coaching profiles first</Text>
          </View>
          <Switch value={verifiedOnly} onValueChange={setVerifiedOnly} trackColor={{ true: theme.primary, false: theme.border }} />
        </View>
      </View>

      <FlatList
        data={RATING_FILTERS}
        horizontal
        keyExtractor={(item) => item.label}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.chipsRow}
        renderItem={({ item }) => (
          <TouchableOpacity
            onPress={() => setRatingFilter(item.value)}
            style={[
              styles.filterChip,
              {
                backgroundColor: ratingFilter === item.value ? theme.secondary : theme.card,
                borderColor: ratingFilter === item.value ? theme.secondary : theme.border,
              },
            ]}
          >
            <Text style={[typography.chip, { color: ratingFilter === item.value ? '#FFFFFF' : theme.text }]}>{item.label}</Text>
          </TouchableOpacity>
        )}
      />

      {featuredCoach ? (
        <TouchableOpacity
          activeOpacity={0.92}
          onPress={() => router.push(`/coaches/${featuredCoach.id}` as any)}
          style={[styles.featuredCard, { borderColor: theme.border }]}
        >
          <Image
            source={{ uri: featuredCoach.avatar_url || featuredCoach.profiles?.avatar_url || 'https://images.unsplash.com/photo-1517649763962-0c623066013b?auto=format&fit=crop&w=1000&q=80' }}
            style={styles.featuredImage}
          />
          <View style={styles.featuredOverlay} />
          <View style={styles.featuredContent}>
            <View style={styles.featuredBadge}>
              <Ionicons name="sparkles" size={14} color="#FFFFFF" />
              <Text style={[typography.chip, { color: '#FFFFFF', marginLeft: 6 }]}>Featured Coach</Text>
            </View>
            <Text style={[typography.headingLG, styles.featuredTitle]}>
              {featuredCoach.profiles?.full_name || featuredCoach.full_name}
            </Text>
            <Text style={[typography.bodyMD, styles.featuredSubtitle]}>
              {featuredCoach.sport} · {featuredCoach.experience_years} years · Rs. {featuredCoach.price_per_session}/session
            </Text>
            <Text style={[typography.caption, styles.featuredMeta]}>
              {featuredCoach.main_venue?.name || featuredCoach.club?.name || featuredCoach.city}
            </Text>
          </View>
        </TouchableOpacity>
      ) : null}

      <SectionHeader
        title="Available Coaches"
        subtitle="Book one-on-one sessions or explore mentor profiles"
        style={{ marginTop: spacing.lg }}
      />
    </View>
  );

  return (
    <AppContainer scrollable={false} contentContainerStyle={{ paddingHorizontal: 0 }}>
      <View style={{ flex: 1 }}>
        {loading ? (
          <View style={styles.loadingWrap}>
            {Array.from({ length: 4 }).map((_, index) => (
              <ShimmerCard key={index} style={{ marginHorizontal: 20, marginBottom: 12 }} />
            ))}
          </View>
        ) : (
          <FlatList
            data={remainingCoaches}
            keyExtractor={(item) => item.id}
            ListHeaderComponent={renderHeader}
            contentContainerStyle={{ paddingBottom: 120 }}
            refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void loadCoaches(true)} tintColor={theme.primary} />}
            renderItem={({ item }) => (
              <View style={{ paddingHorizontal: 20 }}>
                <CoachCard
                  coach={item}
                  onPress={() => router.push(`/coaches/${item.id}` as any)}
                  onBookPress={() => router.push(`/coach-booking/${item.id}` as any)}
                />
              </View>
            )}
            ListEmptyComponent={
              <EmptyState
                iconName="person-outline"
                title="No coaches found"
                description="Try clearing filters or exploring a different sport."
                actionLabel="Reset Filters"
                onActionPress={() => {
                  setSearch('');
                  setSportFilter('All');
                  setVerifiedOnly(false);
                  setRatingFilter(0);
                }}
                style={{ marginTop: 40 }}
              />
            }
          />
        )}
      </View>
    </AppContainer>
  );
}

const styles = StyleSheet.create({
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
  },
  filterChip: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 10,
    marginRight: 10,
  },
  toolsRow: {
    marginTop: 4,
  },
  switchCard: {
    borderWidth: 1,
    borderRadius: 18,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
  },
  featuredCard: {
    height: 220,
    borderRadius: 26,
    overflow: 'hidden',
    borderWidth: 1,
    marginTop: 6,
  },
  featuredImage: {
    ...StyleSheet.absoluteFillObject,
    width: undefined,
    height: undefined,
  },
  featuredOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(15, 23, 42, 0.38)',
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
    backgroundColor: 'rgba(255,255,255,0.18)',
    marginBottom: 12,
  },
  featuredTitle: {
    color: '#FFFFFF',
    fontWeight: '800',
  },
  featuredSubtitle: {
    color: 'rgba(255,255,255,0.92)',
    marginTop: 8,
  },
  featuredMeta: {
    color: '#E0F2FE',
    marginTop: 8,
  },
});
