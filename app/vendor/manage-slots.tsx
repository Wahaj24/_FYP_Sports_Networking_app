import { useEffect, useMemo, useState } from "react";
import { useRouter } from "expo-router";
import DateTimePicker from "@react-native-community/datetimepicker";
import { ActivityIndicator, Alert, FlatList, RefreshControl, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { getVendorVenues, getVenueSlots, blockVenueSlot, unblockVenueSlot, type Venue, type VenueSlot } from "@/services/venues";

export default function VendorManageSlotsPage() {
  const router = useRouter();
  const [venues, setVenues] = useState<Venue[]>([]);
  const [selectedVenue, setSelectedVenue] = useState<Venue | null>(null);
  const [selectedDate, setSelectedDate] = useState(new Date());
  const [slots, setSlots] = useState<VenueSlot[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [showDatePicker, setShowDatePicker] = useState(false);

  const loadVendorVenues = async () => {
    try {
      setLoading(true);
      const venuesData = await getVendorVenues();
      setVenues(venuesData || []);
      if (!selectedVenue && venuesData?.length) {
        setSelectedVenue(venuesData[0]);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const fetchSlots = async (venueId: string, date: string) => {
    try {
      const slotData = await getVenueSlots(venueId, date);
      setSlots(slotData || []);
    } catch (err) {
      console.error(err);
      setSlots([]);
    }
  };

  useEffect(() => {
    loadVendorVenues();
  }, []);

  useEffect(() => {
    if (selectedVenue) {
      fetchSlots(selectedVenue.id, selectedDate.toISOString().slice(0, 10));
    }
  }, [selectedVenue, selectedDate]);

  const refresh = async () => {
    setRefreshing(true);
    if (selectedVenue) {
      await fetchSlots(selectedVenue.id, selectedDate.toISOString().slice(0, 10));
    }
    setRefreshing(false);
  };

  const formatDate = (date: Date) => date.toISOString().slice(0, 10);

  const toggleSlot = async (slot: VenueSlot) => {
    if (slot.status === "booked") {
      Alert.alert("Cannot change slot", "Booked slots can only be released after cancellation.");
      return;
    }

    try {
      if (slot.status === "available") {
        await blockVenueSlot(slot.id);
      } else if (slot.status === "blocked") {
        await unblockVenueSlot(slot.id);
      }
      if (selectedVenue) {
        await fetchSlots(selectedVenue.id, formatDate(selectedDate));
      }
    } catch (err: any) {
      Alert.alert("Update failed", err?.message || "Unable to update slot status.");
    }
  };

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color="#16A34A" size="large" />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.headerRow}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
          <Text style={styles.backText}>Back</Text>
        </TouchableOpacity>
        <Text style={styles.pageTitle}>Manage Slots</Text>
      </View>

      <View style={styles.selectorRow}>
        <View style={styles.pickerBox}>
          <Text style={styles.label}>Venue</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.venueScroll} contentContainerStyle={styles.venueScrollContent}>
            {venues.map((venue) => (
              <TouchableOpacity
                key={venue.id}
                style={[styles.venueOption, selectedVenue?.id === venue.id && styles.venueOptionSelected]}
                onPress={() => setSelectedVenue(venue)}
              >
                <Text style={[styles.venueOptionText, selectedVenue?.id === venue.id && styles.venueOptionTextSelected]} numberOfLines={1}>
                  {venue.name}
                </Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        </View>
      </View>

      <View style={styles.dateRow}>
        <Text style={styles.label}>Date</Text>
        <TouchableOpacity style={styles.dateButton} onPress={() => setShowDatePicker(true)}>
          <Text style={styles.dateButtonText}>{formatDate(selectedDate)}</Text>
        </TouchableOpacity>
      </View>

      <FlatList
        data={slots}
        keyExtractor={(item) => item.id}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} colors={['#16A34A']} />}
        contentContainerStyle={slots.length === 0 ? styles.emptySlotList : styles.slotListContent}
        ListEmptyComponent={
          <View style={styles.emptyState}>
            <Text style={styles.emptyTitle}>No slots available</Text>
            <Text style={styles.emptySubtitle}>Create or publish slots in the backend, then refresh.</Text>
          </View>
        }
        renderItem={({ item }) => (
          <View style={styles.slotRow}>
            <View>
              <Text style={styles.slotTime}>{item.start_time} - {item.end_time}</Text>
              <Text style={styles.slotStatus}>{item.status.charAt(0).toUpperCase() + item.status.slice(1)}</Text>
            </View>
            <TouchableOpacity
              style={[styles.slotAction, item.status === 'booked' ? styles.slotActionDisabled : styles.slotActionButton]}
              onPress={() => toggleSlot(item)}
              disabled={item.status === 'booked'}
            >
              <Text style={[styles.slotActionText, item.status === 'booked' && styles.slotActionTextDisabled]}>
                {item.status === 'available' ? 'Block' : 'Unblock'}
              </Text>
            </TouchableOpacity>
          </View>
        )}
      />

      {showDatePicker && (
        <DateTimePicker
          value={selectedDate}
          mode="date"
          minimumDate={new Date()}
          onChange={(_, chosen) => {
            setShowDatePicker(false);
            if (chosen) setSelectedDate(chosen);
          }}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F8FAFC',
    padding: 16,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
  },
  backButton: {
    marginRight: 12,
    paddingHorizontal: 10,
    paddingVertical: 8,
    backgroundColor: '#ECFDF5',
    borderRadius: 10,
  },
  backText: {
    color: '#166534',
    fontWeight: '700',
  },
  pageTitle: {
    fontSize: 22,
    fontWeight: '800',
    color: '#0F172A',
  },
  selectorRow: {
    marginBottom: 16,
  },
  pickerBox: {
    gap: 8,
  },
  label: {
    color: '#475569',
    fontSize: 13,
    fontWeight: '700',
    marginBottom: 8,
  },
  venueScroll: {
    width: '100%',
  },
  venueScrollContent: {
    gap: 8,
  },
  venueOption: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  venueOptionSelected: {
    backgroundColor: '#16A34A',
    borderColor: '#16A34A',
  },
  venueOptionText: {
    fontSize: 13,
    color: '#0F172A',
    fontWeight: '700',
    maxWidth: 180,
  },
  venueOptionTextSelected: {
    color: '#FFFFFF',
  },
  dateRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  dateButton: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  dateButtonText: {
    color: '#0F172A',
    fontWeight: '700',
  },
  slotRow: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 16,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  slotTime: {
    fontSize: 14,
    fontWeight: '800',
    color: '#0F172A',
  },
  slotStatus: {
    color: '#64748B',
    marginTop: 4,
    fontSize: 12,
  },
  slotAction: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 14,
  },
  slotActionButton: {
    backgroundColor: '#16A34A',
  },
  slotActionDisabled: {
    backgroundColor: '#E5E7EB',
  },
  slotActionText: {
    color: '#FFFFFF',
    fontWeight: '800',
    fontSize: 12,
  },
  slotActionTextDisabled: {
    color: '#64748B',
  },
  emptySlotList: {
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  emptyState: {
    alignItems: 'center',
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#0F172A',
    marginBottom: 8,
  },
  emptySubtitle: {
    color: '#64748B',
    fontSize: 13,
    textAlign: 'center',
    maxWidth: 260,
  },
  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
  },
});
