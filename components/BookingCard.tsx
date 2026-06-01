import React from "react";
import { Text, View, StyleSheet } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "@/constants/theme";
import CardWrapper from "./ui/CardWrapper";
import SecondaryButton from "./ui/SecondaryButton";

type Props = {
  booking: any;
  onCancel?: () => void;
  disabled?: boolean;
  showUser?: boolean;
};

function formatDateTime(booking: any) {
  if (booking.booking_date && booking.start_time && booking.end_time) {
    return `${booking.booking_date} • ${booking.start_time} - ${booking.end_time}`;
  }
  if (booking.starts_at) {
    try {
      return new Date(booking.starts_at).toLocaleString();
    } catch {
      //
    }
  }
  return "Schedule unavailable";
}

export default function BookingCard({ booking, onCancel, disabled, showUser }: Props) {
  const { theme, spacing, typography } = useTheme();

  const status = booking.booking_status || booking.status || "Unknown";
  
  const getStatusColors = () => {
    const s = status.toLowerCase();
    if (s.includes("confirmed") || s.includes("paid") || s.includes("accepted")) {
      return { text: theme.success, bg: 'rgba(22, 163, 74, 0.08)' };
    }
    if (s.includes("cancel") || s.includes("reject")) {
      return { text: theme.danger, bg: 'rgba(239, 68, 68, 0.08)' };
    }
    return { text: theme.secondary, bg: 'rgba(14, 165, 233, 0.08)' };
  };

  const statusColors = getStatusColors();

  return (
    <CardWrapper style={styles.card}>
      <View style={styles.headerRow}>
        <Text style={[typography.headingMD, { color: theme.text, fontWeight: "800", flex: 1, marginRight: spacing.sm }]} numberOfLines={1}>
          {booking.venue?.name || booking.venue_id}
        </Text>
        <View style={[styles.statusPill, { backgroundColor: statusColors.bg }]}> 
          <Text style={[typography.chip, { color: statusColors.text, fontWeight: "700", fontSize: 10 }]}>
            {status.toUpperCase()}
          </Text>
        </View>
      </View>

      {showUser && booking.user?.full_name ? (
        <Text style={[typography.bodyMD, { color: theme.text, fontWeight: '600', marginTop: spacing.xs }]}>
          Customer: {booking.user.full_name}
        </Text>
      ) : null}

      <View style={styles.metaContainer}>
        <View style={styles.metaRow}>
          <Ionicons name="calendar-outline" size={14} color={theme.mutedText} style={{ marginRight: 6 }} />
          <Text style={[typography.bodyMD, { color: theme.mutedText }]}>{formatDateTime(booking)}</Text>
        </View>
        <View style={[styles.metaRow, { marginTop: 4 }]}>
          <Ionicons name="card-outline" size={14} color={theme.mutedText} style={{ marginRight: 6 }} />
          <Text style={[typography.bodyMD, { color: theme.mutedText }]}>Price: Rs {booking.total_price ?? 0}</Text>
        </View>
        <View style={[styles.metaRow, { marginTop: 4 }]}>
          <Ionicons name="cash-outline" size={14} color={theme.mutedText} style={{ marginRight: 6 }} />
          <Text style={[typography.bodyMD, { color: theme.mutedText }]}>Payment: {booking.payment_status || "unpaid"}</Text>
        </View>
      </View>

      {onCancel ? (
        <SecondaryButton
          title="Cancel Booking"
          onPress={onCancel}
          disabled={disabled}
          iconName="close-circle-outline"
          variant="outline"
          style={[styles.cancelButton, { marginTop: spacing.md }] as any}
          textStyle={{ color: theme.danger }}
        />
      ) : null}
    </CardWrapper>
  );
}

const styles = StyleSheet.create({
  card: {
    marginBottom: 12,
  },
  headerRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 12,
  },
  statusPill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  metaContainer: {
    marginTop: 4,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  cancelButton: {
    height: 44,
    borderColor: '#EF4444',
  },
});
