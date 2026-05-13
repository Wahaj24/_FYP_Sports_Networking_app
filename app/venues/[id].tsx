import { createVenueBooking, getVenueById, type Venue } from "@/services/venues";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import DateTimePicker from "@react-native-community/datetimepicker";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { Alert, Linking, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";

export default function VenueDetail() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [venue, setVenue] = useState<Venue | null>(null);
  const [bookingDate, setBookingDate] = useState(new Date());
  const [duration, setDuration] = useState("60");
  const [showDate, setShowDate] = useState(false);
  const [showTime, setShowTime] = useState(false);

  useEffect(() => {
    if (!id) return;
    getVenueById(id).then(setVenue);
  }, [id]);

  const onBook = async () => {
    if (!venue) return;
    const parsedDuration = Math.max(30, parseInt(duration, 10) || 60);
    const { error } = await createVenueBooking({
      venueId: venue.id,
      startsAt: bookingDate.toISOString(),
      durationMinutes: parsedDuration,
    });

    if (error) {
      Alert.alert("Booking failed", error.message);
      return;
    }

    Alert.alert("Venue booked", "Your booking is confirmed for the selected time.");
  };

  if (!venue) {
    return <View style={styles.center}><Text>Loading venue...</Text></View>;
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
        <Text style={styles.meta}>{venue.address}</Text>
        <View style={styles.ratingRow}>
          <Ionicons name="star" size={16} color="#F59E0B" />
          <Text style={styles.rating}>{venue.rating ?? "N/A"} rating</Text>
        </View>
        {venue.phone ? <Text style={styles.meta}>Phone: {venue.phone}</Text> : null}
        {venue.hours ? <Text style={styles.meta}>Hours: {venue.hours}</Text> : null}
        {venue.surface_type ? <Text style={styles.meta}>Surface: {venue.surface_type}</Text> : null}
        <View style={styles.sportsRow}>
          {(venue.sports ?? []).map((sport) => (
            <View key={sport} style={styles.sportChip}><Text style={styles.sportText}>{sport}</Text></View>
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
        <Text style={styles.sectionTitle}>Book This Venue</Text>
        <TouchableOpacity style={styles.inputBox} onPress={() => setShowDate(true)}>
          <Ionicons name="calendar-outline" size={18} color="#16A34A" />
          <Text style={styles.inputText}>{bookingDate.toLocaleDateString()}</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.inputBox} onPress={() => setShowTime(true)}>
          <Ionicons name="time-outline" size={18} color="#16A34A" />
          <Text style={styles.inputText}>{bookingDate.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</Text>
        </TouchableOpacity>
        <View style={styles.inputBox}>
          <Ionicons name="hourglass-outline" size={18} color="#16A34A" />
          <TextInput value={duration} onChangeText={setDuration} keyboardType="number-pad" style={styles.textInput} placeholder="Duration minutes" />
        </View>
        <TouchableOpacity style={styles.bookBtn} onPress={onBook}>
          <Text style={styles.bookText}>Confirm Booking</Text>
        </TouchableOpacity>
      </View>

      {showDate && (
        <DateTimePicker
          value={bookingDate}
          mode="date"
          minimumDate={new Date()}
          onChange={(_, selected) => {
            setShowDate(false);
            if (selected) {
              const next = new Date(selected);
              next.setHours(bookingDate.getHours(), bookingDate.getMinutes(), 0, 0);
              setBookingDate(next);
            }
          }}
        />
      )}
      {showTime && (
        <DateTimePicker
          value={bookingDate}
          mode="time"
          onChange={(_, selected) => {
            setShowTime(false);
            if (selected) {
              const next = new Date(bookingDate);
              next.setHours(selected.getHours(), selected.getMinutes(), 0, 0);
              setBookingDate(next);
            }
          }}
        />
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#F8FAFC" },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  header: { backgroundColor: "#16A34A", padding: 16, flexDirection: "row", alignItems: "center" },
  headerTitle: { color: "#FFFFFF", marginLeft: 12, fontSize: 20, fontWeight: "800" },
  card: { backgroundColor: "#FFFFFF", margin: 16, marginBottom: 0, padding: 16, borderRadius: 16, borderWidth: 1, borderColor: "#E5E7EB" },
  title: { fontSize: 20, fontWeight: "800", color: "#0F172A" },
  meta: { color: "#64748B", marginTop: 8, fontSize: 13 },
  ratingRow: { flexDirection: "row", alignItems: "center", marginTop: 10 },
  rating: { marginLeft: 6, color: "#92400E", fontWeight: "700" },
  sportsRow: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 12 },
  sportChip: { backgroundColor: "#DCFCE7", borderRadius: 10, paddingHorizontal: 10, paddingVertical: 5 },
  sportText: { color: "#166534", fontWeight: "700", fontSize: 12 },
  mapsBtn: { marginTop: 16, backgroundColor: "#ECFDF5", borderRadius: 12, padding: 12, flexDirection: "row", justifyContent: "center", alignItems: "center" },
  mapsText: { marginLeft: 8, color: "#166534", fontWeight: "800" },
  sectionTitle: { fontSize: 16, fontWeight: "800", color: "#0F172A", marginBottom: 12 },
  inputBox: { flexDirection: "row", alignItems: "center", backgroundColor: "#F8FAFC", borderWidth: 1, borderColor: "#E5E7EB", borderRadius: 12, padding: 12, marginBottom: 10 },
  inputText: { marginLeft: 10, color: "#0F172A", fontWeight: "700" },
  textInput: { flex: 1, marginLeft: 10, color: "#0F172A" },
  bookBtn: { backgroundColor: "#16A34A", borderRadius: 12, padding: 14, alignItems: "center", marginTop: 4 },
  bookText: { color: "#FFFFFF", fontWeight: "800" },
});
