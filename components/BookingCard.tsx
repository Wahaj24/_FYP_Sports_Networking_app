import { Ionicons } from "@expo/vector-icons";
import { Text, TouchableOpacity, View, StyleSheet } from "react-native";
import { VenueBooking } from "@/services/venues";

type Props = {
  booking: VenueBooking;
  onCancel?: () => void;
  disabled?: boolean;
  showUser?: boolean;
};

function formatDateTime(booking: VenueBooking) {
  if (booking.booking_date && booking.start_time && booking.end_time) {
    return `${booking.booking_date} • ${booking.start_time} - ${booking.end_time}`;
  }
  if (booking.starts_at) {
    return new Date(booking.starts_at).toLocaleString();
  }
  return "Schedule unavailable";
}

export default function BookingCard({ booking, onCancel, disabled, showUser }: Props) {
  return (
    <View style={styles.card}>
      <View style={styles.headerRow}>
        <Text style={styles.title} numberOfLines={2}>
          {booking.venue?.name || booking.venue_id}
        </Text>
        <View style={styles.statusPill}> 
          <Text style={styles.statusText}>{booking.booking_status || booking.status || "Unknown"}</Text>
        </View>
      </View>

      {showUser && booking.user?.full_name ? (
        <Text style={styles.metaText}>Customer: {booking.user.full_name}</Text>
      ) : null}

      <Text style={styles.metaText}>{formatDateTime(booking)}</Text>
      <Text style={styles.metaText}>Price: Rs {booking.total_price ?? 0}</Text>
      <Text style={styles.metaText}>Payment: {booking.payment_status || "unpaid"}</Text>

      {onCancel ? (
        <TouchableOpacity
          disabled={disabled}
          onPress={onCancel}
          style={[styles.button, disabled && styles.buttonDisabled]}
        >
          <Ionicons name="close-circle-outline" size={16} color={disabled ? "#94A3B8" : "#FFFFFF"} />
          <Text style={[styles.buttonText, disabled && styles.buttonTextDisabled]}>Cancel Booking</Text>
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    marginBottom: 12,
    elevation: 1,
    shadowColor: "#000",
    shadowOpacity: 0.05,
    shadowOffset: { width: 0, height: 2 },
    shadowRadius: 6,
  },
  headerRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 8,
  },
  title: {
    fontSize: 15,
    fontWeight: "800",
    color: "#0F172A",
    flex: 1,
    marginRight: 8,
  },
  statusPill: {
    backgroundColor: "#ECFDF5",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  statusText: {
    color: "#166534",
    fontWeight: "700",
    fontSize: 11,
  },
  metaText: {
    color: "#475569",
    fontSize: 12,
    marginTop: 4,
  },
  button: {
    marginTop: 14,
    backgroundColor: "#16A34A",
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  buttonDisabled: {
    backgroundColor: "#E2E8F0",
  },
  buttonText: {
    color: "#FFFFFF",
    fontWeight: "800",
    fontSize: 13,
  },
  buttonTextDisabled: {
    color: "#64748B",
  },
});
