import { Image, Text, TouchableOpacity, View, StyleSheet } from "react-native";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { Venue } from "@/services/venues";

type Props = {
  venue: any;
  onPress: () => void;
};

function getAvailabilityText(venue: Venue) {
  if (venue.open_time && venue.close_time) {
    return `Open ${venue.open_time} - ${venue.close_time}`;
  }
  if (venue.hours) {
    return venue.hours;
  }
  return "Hours unavailable";
}

export default function VenueCard({ venue, onPress }: Props) {
  const sports = venue.sports_supported?.length ? venue.sports_supported : venue.sports || [];
  const facilityBadge = venue.facilities?.includes("indoor")
    ? "Indoor"
    : venue.facilities?.includes("outdoor")
    ? "Outdoor"
    : undefined;

  return (
    <TouchableOpacity style={styles.card} activeOpacity={0.8} onPress={onPress}>
      <View style={styles.imageWrapper}>
        <Image
          source={{ uri: venue.image_url || "https://images.unsplash.com/photo-1541888946425-d81bb19240f9?auto=format&fit=crop&w=800&q=80" }}
          style={styles.image}
        />
      </View>

      <View style={styles.content}>
        <View style={styles.headline}>
          <Text style={styles.title} numberOfLines={2}>
            {venue.name}
          </Text>
          {venue.rating !== undefined && venue.rating !== null ? (
            <View style={styles.ratingPill}>
              <Ionicons name="star" size={12} color="#FACC15" />
              <Text style={styles.ratingText}>{venue.rating.toFixed(1)}</Text>
            </View>
          ) : null}
        </View>

        <Text style={styles.location} numberOfLines={1}>
          {venue.location || venue.address || "Location unavailable"}
        </Text>

        <View style={styles.metaRow}>
          <Text style={styles.priceText}>
            {venue.price_per_hour !== undefined && venue.price_per_hour !== null
              ? `Rs ${venue.price_per_hour}/hr`
              : "Price missing"}
          </Text>
          <Text style={styles.availabilityText}>{getAvailabilityText(venue)}</Text>
        </View>

        <View style={styles.badgeRow}>
          {sports.slice(0, 3).map((sport: any) => (
            <View key={sport} style={styles.badge}>
              <Text style={styles.badgeText}>{sport}</Text>
            </View>
          ))}
          {sports.length > 3 ? (
            <View style={styles.badge}>
              <Text style={styles.badgeText}>+{sports.length - 3}</Text>
            </View>
          ) : null}
          {facilityBadge ? (
            <View style={[styles.badge, styles.facilityBadge]}>
              <MaterialCommunityIcons name={facilityBadge === "Indoor" ? "door-closed" : "weather-sunny"} size={12} color="#166534" />
              <Text style={[styles.badgeText, styles.facilityText]}>{facilityBadge}</Text>
            </View>
          ) : null}
        </View>

        <View style={styles.detailButtonRow}>
          <Text style={styles.viewDetails}>View Details</Text>
        </View>
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 16,
    backgroundColor: "#FFFFFF",
    marginBottom: 14,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: "#E5E7EB",
    elevation: 2,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
  },
  imageWrapper: {
    width: "100%",
    height: 170,
    backgroundColor: "#F8FAFC",
  },
  image: {
    width: "100%",
    height: "100%",
    resizeMode: "cover",
  },
  content: {
    padding: 14,
  },
  headline: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    gap: 8,
  },
  title: {
    flex: 1,
    fontSize: 16,
    fontWeight: "800",
    color: "#0F172A",
  },
  ratingPill: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
    backgroundColor: "#FEF3C7",
  },
  ratingText: {
    marginLeft: 4,
    color: "#92400E",
    fontSize: 12,
    fontWeight: "700",
  },
  location: {
    marginTop: 10,
    color: "#475569",
    fontSize: 13,
  },
  metaRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: 10,
  },
  priceText: {
    color: "#16A34A",
    fontWeight: "700",
    fontSize: 13,
  },
  availabilityText: {
    color: "#64748B",
    fontSize: 12,
  },
  badgeRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginTop: 12,
  },
  badge: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#DCFCE7",
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 12,
    marginRight: 6,
    marginBottom: 6,
  },
  badgeText: {
    color: "#166534",
    fontSize: 11,
    fontWeight: "700",
  },
  facilityBadge: {
    backgroundColor: "#ECFDF5",
  },
  facilityText: {
    marginLeft: 4,
  },
  detailButtonRow: {
    marginTop: 12,
    alignItems: "flex-start",
  },
  viewDetails: {
    color: "#16A34A",
    fontWeight: "700",
    fontSize: 13,
  },
});
