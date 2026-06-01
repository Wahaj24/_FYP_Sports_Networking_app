import React, { useEffect, useRef } from 'react';
import { StyleSheet, View, Animated, ViewStyle, ActivityIndicator, ScrollView } from 'react-native';
import { useTheme } from '@/constants/theme';

interface SkeletonProps {
  width?: number | string;
  height?: number;
  borderRadius?: number;
  style?: ViewStyle;
}

export function Skeleton({
  width = '100%',
  height = 20,
  borderRadius = 8,
  style,
}: SkeletonProps) {
  const { isDark } = useTheme();
  const pulseAnim = useRef(new Animated.Value(0.3)).current;

  useEffect(() => {
    const anim = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, {
          toValue: 0.7,
          duration: 950,
          useNativeDriver: true,
        }),
        Animated.timing(pulseAnim, {
          toValue: 0.3,
          duration: 950,
          useNativeDriver: true,
        }),
      ])
    );
    anim.start();

    // Clean up animation on unmount to prevent memory leaks/loops running forever
    return () => {
      anim.stop();
    };
  }, [pulseAnim]);

  return (
    <Animated.View
      style={[
        {
          width: width as any,
          height,
          borderRadius,
          backgroundColor: isDark ? '#1E293B' : '#E2E8F0',
          opacity: pulseAnim,
        } as any,
        style,
      ]}
    />
  );
}

interface LoadingStateProps {
  style?: ViewStyle;
  size?: 'small' | 'large';
}

export default function LoadingState({ style, size = 'large' }: LoadingStateProps) {
  const { theme } = useTheme();

  return (
    <View style={[styles.container, style]}>
      <View style={[styles.spinnerContainer, { backgroundColor: theme.card }]}>
        <ActivityIndicator size={size} color={theme.primary} />
      </View>
    </View>
  );
}

interface ShimmerCardProps {
  style?: ViewStyle;
}

export function ShimmerCard({ style }: ShimmerCardProps) {
  const { theme, spacing } = useTheme();

  return (
    <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }, style]}>
      <View style={styles.row}>
        <Skeleton width={50} height={50} borderRadius={25} style={{ marginRight: spacing.md }} />
        <View style={styles.flex}>
          <Skeleton width="60%" height={16} borderRadius={4} style={{ marginBottom: spacing.xs }} />
          <Skeleton width="40%" height={12} borderRadius={4} />
        </View>
      </View>
      <Skeleton width="90%" height={14} borderRadius={4} style={{ marginTop: spacing.md, marginBottom: spacing.sm }} />
      <Skeleton width="100%" height={14} borderRadius={4} />
    </View>
  );
}

// ── Custom Pulsing Shimmer Skeletons matching actual layouts ──

export function ProfileSkeleton() {
  const { theme, spacing, isDark } = useTheme();
  return (
    <ScrollView style={{ flex: 1, backgroundColor: theme.background }} showsVerticalScrollIndicator={false}>
      {/* Cover Image shape */}
      <View style={{ height: 180, backgroundColor: isDark ? '#0F172A' : '#F1F5F9', position: 'relative' }}>
        <Skeleton width="100%" height={180} borderRadius={0} />
      </View>
      
      {/* Profile Info block */}
      <View style={{ alignItems: 'center', marginTop: -50, paddingHorizontal: 20 }}>
        {/* Avatar circle */}
        <Skeleton width={100} height={100} borderRadius={50} style={{ borderWidth: 4, borderColor: theme.background }} />
        
        {/* Name and Handle */}
        <Skeleton width="50%" height={24} borderRadius={6} style={{ marginTop: spacing.sm }} />
        <Skeleton width="30%" height={14} borderRadius={4} style={{ marginTop: spacing.xs }} />
        
        {/* Location Row */}
        <Skeleton width="40%" height={16} borderRadius={4} style={{ marginTop: spacing.md }} />
        
        {/* Rating Badge */}
        <Skeleton width={130} height={26} borderRadius={13} style={{ marginTop: spacing.sm }} />
      </View>

      {/* Bio text block */}
      <View style={{ paddingHorizontal: 20, marginTop: spacing.lg }}>
        <Skeleton width="95%" height={14} borderRadius={4} style={{ marginBottom: 6 }} />
        <Skeleton width="80%" height={14} borderRadius={4} />
      </View>

      {/* Sports Profile Section */}
      <View style={{ paddingHorizontal: 20, marginTop: spacing.lg }}>
        <Skeleton width="35%" height={20} borderRadius={4} style={{ marginBottom: spacing.md }} />
        <View style={{ flexDirection: 'row' }}>
          <Skeleton width={80} height={30} borderRadius={15} style={{ marginRight: spacing.sm }} />
          <Skeleton width={100} height={30} borderRadius={15} />
        </View>
      </View>

      {/* Stats Cards Row */}
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 20, marginTop: spacing.lg }}>
        <Skeleton width="23%" height={70} borderRadius={12} />
        <Skeleton width="23%" height={70} borderRadius={12} />
        <Skeleton width="23%" height={70} borderRadius={12} />
        <Skeleton width="23%" height={70} borderRadius={12} />
      </View>

      {/* Quick Links section */}
      <View style={{ paddingHorizontal: 20, marginTop: spacing.xl, marginBottom: 40 }}>
        <Skeleton width="30%" height={20} borderRadius={4} style={{ marginBottom: spacing.md }} />
        <Skeleton width="100%" height={64} borderRadius={16} style={{ marginBottom: spacing.sm }} />
        <Skeleton width="100%" height={64} borderRadius={16} />
      </View>
    </ScrollView>
  );
}

