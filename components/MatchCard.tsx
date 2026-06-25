import { StyleSheet, Text, View, Image, ViewStyle } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@/constants/theme';
import CardWrapper from './ui/CardWrapper';

interface MatchCardProps {
  match: {
    id: string;
    sport: string;
    level?: string | null;
    location?: string | null;
    scheduled_at?: string | null;
    current_players?: number;
    participants_count?: number;
    max_players?: number;
    status?: string | null;
    profiles?: {
      full_name?: string | null;
      avatar_url?: string | null;
      username?: string | null;
    } | null;
  };
  onPress: () => void;
  style?: ViewStyle;
}

const getSportIcon = (sportName: string): keyof typeof Ionicons.glyphMap => {
  const s = (sportName || '').toLowerCase();
  if (s.includes('foot') || s.includes('soccer')) return 'football';
  if (s.includes('tennis')) return 'tennisball';
  if (s.includes('basket')) return 'basketball';
  if (s.includes('cricket') || s.includes('base')) return 'trophy';
  if (s.includes('gym') || s.includes('fit') || s.includes('train')) return 'fitness';
  if (s.includes('run') || s.includes('track') || s.includes('jog')) return 'walk';
  return 'fitness-outline';
};

export default function MatchCard({ match, onPress, style }: MatchCardProps) {
  const { theme, spacing, typography } = useTheme();

  // Extract values safely with null checks
  const sport = match.sport || 'Sport';
  const location = match.location || 'Location unavailable';
  const maxPlayers = match.max_players || 10;
  const currentPlayers = match.current_players !== undefined 
    ? match.current_players 
    : (match.participants_count !== undefined ? match.participants_count : 0);
  const status = match.status || 'open';
  
  // Host information
  const rawProfile = match.profiles;
  const profileObj = Array.isArray(rawProfile) ? rawProfile[0] : rawProfile;
  const hostName = profileObj?.full_name || profileObj?.username || 'Unknown Host';
  const hostAvatar = profileObj?.avatar_url;

  // Format date/time safely
  let dateText = 'Schedule unavailable';
  if (match.scheduled_at) {
    try {
      const dateObj = new Date(match.scheduled_at);
      if (!isNaN(dateObj.getTime())) {
        const dateStr = dateObj.toLocaleDateString('en-US', {
          weekday: 'short',
          month: 'short',
          day: 'numeric',
        });
        const timeStr = dateObj.toLocaleTimeString('en-US', {
          hour: '2-digit',
          minute: '2-digit',
        });
        dateText = `${dateStr} · ${timeStr}`;
      }
    } catch {
      // Fallback
    }
  }

  // Visual slot calculations
  const remainingSlots = Math.max(0, maxPlayers - currentPlayers);
  const progressRatio = Math.min(1, Math.max(0, currentPlayers / maxPlayers));
  const isAlmostFull = remainingSlots > 0 && remainingSlots <= 2;

  // Status color helpers
  const getStatusStyle = () => {
    switch (status.toLowerCase()) {
      case 'cancelled':
        return { text: 'Cancelled', color: theme.danger, bg: 'rgba(239, 68, 68, 0.08)' };
      case 'completed':
        return { text: 'Completed', color: theme.mutedText, bg: theme.chip };
      case 'full':
        return { text: 'Full', color: theme.secondary, bg: 'rgba(14, 165, 233, 0.08)' };
      default:
        return { text: 'Open', color: theme.primary, bg: 'rgba(22, 163, 74, 0.08)' };
    }
  };

  const statusStyle = getStatusStyle();

  return (
    <View style={style}>
      <CardWrapper onPress={onPress} style={styles.card as any}>
        <View style={styles.header}>
          {/* Host Avatar or Sport Icon */}
          <View style={styles.hostRow}>
            {hostAvatar ? (
              <Image source={{ uri: hostAvatar }} style={[styles.avatar, { borderColor: theme.border }]} />
            ) : (
              <View style={[styles.avatarPlaceholder, { backgroundColor: theme.primary + '11' }]}>
                <Ionicons name={getSportIcon(sport)} size={18} color={theme.primary} />
              </View>
            )}
            <View>
              <Text style={[typography.bodyMD, { color: theme.text, fontWeight: '700' }]} numberOfLines={1}>
                {sport} Match
              </Text>
              <Text style={[typography.caption, { color: theme.mutedText }]} numberOfLines={1}>
                Hosted by {hostName}
              </Text>
            </View>
          </View>

          {/* Status badges */}
          <View style={styles.badgeCol}>
            <View style={[styles.statusBadge, { backgroundColor: statusStyle.bg }]}>
              <Text style={[typography.caption, { color: statusStyle.color, fontWeight: '700', fontSize: 10 }]}>
                {statusStyle.text}
              </Text>
            </View>
            {isAlmostFull && (
              <View style={[styles.alertBadge, { backgroundColor: 'rgba(249, 115, 22, 0.08)' }]}>
                <Text style={[typography.caption, { color: theme.accentOrange, fontWeight: '700', fontSize: 9 }]}>
                  ALMOST FULL
                </Text>
              </View>
            )}
          </View>
        </View>

        <View style={styles.divider} />

        {/* Date & Location metadata */}
        <View style={styles.metaSection}>
          <View style={styles.metaRow}>
            <Ionicons name="time-outline" size={15} color={theme.mutedText} style={{ marginRight: spacing.sm }} />
            <Text style={[typography.bodyMD, { color: theme.text }]} numberOfLines={1}>
              {dateText}
            </Text>
          </View>
          <View style={[styles.metaRow, { marginTop: spacing.xs }]}>
            <Ionicons name="location-outline" size={15} color={theme.mutedText} style={{ marginRight: spacing.sm }} />
            <Text style={[typography.bodyMD, { color: theme.text }]} numberOfLines={1}>
              {location}
            </Text>
          </View>
        </View>

        {/* Player Progress Bar */}
        <View style={[styles.progressSection, { marginTop: spacing.md }]}>
          <View style={styles.progressLabelRow}>
            <Text style={[typography.caption, { color: theme.mutedText, fontWeight: '600' }]}>
              Spots Filled
            </Text>
            <Text style={[typography.caption, { color: theme.text, fontWeight: '700' }]}>
              {currentPlayers} / {maxPlayers} Players
            </Text>
          </View>
          <View style={[styles.progressBarBg, { backgroundColor: theme.border, height: 6 }]}>
            <View
              style={[
                styles.progressBarFill,
                {
                  width: `${progressRatio * 100}%`,
                  backgroundColor: isAlmostFull ? theme.accentOrange : theme.primary,
                  height: '100%',
                },
              ]}
            />
          </View>
        </View>
      </CardWrapper>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    width: '100%',
    marginBottom: 12,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    width: '100%',
  },
  hostRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  avatar: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 1,
    marginRight: 10,
  },
  avatarPlaceholder: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  badgeCol: {
    alignItems: 'flex-end',
    gap: 4,
  },
  statusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  alertBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  divider: {
    height: 1,
    backgroundColor: 'rgba(0,0,0,0.03)',
    marginVertical: 12,
    width: '100%',
  },
  metaSection: {
    width: '100%',
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  progressSection: {
    width: '100%',
  },
  progressLabelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  progressBarBg: {
    width: '100%',
    borderRadius: 3,
    overflow: 'hidden',
  },
  progressBarFill: {
    borderRadius: 3,
  },
});
