import { createVenueBooking, getVenueById, getVenueSlots, type Venue, type VenueSlot } from '@/services/venues';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import DateTimePicker from '@react-native-community/datetimepicker';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Alert, Linking, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import SlotPicker from '@/components/SlotPicker';

export default function VenueDetail() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [venue, setVenue] = useState<Venue | null>(null);
  const [slots, setSlots] = useState<VenueSlot[]>([]);
  const [selectedSlot, setSelectedSlot] = useState<VenueSlot | null>(null);
  const [bookingDate, setBookingDate] = useState(new Date());
  const [showDate, setShowDate] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [bookingLoading, setBookingLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const formattedDate = useMemo(
    () => bookingDate.toISOString().split('T')[0],
    [bookingDate]
  );

  useEffect(() => {
    if (!id) {
      setError('Venue ID is missing.');
      setLoading(false);
      return;
    }
    loadVenue();
  }, [id]);

  useEffect(() => {
    if (!venue) return;
    loadSlots();
  }, [venue, formattedDate]);

  const loadVenue = async () => {
    setLoading(true);
    setError(null);

    try {
      const venuePayload = await getVenueById(String(id));
      setVenue(venuePayload);
      if (!venuePayload) {
        setError('Venue not found.');
      }
    } catch (err: any) {
      console.error('Failed to load venue', err);
      setError(err?.message || 'Unable to load venue details.');
      setVenue(null);
    } finally {
      setLoading(false);
    }
  };

  const loadSlots = async () => {
    if (!venue) return;
    setLoadingSlots(true);
    try {
      const venueSlots = await getVenueSlots(venue.id, formattedDate);
      setSlots(venueSlots);
      setSelectedSlot((current) =>
        venueSlots.find((slot) => slot.id === current?.id) ?? null
      );
    } catch (error) {
      console.error('Failed to load slots', error);
    } finally {
      setLoadingSlots(false);
    }
  };

  const onBook = async () => {
    if (!venue || !selectedSlot) {
      Alert.alert('Select a slot', 'Please choose an available slot to book.');
      return;
    }

    setBookingLoading(true);
    const result = await createVenueBooking({
      venueId: venue.id,
      slotId: selectedSlot.id,
      bookingDate: selectedSlot.date,
      startTime: selectedSlot.start_time,
      endTime: selectedSlot.end_time,
      totalPrice: venue.price_per_hour ?? 0,
    });
    setBookingLoading(false);

    if (result.error) {
      Alert.alert('Booking failed', result.error.message || 'Unable to complete booking.');
      return;
    }

    Alert.alert('Booked', 'Your slot has been confirmed.', [
      { text: 'OK', onPress: () => router.back() },
    ]);
  };

  if (loading) {
    return (
      <View style={styles.center}>
        <Text style={styles.loadingText}>Loading venue...</Text>
      </View>
    );
  }

  if (error) {
    return (
      <View style={styles.center}>
        <Text style={styles.loadingText}>{error}</Text>
      </View>
    );
  }

  if (!venue) {
    return (
      <View style={styles.center}>
        <Text style={styles.loadingText}>Venue not found.</Text>
      </View>
    );
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={{ paddingBottom: 40 }}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()}>
          <Ionicons name="arrow-back" size={24} color="#FFFFFF" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Venue Details</Text>
      </View>

      <View style={styles.card}>
        <Text style={styles.title}>{venue.name}</Text>
        <Text style={styles.meta}>{venue.address || 'Location not available'}</Text>
        <View style={styles.ratingRow}>
          <Ionicons name="star" size={16} color="#F59E0B" />
          <Text style={styles.rating}>{venue.rating ?? 'N/A'} rating</Text>
        </View>
        {venue.phone ? <Text style={styles.meta}>Phone: {venue.phone}</Text> : null}
        {venue.hours ? <Text style={styles.meta}>Hours: {venue.hours}</Text> : null}
        {venue.surface_type ? <Text style={styles.meta}>Surface: {venue.surface_type}</Text> : null}
        <View style={styles.sportsRow}>
          {(venue.sports ?? []).map((sport) => (
            <View key={sport} style={styles.sportChip}>
              <Text style={styles.sportText}>{sport}</Text>
            </View>
          ))}
        </View>
        {venue.google_maps_url ? (
          <TouchableOpacity style={styles.mapsBtn} onPress={() => Linking.openURL(venue.google_maps_url!)}>
            <MaterialCommunityIcons name="google-maps" size={18} color="#166534" />
            <Text style={styles.mapsText}>Open in Google Maps</Text>
          </TouchableOpacity>
        ) : null}
      </View>

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Choose a date</Text>
        <TouchableOpacity style={styles.inputBox} onPress={() => setShowDate(true)}>
          <Ionicons name="calendar-outline" size={18} color="#16A34A" />
          <Text style={styles.inputText}>{bookingDate.toDateString()}</Text>
        </TouchableOpacity>
        {showDate && (
          <DateTimePicker
            value={bookingDate}
            mode="date"
            minimumDate={new Date()}
            onChange={(_, selected) => {
              setShowDate(false);
              if (selected) {
                const fixed = new Date(selected);
                fixed.setHours(bookingDate.getHours(), bookingDate.getMinutes(), 0, 0);
                setBookingDate(fixed);
              }
            }}
          />
        )}

        <Text style={[styles.sectionTitle, { marginTop: 8 }]}>Available slots</Text>
        {loadingSlots ? (
          <View style={styles.loadingSlots}>
            <Text style={styles.loadingText}>Loading slots...</Text>
          </View>
        ) : (
          <SlotPicker
            slots={slots}
            selectedSlotId={selectedSlot?.id}
            onSelect={setSelectedSlot}
          />
        )}

        <TouchableOpacity
          style={[styles.bookBtn, !selectedSlot && styles.bookBtnDisabled]}
          disabled={!selectedSlot || bookingLoading}
          onPress={onBook}
        >
          <Text style={styles.bookText}>{bookingLoading ? 'Booking...' : 'Confirm Booking'}</Text>
        </TouchableOpacity>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8FAFC' },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 16 },
  header: { backgroundColor: '#16A34A', padding: 16, flexDirection: 'row', alignItems: 'center' },
  headerTitle: { color: '#FFFFFF', marginLeft: 12, fontSize: 20, fontWeight: '800' },
  card: { backgroundColor: '#FFFFFF', margin: 16, marginBottom: 0, padding: 16, borderRadius: 16, borderWidth: 1, borderColor: '#E5E7EB' },
  title: { fontSize: 20, fontWeight: '800', color: '#0F172A' },
  meta: { color: '#64748B', marginTop: 8, fontSize: 13 },
  ratingRow: { flexDirection: 'row', alignItems: 'center', marginTop: 10 },
  rating: { marginLeft: 6, color: '#92400E', fontWeight: '700' },
  sportsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 12 },
  sportChip: { backgroundColor: '#DCFCE7', borderRadius: 10, paddingHorizontal: 10, paddingVertical: 5, marginRight: 6, marginBottom: 6 },
  sportText: { color: '#166534', fontWeight: '700', fontSize: 12 },
  mapsBtn: { marginTop: 16, backgroundColor: '#ECFDF5', borderRadius: 12, padding: 12, flexDirection: 'row', justifyContent: 'center', alignItems: 'center' },
  mapsText: { marginLeft: 8, color: '#166534', fontWeight: '800' },
  sectionTitle: { fontSize: 16, fontWeight: '800', color: '#0F172A', marginBottom: 12 },
  inputBox: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#F8FAFC', borderWidth: 1, borderColor: '#E5E7EB', borderRadius: 12, padding: 12, marginBottom: 10 },
  inputText: { marginLeft: 10, color: '#0F172A', fontWeight: '700' },
  loadingSlots: { paddingVertical: 20, alignItems: 'center' },
  loadingText: { color: '#475569', fontSize: 14 },
  bookBtn: { backgroundColor: '#16A34A', borderRadius: 12, padding: 14, alignItems: 'center', marginTop: 14 },
  bookBtnDisabled: { backgroundColor: '#94A3B8' },
  bookText: { color: '#FFFFFF', fontWeight: '800' },
});