export function MatchDetailsSkeleton() {
  const { theme, spacing } = useTheme();
  return (
    <View style={{ flex: 1, backgroundColor: theme.background }}>
      <ScrollView showsVerticalScrollIndicator={false}>
        {/* Full bleed cover header */}
        <Skeleton width="100%" height={240} borderRadius={0} />

        {/* Stadium Scoreboard Card */}
        <View style={{ paddingHorizontal: 16, marginTop: -30 }}>
          <Skeleton width="100%" height={120} borderRadius={20} />
        </View>

        {/* Match details list container */}
        <View style={{ paddingHorizontal: 20, marginTop: spacing.lg }}>
          <Skeleton width="50%" height={22} borderRadius={6} style={{ marginBottom: spacing.md }} />
          
          <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: spacing.md }}>
            <Skeleton width={40} height={40} borderRadius={20} style={{ marginRight: spacing.md }} />
            <View style={{ flex: 1 }}>
              <Skeleton width="70%" height={16} borderRadius={4} style={{ marginBottom: spacing.xs }} />
              <Skeleton width="40%" height={12} borderRadius={4} />
            </View>
          </View>
          
          <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: spacing.md }}>
            <Skeleton width={40} height={40} borderRadius={20} style={{ marginRight: spacing.md }} />
            <View style={{ flex: 1 }}>
              <Skeleton width="50%" height={16} borderRadius={4} style={{ marginBottom: spacing.xs }} />
              <Skeleton width="30%" height={12} borderRadius={4} />
            </View>
          </View>
        </View>

        {/* Participants stack */}
        <View style={{ paddingHorizontal: 20, marginTop: spacing.md }}>
          <Skeleton width="40%" height={20} borderRadius={4} style={{ marginBottom: spacing.md }} />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
            <Skeleton width={46} height={46} borderRadius={23} />
            <Skeleton width={46} height={46} borderRadius={23} />
            <Skeleton width={46} height={46} borderRadius={23} />
            <Skeleton width={46} height={46} borderRadius={23} />
          </View>
        </View>
      </ScrollView>

      {/* Floating Bottom Sticky CTA */}
      <View style={{ padding: 16, borderTopWidth: 1, borderColor: theme.border, backgroundColor: theme.card }}>
        <Skeleton width="100%" height={52} borderRadius={14} />
      </View>
    </View>
  );
}

