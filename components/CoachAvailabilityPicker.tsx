import React from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity } from 'react-native';
import { CoachAvailabilitySlot } from '@/types/coaches';
import { useTheme } from '@/constants/theme';

interface CoachAvailabilityPickerProps {
  slots: CoachAvailabilitySlot[];
  selectedSlotId: string | null;
  onSelectSlot: (slotId: string) => void;
}

export default function CoachAvailabilityPicker({
  slots,
  selectedSlotId,
  onSelectSlot,
}: CoachAvailabilityPickerProps) {
  const { theme, typography } = useTheme();

  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
      {slots.map((slot) => {
        const isSelected = slot.id === selectedSlotId;
        return (
          <TouchableOpacity
            key={slot.id}
            onPress={() => onSelectSlot(slot.id)}
            activeOpacity={0.85}
            style={[
              styles.slot,
              {
                backgroundColor: isSelected
                  ? theme.primary
                  : theme.card,
                borderColor: isSelected
                  ? theme.primary
                  : theme.border,
              },
            ]}
          >
            <Text
              style={[
                typography.bodyMD,
                {
                  color: isSelected ? '#FFFFFF' : theme.text,
                  fontWeight: '700',
                },
              ]}
            >
              {slot.start_time.slice(0, 5)}
            </Text>
            <Text
              style={[
                typography.caption,
                {
                  color: isSelected ? 'rgba(255,255,255,0.84)' : theme.mutedText,
                  marginTop: 2,
                },
              ]}
            >
              {slot.end_time.slice(0, 5)}
            </Text>
          </TouchableOpacity>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  row: {
    paddingVertical: 4,
  },
  slot: {
    minWidth: 94,
    borderRadius: 16,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 14,
    marginRight: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
