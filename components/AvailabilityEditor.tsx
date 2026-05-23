import {
  AVAILABILITY_DAYS,
  AVAILABILITY_PRESETS,
  MAX_AVAILABILITY_SLOTS,
  applyAvailabilityPreset,
  createEmptyAvailabilitySlot,
  sanitizeAvailabilitySlots,
} from "@/utils/availability";
import type { AvailabilitySlot } from "@/types/matchmaking";
import { Ionicons } from "@expo/vector-icons";
import { Alert, StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";

type AvailabilityEditorProps = {
  value: AvailabilitySlot[];
  onChange: (slots: AvailabilitySlot[]) => void;
  accentColor?: string;
};

export default function AvailabilityEditor({
  value,
  onChange,
  accentColor = "#16A34A",
}: AvailabilityEditorProps) {
  const updateSlot = (
    index: number,
    field: keyof AvailabilitySlot,
    nextValue: string
  ) => {
    const updated = value.map((slot, slotIndex) =>
      slotIndex === index ? { ...slot, [field]: nextValue } : slot
    );
    onChange(updated);
  };

  const addSlot = () => {
    if (value.length >= MAX_AVAILABILITY_SLOTS) {
      Alert.alert(
        "Limit reached",
        `You can add up to ${MAX_AVAILABILITY_SLOTS} availability slots.`
      );
      return;
    }
    onChange([...value, createEmptyAvailabilitySlot()]);
  };

  const removeSlot = (index: number) => {
    onChange(value.filter((_, slotIndex) => slotIndex !== index));
  };

  return (
    <View style={styles.container}>
      <Text style={styles.label}>Availability</Text>
      <Text style={styles.hint}>
        Add the times you usually play. Missing availability is okay, but matching works better with it.
      </Text>

      <View style={styles.presetRow}>
        {AVAILABILITY_PRESETS.map((preset) => (
          <TouchableOpacity
            key={preset.key}
            style={[styles.presetChip, { borderColor: accentColor }]}
            onPress={() =>
              onChange(
                sanitizeAvailabilitySlots(
                  applyAvailabilityPreset(value, preset.key)
                )
              )
            }
          >
            <Text style={[styles.presetChipText, { color: accentColor }]}>
              {preset.label}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {value.map((slot, index) => (
        <View key={`${slot.day}-${slot.start}-${slot.end}-${index}`} style={styles.slotCard}>
          <View style={styles.slotHeader}>
            <Text style={styles.slotTitle}>Slot {index + 1}</Text>
            <TouchableOpacity onPress={() => removeSlot(index)} style={styles.removeBtn}>
              <Ionicons name="trash-outline" size={16} color="#DC2626" />
            </TouchableOpacity>
          </View>

          <Text style={styles.smallLabel}>Day</Text>
          <View style={styles.dayRow}>
            {AVAILABILITY_DAYS.map((day) => {
              const active = slot.day === day;
              return (
                <TouchableOpacity
                  key={day}
                  style={[
                    styles.dayChip,
                    active && { backgroundColor: accentColor, borderColor: accentColor },
                  ]}
                  onPress={() => updateSlot(index, "day", day)}
                >
                  <Text
                    style={[
                      styles.dayChipText,
                      active && styles.dayChipTextActive,
                    ]}
                  >
                    {day.slice(0, 3)}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <View style={styles.timeRow}>
            <View style={styles.timeField}>
              <Text style={styles.smallLabel}>Start</Text>
              <TextInput
                style={styles.timeInput}
                value={slot.start}
                onChangeText={(nextValue) => updateSlot(index, "start", nextValue)}
                placeholder="18:00"
                placeholderTextColor="#94A3B8"
                keyboardType="numbers-and-punctuation"
              />
            </View>
            <View style={styles.timeField}>
              <Text style={styles.smallLabel}>End</Text>
              <TextInput
                style={styles.timeInput}
                value={slot.end}
                onChangeText={(nextValue) => updateSlot(index, "end", nextValue)}
                placeholder="21:00"
                placeholderTextColor="#94A3B8"
                keyboardType="numbers-and-punctuation"
              />
            </View>
          </View>
        </View>
      ))}

      <TouchableOpacity
        style={[styles.addBtn, { borderColor: accentColor }]}
        onPress={addSlot}
      >
        <Ionicons name="add-circle-outline" size={18} color={accentColor} />
        <Text style={[styles.addBtnText, { color: accentColor }]}>Add Custom Slot</Text>
      </TouchableOpacity>
      <Text style={styles.limitText}>
        {value.length}/{MAX_AVAILABILITY_SLOTS} slots used
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginTop: 8,
  },
  label: {
    fontSize: 12,
    fontWeight: "700",
    color: "#334155",
    marginBottom: 4,
  },
  hint: {
    fontSize: 11,
    color: "#64748B",
    marginBottom: 10,
    lineHeight: 16,
  },
  presetRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginBottom: 12,
  },
  presetChip: {
    backgroundColor: "#ECFDF5",
    borderWidth: 1,
    borderRadius: 18,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  presetChipText: {
    fontSize: 12,
    fontWeight: "700",
  },
  slotCard: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    borderRadius: 12,
    padding: 12,
    marginBottom: 10,
  },
  slotHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 8,
  },
  slotTitle: {
    fontSize: 13,
    fontWeight: "700",
    color: "#0F172A",
  },
  removeBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: "#FEF2F2",
    alignItems: "center",
    justifyContent: "center",
  },
  smallLabel: {
    fontSize: 11,
    fontWeight: "700",
    color: "#64748B",
    marginBottom: 6,
  },
  dayRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
    marginBottom: 10,
  },
  dayChip: {
    minWidth: 42,
    alignItems: "center",
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    borderRadius: 10,
    paddingVertical: 8,
    paddingHorizontal: 8,
  },
  dayChipText: {
    fontSize: 11,
    fontWeight: "700",
    color: "#334155",
  },
  dayChipTextActive: {
    color: "#FFFFFF",
  },
  timeRow: {
    flexDirection: "row",
    gap: 10,
  },
  timeField: {
    flex: 1,
  },
  timeInput: {
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: "#0F172A",
    fontSize: 14,
  },
  addBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderRadius: 12,
    borderStyle: "dashed",
    paddingVertical: 12,
    gap: 8,
  },
  addBtnText: {
    fontSize: 13,
    fontWeight: "700",
  },
  limitText: {
    marginTop: 8,
    fontSize: 11,
    color: "#64748B",
    textAlign: "right",
  },
});