export function VenueDetailsSkeleton() {
  const { theme, spacing } = useTheme();
  return (
    <View style={{ flex: 1, backgroundColor: theme.background }}>
      <ScrollView showsVerticalScrollIndicator={false}>
        {/* Photo snaps cover */}
        <Skeleton width="100%" height={260} borderRadius={0} />

        {/* Venue Information card */}
        <View style={{ paddingHorizontal: 16, marginTop: spacing.md }}>
          <Skeleton width="70%" height={24} borderRadius={6} style={{ marginBottom: spacing.xs }} />
          <Skeleton width="40%" height={14} borderRadius={4} style={{ marginBottom: spacing.md }} />
          
          <Skeleton width="95%" height={60} borderRadius={12} style={{ marginBottom: spacing.lg }} />
        </View>

        {/* Date Selector row */}
        <View style={{ paddingHorizontal: 16, marginBottom: spacing.md }}>
          <Skeleton width="30%" height={18} borderRadius={4} style={{ marginBottom: spacing.sm }} />
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            <Skeleton width={70} height={60} borderRadius={12} style={{ marginRight: 8 }} />
            <Skeleton width={70} height={60} borderRadius={12} style={{ marginRight: 8 }} />
            <Skeleton width={70} height={60} borderRadius={12} style={{ marginRight: 8 }} />
            <Skeleton width={70} height={60} borderRadius={12} style={{ marginRight: 8 }} />
          </ScrollView>
        </View>

        {/* Time slots slots */}
        <View style={{ paddingHorizontal: 16, marginTop: spacing.md }}>
          <Skeleton width="40%" height={18} borderRadius={4} style={{ marginBottom: spacing.sm }} />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
            <Skeleton width="30%" height={40} borderRadius={8} />
            <Skeleton width="30%" height={40} borderRadius={8} />
            <Skeleton width="30%" height={40} borderRadius={8} />
            <Skeleton width="30%" height={40} borderRadius={8} />
            <Skeleton width="30%" height={40} borderRadius={8} />
            <Skeleton width="30%" height={40} borderRadius={8} />
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

export function ChatListSkeleton() {
  const { theme, spacing } = useTheme();
  return (
    <View style={{ flex: 1, backgroundColor: theme.background, padding: 16 }}>
      {/* Search box shape */}
      <Skeleton width="100%" height={44} borderRadius={12} style={{ marginBottom: spacing.md }} />
      
      {/* AI Assistant card shape */}
      <Skeleton width="100%" height={74} borderRadius={16} style={{ marginBottom: spacing.lg }} />

      <Skeleton width="35%" height={18} borderRadius={4} style={{ marginBottom: spacing.md }} />

      {/* Row list mock */}
      <View style={{ gap: 12 }}>
        {[1, 2, 3, 4, 5].map((idx) => (
          <View key={idx} style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 8 }}>
            <Skeleton width={48} height={48} borderRadius={24} style={{ marginRight: 12 }} />
            <View style={{ flex: 1 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6 }}>
                <Skeleton width="45%" height={16} borderRadius={4} />
                <Skeleton width="15%" height={12} borderRadius={3} />
              </View>
              <Skeleton width="75%" height={12} borderRadius={3} />
            </View>
          </View>
        ))}
      </View>
    </View>
  );
}

export function BookingSkeleton() {
  const { theme, spacing } = useTheme();
  return (
    <View style={{ flex: 1, backgroundColor: theme.background, padding: 16 }}>
      <View style={{ gap: 12 }}>
        {[1, 2, 3].map((idx) => (
          <View key={idx} style={{ padding: 16, borderRadius: 16, borderWidth: 1, borderColor: theme.border, backgroundColor: theme.card, marginBottom: 12 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: spacing.md }}>
              <Skeleton width="60%" height={18} borderRadius={4} />
              <Skeleton width={80} height={20} borderRadius={10} />
            </View>
            <Skeleton width="80%" height={14} borderRadius={4} style={{ marginBottom: 6 }} />
            <Skeleton width="50%" height={14} borderRadius={4} style={{ marginBottom: 6 }} />
            <Skeleton width="40%" height={14} borderRadius={4} />
          </View>
        ))}
      </View>
    </View>
  );
}

export function NotificationSkeleton() {
  const { theme } = useTheme();
  return (
    <View style={{ flex: 1, backgroundColor: theme.background, padding: 16 }}>
      <View style={{ gap: 12 }}>
        {[1, 2, 3, 4, 5].map((idx) => (
          <View key={idx} style={{ flexDirection: 'row', alignItems: 'center', padding: 12, borderRadius: 16, borderWidth: 1, borderColor: theme.border, backgroundColor: theme.card }}>
            <Skeleton width={42} height={42} borderRadius={21} style={{ marginRight: 12 }} />
            <View style={{ flex: 1 }}>
              <Skeleton width="50%" height={14} borderRadius={4} style={{ marginBottom: 6 }} />
              <Skeleton width="80%" height={12} borderRadius={3} style={{ marginBottom: 4 }} />
              <Skeleton width="20%" height={10} borderRadius={3} />
            </View>
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  spinnerContainer: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  card: {
    padding: 16,
    borderRadius: 16,
    borderWidth: 1,
    marginBottom: 16,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  flex: {
    flex: 1,
  },
});
