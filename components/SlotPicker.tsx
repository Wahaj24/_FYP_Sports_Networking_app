import { Text, TouchableOpacity, View, StyleSheet } from "react-native";
import { VenueSlot } from "@/services/venues";

type Props = {
  slots: VenueSlot[];
  selectedSlotId?: string;
  onSelect: (slot: VenueSlot) => void;
};

const statusStyles: Record<string, { backgroundColor: string; textColor: string }> = {
  available: { backgroundColor: "#DCFCE7", textColor: "#166534" },
  booked: { backgroundColor: "#FEE2E2", textColor: "#B91C1C" },
  blocked: { backgroundColor: "#E2E8F0", textColor: "#475569" },
  cancelled: { backgroundColor: "#E2E8F0", textColor: "#475569" },
};

export default function SlotPicker({ slots, selectedSlotId, onSelect }: Props) {
  if (slots.length === 0) {
    return (
      <View style={styles.emptyBox}>
        <Text style={styles.emptyText}>No slots published for this date.</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {slots.map((slot) => {
        const status = slot.status || "available";
        const style = statusStyles[status] ?? statusStyles.available;
        const isSelected = selectedSlotId === slot.id;
        return (
          <TouchableOpacity
            key={slot.id}
            onPress={() => status === "available" && onSelect(slot)}
            disabled={status !== "available"}
            style={[
              styles.slotButton,
              { backgroundColor: isSelected ? "#16A34A" : style.backgroundColor },
              status !== "available" && styles.disabledSlot,
            ]}
          >
            <View style={styles.slotTextRow}>
              <Text style={[styles.slotTime, { color: isSelected ? "#FFFFFF" : style.textColor }]}>
                {slot.start_time} - {slot.end_time}
              </Text>
              <Text style={[styles.slotStatus, { color: isSelected ? "#D1FAE5" : style.textColor }]}> 
                {status.charAt(0).toUpperCase() + status.slice(1)}
              </Text>
            </View>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 10,
    marginTop: 12,
  },
  slotButton: {
    borderRadius: 14,
    paddingVertical: 14,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: "#E5E7EB",
  },
  disabledSlot: {
    opacity: 0.7,
  },
  slotTextRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  slotTime: {
    fontSize: 14,
    fontWeight: "700",
  },
  slotStatus: {
    fontSize: 12,
    fontWeight: "700",
  },
  emptyBox: {
    backgroundColor: "#F8FAFC",
    padding: 16,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#E5E7EB",
  },
  emptyText: {
    color: "#64748B",
    fontSize: 13,
  },
});
