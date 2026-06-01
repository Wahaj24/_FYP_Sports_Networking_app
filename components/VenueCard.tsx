import React, { useState } from "react";
import { Image, Text, View, StyleSheet } from "react-native";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { useTheme } from "@/constants/theme";
import CardWrapper from "./ui/CardWrapper";

type Props = {
  venue: any;
  onPress: () => void;
};

const DEFAULT_IMAGE = "https://images.unsplash.com/photo-1541888946425-d81bb19240f9?auto=format&fit=crop&w=800&q=80";

function getAvailabilityText(venue: any) {
  if (venue.open_time && venue.close_time) {
    return `Open ${venue.open_time} - ${venue.close_time}`;
  }
  if (venue.hours) {
    return venue.hours;
  }
  return "Hours unavailable";
}
export default function VenueCard({ venue, onPress }: Props) {
  const { theme, isDark, spacing, typography, shadows } = useTheme();

  // Safely extract sports supported
  const sports = venue.sports_supported?.length ? venue.sports_supported : venue.sports || [];
  
  // Indoor / Outdoor badge
  const facilityBadge = venue.facilities?.includes("indoor")
    ? "Indoor"
    : venue.facilities?.includes("outdoor")
    ? "Outdoor"
    : undefined;

  // Resolve image url safely
  const initialImageUrl = venue.image_url || 
                          (Array.isArray(venue.photos) && venue.photos.length ? venue.photos[0] : null) ||
                          (venue.venue_images && venue.venue_images.length
                            ? venue.venue_images[0]?.image_url || venue.venue_images[0]
                            : null) || 
                          venue.image || 
                          DEFAULT_IMAGE;

  // Image load error fallback handler
  const [imageUri, setImageUri] = useState(initialImageUrl);

  React.useEffect(() => {
    setImageUri(initialImageUrl);
  }, [initialImageUrl]);

  const handleImageError = () => {
    if (imageUri !== DEFAULT_IMAGE) {
      setImageUri(DEFAULT_IMAGE);
    }
  };

  return (
    <CardWrapper onPress={onPress} style={styles.card}>
      {/* Top Image Section */}
      <View style={styles.imageWrapper}>
        <Image
          source={{ uri: imageUri }}
          style={styles.image}
          onError={handleImageError}
        />
        
        {/* Absolute Rating Pill */}
        {venue.rating !== undefined && venue.rating !== null ? (
          <View style={[styles.ratingPill, shadows.soft]}>
            <Ionicons name="star" size={12} color="#FACC15" />
            <Text style={[typography.chip, styles.ratingText]}>{venue.rating.toFixed(1)}</Text>
          </View>
        ) : null}
      </View>

      {/* Content Section */}
      <View style={styles.content}>
        <View style={styles.headline}>
          <Text style={[typography.headingMD, { color: theme.text, fontWeight: '800', flex: 1 }]} numberOfLines={1}>
            {venue.name}
          </Text>
        </View>

        <Text style={[typography.bodyMD, { color: theme.mutedText, marginTop: spacing.xs }]} numberOfLines={1}>
          <Ionicons name="location-outline" size={13} color={theme.mutedText} /> {venue.location || venue.address || "Location unavailable"}
        </Text>

        <View style={styles.metaRow}>
          <Text style={[typography.bodyMD, { color: theme.primary, fontWeight: '700' }]}>
            {venue.price_per_hour !== undefined && venue.price_per_hour !== null
              ? `Rs ${venue.price_per_hour}/hr`
              : "Price missing"}
          </Text>
          <Text style={[typography.caption, { color: theme.mutedText }]}>{getAvailabilityText(venue)}</Text>
        </View>

        {/* Sports & Facilities Badges */}
        <View style={styles.badgeRow}>
          {sports.slice(0, 2).map((sport: any) => (
            <View key={sport} style={[styles.badge, { backgroundColor: isDark ? 'rgba(22, 163, 74, 0.15)' : 'rgba(22, 163, 74, 0.05)' }]}>
              <Text style={[typography.chip, { color: theme.primary, fontSize: 10 }]}>{sport}</Text>
            </View>
          ))}
          {sports.length > 2 ? (
            <View style={[styles.badge, { backgroundColor: theme.chip }]}>
              <Text style={[typography.chip, { color: theme.mutedText, fontSize: 10 }]}>+{sports.length - 2}</Text>
            </View>
          ) : null}
          {facilityBadge ? (
            <View style={[styles.badge, styles.facilityBadge, { backgroundColor: isDark ? 'rgba(14, 165, 233, 0.15)' : 'rgba(14, 165, 233, 0.05)' }]}>
              <MaterialCommunityIcons name={facilityBadge === "Indoor" ? "door-closed" : "weather-sunny"} size={11} color={theme.secondary} />
              <Text style={[typography.chip, styles.facilityText, { color: theme.secondary, fontSize: 10 }]}>{facilityBadge}</Text>
            </View>
          ) : null}
        </View>

        <View style={styles.detailButtonRow}>
          <Text style={[typography.bodyMD, { color: theme.primary, fontWeight: '700' }]}>View Details</Text>
          <Ionicons name="chevron-forward" size={14} color={theme.primary} />
        </View>
      </View>
    </CardWrapper>
  );
}

const styles = StyleSheet.create({
  card: {
    padding: 0,
    marginBottom: 14,
  },
  imageWrapper: {
    width: "100%",
    height: 160,
    position: "relative",
    backgroundColor: "#F8FAFC",
  },
  image: {
    width: "100%",
    height: "100%",
    resizeMode: "cover",
  },
  ratingPill: {
    position: "absolute",
    top: 10,
    right: 10,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 10,
    backgroundColor: "#FFFFFF",
  },
  ratingText: {
    marginLeft: 4,
    color: "#92400E",
    fontWeight: "700",
  },
  content: {
    padding: 14,
  },
  headline: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  metaRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: 8,
  },
  badgeRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
    marginTop: 10,
  },
  badge: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  facilityBadge: {
    marginLeft: 'auto',
  },
  facilityText: {
    marginLeft: 3,
  },
  detailButtonRow: {
    marginTop: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
  },
});
