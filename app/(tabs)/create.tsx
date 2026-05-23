// app/(tabs)/create.tsx - Create Match with Venue + Slot selection
import { createMatchWithVenueSlot } from "@/services/matches";
import {
  getSlotsByVenueAndDate,
  resolveVenueSlotForAction,
  searchVenuesBySport,
  subscribeToVenueSlots,
  type Venue,
  type VenueSlot,
} from "@/services/venues";
import { formatYMD } from "@/utils/dates";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import DateTimePicker from "@react-native-community/datetimepicker";
import { useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";

const SPORTS = [
  { name: "Football", icon: "soccer" },
  { name: "Cricket", icon: "cricket" },
  { name: "Tennis", icon: "tennis" },
  { name: "Basketball", icon: "basketball" },
  { name: "Badminton", icon: "badminton" },
];

const LEVELS = ["Beginner", "Intermediate", "Advanced", "Professional"];
const MIN_PLAYERS = 2;
const MAX_PLAYERS = 100;

function formatDate(d: Date) {
  return d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
}

function formatTime(t: string) {
  const [h, m] = t.split(":");
  const hour = parseInt(h, 10);
  const ampm = hour >= 12 ? "PM" : "AM";
  const display = hour % 12 || 12;
  return `${display}:${m} ${ampm}`;
}



export default function CreateMatch() {
  const router = useRouter();

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [selectedSport, setSport] = useState<string | null>(null);
  const [selectedLevel, setLevel] = useState<string | null>(null);
  const [maxPlayers, setMaxPlayers] = useState("");

  const [venues, setVenues] = useState<Venue[]>([]);
  const [venuesLoading, setVenuesLoading] = useState(false);
  const [selectedVenue, setVenue] = useState<Venue | null>(null);

  const [selectedDate, setDate] = useState<Date | null>(null);
  const [showDatePicker, setShowDate] = useState(false);

  const [slots, setSlots] = useState<VenueSlot[]>([]);
  const [slotsLoading, setSlotsLoading] = useState(false);
  const [selectedSlot, setSlot] = useState<VenueSlot | null>(null);

  const [isSubmitting, setSubmitting] = useState(false);
  const realtimeUnsub = useRef<(() => void) | null>(null);
  // Tracks whether we are currently submitting OUR OWN booking so the
  // Realtime subscription does not falsely show "Slot Taken" after success.
  const bookingInProgress = useRef(false);

  useEffect(() => {
    if (!selectedSport) {
      setVenues([]);
      setVenue(null);
      return;
    }

    setVenuesLoading(true);
    setVenue(null);
    setDate(null);
    setSlots([]);
    setSlot(null);

    searchVenuesBySport(selectedSport)
      .then(setVenues)
      .catch(() => setVenues([]))
      .finally(() => setVenuesLoading(false));
  }, [selectedSport]);

  useEffect(() => {
    if (realtimeUnsub.current) {
      realtimeUnsub.current();
      realtimeUnsub.current = null;
    }

    if (!selectedVenue || !selectedDate) {
      setSlots([]);
      setSlot(null);
      return;
    }

    const dateStr = formatYMD(selectedDate);
    setSlotsLoading(true);
    setSlot(null);

    getSlotsByVenueAndDate(selectedVenue.id, dateStr)
      .then(setSlots)
      .catch(() => setSlots([]))
      .finally(() => setSlotsLoading(false));

    realtimeUnsub.current = subscribeToVenueSlots(selectedVenue.id, dateStr, (updated) => {
      setSlots(updated);
      setSlot((prev) => {
        if (!prev) return null;
        const refreshed = updated.find((s) => s.id === prev.id);
        // Only alert if slot changed to unavailable AND it wasn't caused by our own booking
        if (refreshed && refreshed.status !== "available" && !bookingInProgress.current) {
          Alert.alert("Slot Taken", "This slot was just booked by someone else. Please choose another.");
          return null;
        }
        return prev;
      });
    });

    return () => {
      if (realtimeUnsub.current) {
        realtimeUnsub.current();
        realtimeUnsub.current = null;
      }
    };
  }, [selectedVenue, selectedDate]);

  const isFormComplete =
    title.trim() &&
    selectedSport &&
    selectedLevel &&
    selectedVenue &&
    selectedDate &&
    selectedSlot &&
    maxPlayers.trim();

  const validate = (): string | null => {
    if (!title.trim()) return "Please enter a match title";
    if (!selectedSport) return "Please select a sport";
    if (!selectedLevel) return "Please select a match level";
    if (!selectedVenue) return "Please select a venue";
    if (!selectedDate) return "Please select a date";
    if (!selectedSlot) return "Please select an available time slot";
    if (!maxPlayers.trim()) return "Please enter maximum players";
    const p = parseInt(maxPlayers, 10);
    if (!Number.isFinite(p)) return "Max players must be a valid number";
    if (p < MIN_PLAYERS) return `Minimum ${MIN_PLAYERS} players required`;
    if (p > MAX_PLAYERS) return `Maximum ${MAX_PLAYERS} players allowed`;
    return null;
  };

  const onCreateMatch = async () => {
    const err = validate();
    if (err) {
      Alert.alert("Invalid Input", err);
      return;
    }

    setSubmitting(true);
    bookingInProgress.current = true;
    const resolvedSlot = await resolveVenueSlotForAction(selectedSlot!);
    if (!resolvedSlot) {
      setSubmitting(false);
      Alert.alert(
        "Slots Not Ready",
        "This venue schedule is visible, but the backend slot records are not published yet. Please generate venue slots first or apply the venue slot migration."
      );
      return;
    }

    const result = await createMatchWithVenueSlot({
      slotId: resolvedSlot.id,
      sport: selectedSport!,
      level: selectedLevel!,
      maxPlayers: parseInt(maxPlayers, 10),
      title: title.trim(),
      description: description.trim() || undefined,
    });
    setSubmitting(false);
    // Clear our own-booking flag shortly after, giving the realtime event time to fire first
    setTimeout(() => { bookingInProgress.current = false; }, 3000);

    if (!result.success) {
      bookingInProgress.current = false;
      if (result.error === "slot_not_available") {
        Alert.alert("Slot Taken", "This slot was just booked by someone else. Please choose another slot.");
        setSlot(null);
      } else if (result.error === "not_authenticated") {
        Alert.alert("Not Logged In", "Please log in to create a match.");
      } else {
        Alert.alert("Could Not Create Match", "Something went wrong. Please try again.");
        if (__DEV__) console.error('[CreateMatch] error:', result.error);
      }
      return;
    }

    Alert.alert("Match Created! 🎉", `Your ${selectedSport} match at ${result.venue_name} is now live and visible in Discover.`, [
      {
        text: "View Match",
        onPress: () => {
          resetForm();
          router.push(`/match/${result.match_id}` as any);
        },
      },
    ]);
  };

  const resetForm = () => {
    setTitle("");
    setDescription("");
    setSport(null);
    setLevel(null);
    setMaxPlayers("");
    setVenue(null);
    setDate(null);
    setSlots([]);
    setSlot(null);
  };

  const onDateChange = (_: any, date?: Date) => {
    setShowDate(false);
    if (date) {
      setDate(date);
      setSlot(null);
    }
  };

  return (
    <ScrollView
      style={styles.container}
      showsVerticalScrollIndicator={false}
      contentContainerStyle={{ paddingBottom: 140 }}
      keyboardShouldPersistTaps="handled"
    >
      <View style={styles.header}>
        <Text style={styles.pageTitle}>Create Match</Text>
        <Text style={styles.pageSubtitle}>Pick a venue, choose a slot, and go!</Text>
      </View>

      <SectionLabel>Match Title</SectionLabel>
      <View style={[styles.inputBox, title.trim() && styles.inputBoxFilled]}>
        <Ionicons name="text-outline" size={18} color="#64748B" />
        <TextInput
          placeholder="e.g. Weekend Knockout"
          placeholderTextColor="#94A3B8"
          style={styles.textInput}
          value={title}
          onChangeText={setTitle}
        />
      </View>

      <SectionLabel>Description (Optional)</SectionLabel>
      <View style={[styles.inputBox, { height: 72, alignItems: "flex-start" }]}>
        <Ionicons name="document-text-outline" size={18} color="#64748B" style={{ marginTop: 2 }} />
        <TextInput
          placeholder="Rules, equipment, notes..."
          placeholderTextColor="#94A3B8"
          style={[styles.textInput, { height: "100%", textAlignVertical: "top" }]}
          value={description}
          onChangeText={setDescription}
          multiline
        />
      </View>

      <SectionLabel>Select Sport</SectionLabel>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
        {SPORTS.map(({ name, icon }) => {
          const active = selectedSport === name;
          return (
            <TouchableOpacity
              key={name}
              style={[styles.sportChip, active && styles.sportChipActive]}
              onPress={() => setSport(name)}
            >
              <MaterialCommunityIcons name={icon as any} size={18} color={active ? "#FFF" : "#16A34A"} />
              <Text style={[styles.sportText, active && styles.sportTextActive]}>{name}</Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      <SectionLabel>Match Level</SectionLabel>
      <View style={styles.levelRow}>
        {LEVELS.map((lv) => {
          const active = selectedLevel === lv;
          return (
            <TouchableOpacity key={lv} style={[styles.levelChip, active && styles.levelChipActive]} onPress={() => setLevel(lv)}>
              <Text style={[styles.levelText, active && styles.levelTextActive]}>{lv}</Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {selectedSport && (
        <>
          <SectionLabel>Select Venue</SectionLabel>
          {venuesLoading ? (
            <LoadingRow label="Finding venues..." />
          ) : venues.length === 0 ? (
            <EmptyState icon="location-outline" text={`No venues found for ${selectedSport}.`} />
          ) : (
            venues.map((v) => {
              const active = selectedVenue?.id === v.id;
              return (
                <TouchableOpacity
                  key={v.id}
                  style={[styles.venueCard, active && styles.venueCardActive]}
                  onPress={() => {
                    setVenue(v);
                    setDate(null);
                    setSlots([]);
                    setSlot(null);
                  }}
                  activeOpacity={0.75}
                >
                  <View style={styles.venueCardInner}>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.venueName, active && styles.venueNameActive]} numberOfLines={1}>
                        {v.name}
                      </Text>
                      <Text style={styles.venueCity} numberOfLines={1}>
                        <Ionicons name="location-outline" size={12} /> {v.city}
                        {v.address ? `  -  ${v.address}` : ""}
                      </Text>
                      {v.price_per_hour !== undefined && (
                        <Text style={styles.venuePrice}>
                          {v.price_per_hour === 0 ? "Free" : `PKR ${v.price_per_hour}/hr`}
                        </Text>
                      )}
                      {v.sports && (
                        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                          <View style={styles.sportTagRow}>
                            {v.sports.slice(0, 4).map((s) => (
                              <View key={s} style={[styles.sportTag, s === selectedSport && styles.sportTagHighlight]}>
                                <Text style={[styles.sportTagText, s === selectedSport && styles.sportTagTextHighlight]}>{s}</Text>
                              </View>
                            ))}
                          </View>
                        </ScrollView>
                      )}
                    </View>
                    {active && <Ionicons name="checkmark-circle" size={24} color="#16A34A" style={{ marginLeft: 8 }} />}
                  </View>
                </TouchableOpacity>
              );
            })
          )}
        </>
      )}

      {selectedVenue && (
        <>
          <SectionLabel>Select Date</SectionLabel>
          <TouchableOpacity
            style={[styles.dateBox, selectedDate && styles.dateBoxSelected]}
            onPress={() => setShowDate(true)}
          >
            <Ionicons name="calendar-outline" size={20} color={selectedDate ? "#16A34A" : "#64748B"} />
            <Text style={[styles.dateText, selectedDate && styles.dateTextSelected]}>
              {selectedDate ? formatDate(selectedDate) : "Tap to choose a date"}
            </Text>
          </TouchableOpacity>
          {showDatePicker && (
            <DateTimePicker
              value={selectedDate ?? new Date()}
              mode="date"
              display={Platform.OS === "ios" ? "inline" : "default"}
              minimumDate={new Date()}
              onChange={onDateChange}
            />
          )}
        </>
      )}

      {selectedVenue && selectedDate && (
        <>
          <SectionLabel>Available Slots - {formatDate(selectedDate)}</SectionLabel>
          {slotsLoading ? (
            <LoadingRow label="Loading slots..." />
          ) : slots.length === 0 ? (
            <EmptyState icon="time-outline" text="No slots available for this date." />
          ) : (
            <View style={styles.slotsGrid}>
              {slots.map((slot) => {
                const isAvailable = slot.status === "available";
                const isSelected = selectedSlot?.id === slot.id;
                return (
                  <TouchableOpacity
                    key={slot.id}
                    style={[
                      styles.slotChip,
                      !isAvailable && styles.slotChipDisabled,
                      isSelected && styles.slotChipSelected,
                    ]}
                    onPress={() => isAvailable && setSlot(slot)}
                    disabled={!isAvailable}
                    activeOpacity={0.7}
                  >
                    <Text style={[styles.slotTime, !isAvailable && styles.slotTimeDisabled, isSelected && styles.slotTimeSelected]}>
                      {formatTime(slot.start_time)}
                    </Text>
                    <Text style={[styles.slotStatus, !isAvailable && styles.slotStatusDisabled]}>
                      {slot.status === "available" ? "Free" : slot.status === "booked" ? "Booked" : "Blocked"}
                    </Text>
                    {isSelected && <Ionicons name="checkmark-circle" size={14} color="#FFF" style={{ marginTop: 2 }} />}
                  </TouchableOpacity>
                );
              })}
            </View>
          )}
          {selectedSlot && (
            <View style={styles.slotSelectedBanner}>
              <Ionicons name="time" size={16} color="#16A34A" />
              <Text style={styles.slotSelectedText}>
                {formatTime(selectedSlot.start_time)} - {formatTime(selectedSlot.end_time)} selected
              </Text>
            </View>
          )}
        </>
      )}

      <SectionLabel>
        Max Players <Text style={styles.hint}>({MIN_PLAYERS}-{MAX_PLAYERS})</Text>
      </SectionLabel>
      <View style={[styles.inputBox, maxPlayers.trim() && styles.inputBoxFilled]}>
        <Ionicons name="people-outline" size={18} color="#64748B" />
        <TextInput
          placeholder="e.g. 10"
          placeholderTextColor="#94A3B8"
          keyboardType="number-pad"
          style={styles.textInput}
          value={maxPlayers}
          onChangeText={setMaxPlayers}
        />
        {maxPlayers.trim() && <Text style={styles.playerBadge}>{maxPlayers}</Text>}
      </View>

      {isFormComplete && (
        <View style={styles.summaryCard}>
          <Text style={styles.summaryTitle}>Match Summary</Text>
          <SummaryRow label="Sport" value={selectedSport!} />
          <SummaryRow label="Level" value={selectedLevel!} />
          <SummaryRow label="Venue" value={selectedVenue!.name} />
          <SummaryRow label="Date" value={formatDate(selectedDate!)} />
          <SummaryRow label="Time" value={`${formatTime(selectedSlot!.start_time)} - ${formatTime(selectedSlot!.end_time)}`} />
          <SummaryRow label="Players" value={`1-${maxPlayers}`} />
          {selectedVenue!.price_per_hour !== undefined && (
            <SummaryRow label="Price" value={selectedVenue!.price_per_hour === 0 ? "Free" : `PKR ${selectedVenue!.price_per_hour}`} />
          )}
        </View>
      )}

      <TouchableOpacity
        style={[styles.createBtn, (!isFormComplete || isSubmitting) && styles.createBtnDisabled]}
        onPress={onCreateMatch}
        disabled={!isFormComplete || isSubmitting}
      >
        {isSubmitting ? (
          <>
            <ActivityIndicator color="#FFF" size={20} />
            <Text style={styles.createBtnText}>Creating...</Text>
          </>
        ) : (
          <>
            <Ionicons name="add-circle-outline" size={22} color="#FFF" />
            <Text style={styles.createBtnText}>Create Match</Text>
          </>
        )}
      </TouchableOpacity>
    </ScrollView>
  );
}

function SectionLabel({ children }: { children: React.ReactNode }) {
  return <Text style={styles.sectionLabel}>{children}</Text>;
}

function LoadingRow({ label }: { label: string }) {
  return (
    <View style={styles.loadingRow}>
      <ActivityIndicator color="#16A34A" size="small" />
      <Text style={styles.loadingText}>{label}</Text>
    </View>
  );
}

function EmptyState({ icon, text }: { icon: any; text: string }) {
  return (
    <View style={styles.emptyState}>
      <Ionicons name={icon} size={28} color="#94A3B8" />
      <Text style={styles.emptyText}>{text}</Text>
    </View>
  );
}

function SummaryRow({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.summaryRow}>
      <Text style={styles.summaryLabel}>{label}:</Text>
      <Text style={styles.summaryValue} numberOfLines={1}>
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#F8FAFC", paddingHorizontal: 16 },
  header: { marginTop: 16, marginBottom: 18 },
  pageTitle: { fontSize: 28, fontWeight: "800", color: "#0F172A" },
  pageSubtitle: { marginTop: 4, fontSize: 13, color: "#64748B" },
  sectionLabel: { marginTop: 18, marginBottom: 8, fontSize: 14, fontWeight: "700", color: "#0F172A" },
  hint: { fontSize: 11, fontWeight: "500", color: "#94A3B8" },

  inputBox: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFF",
    borderWidth: 1.5,
    borderColor: "#E2E8F0",
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 11,
  },
  inputBoxFilled: { borderColor: "#16A34A", backgroundColor: "#F0FDF4" },
  textInput: { flex: 1, marginLeft: 8, fontSize: 14, color: "#0F172A", padding: 0 },
  playerBadge: {
    backgroundColor: "#16A34A",
    color: "#FFF",
    fontWeight: "700",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
    fontSize: 12,
    marginLeft: 8,
  },

  chipRow: { paddingVertical: 2, gap: 8 },
  sportChip: {
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#F1F5F9",
    paddingVertical: 10,
    paddingHorizontal: 10,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: "transparent",
    minWidth: 72,
  },
  sportChipActive: { backgroundColor: "#16A34A", borderColor: "#16A34A" },
  sportText: { marginTop: 4, fontWeight: "600", color: "#16A34A", fontSize: 10, textAlign: "center" },
  sportTextActive: { color: "#FFF" },

  levelRow: { flexDirection: "row", gap: 8 },
  levelChip: {
    flex: 1,
    backgroundColor: "#F1F5F9",
    paddingVertical: 10,
    borderRadius: 11,
    alignItems: "center",
    borderWidth: 1.5,
    borderColor: "#E2E8F0",
  },
  levelChipActive: { backgroundColor: "#16A34A", borderColor: "#16A34A" },
  levelText: { fontWeight: "600", color: "#334155", fontSize: 11 },
  levelTextActive: { color: "#FFF" },

  venueCard: {
    backgroundColor: "#FFF",
    borderWidth: 1.5,
    borderColor: "#E2E8F0",
    borderRadius: 14,
    padding: 14,
    marginBottom: 10,
  },
  venueCardActive: { borderColor: "#16A34A", backgroundColor: "#F0FDF4" },
  venueCardInner: { flexDirection: "row", alignItems: "center" },
  venueName: { fontSize: 15, fontWeight: "700", color: "#0F172A", marginBottom: 2 },
  venueNameActive: { color: "#15803D" },
  venueCity: { fontSize: 12, color: "#64748B", marginBottom: 2 },
  venuePrice: { fontSize: 12, fontWeight: "700", color: "#16A34A", marginBottom: 4 },
  sportTagRow: { flexDirection: "row", gap: 6, marginTop: 4 },
  sportTag: { backgroundColor: "#F1F5F9", paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8 },
  sportTagHighlight: { backgroundColor: "#DCFCE7" },
  sportTagText: { fontSize: 10, color: "#475569", fontWeight: "600" },
  sportTagTextHighlight: { color: "#15803D" },

  dateBox: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFF",
    borderWidth: 1.5,
    borderColor: "#E2E8F0",
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 13,
  },
  dateBoxSelected: { borderColor: "#16A34A", backgroundColor: "#F0FDF4" },
  dateText: { marginLeft: 10, fontSize: 14, color: "#64748B" },
  dateTextSelected: { color: "#16A34A", fontWeight: "600" },

  slotsGrid: { flexDirection: "row", flexWrap: "wrap", gap: 10, marginBottom: 4 },
  slotChip: {
    width: "22%",
    alignItems: "center",
    backgroundColor: "#F0FDF4",
    borderWidth: 1.5,
    borderColor: "#22C55E",
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 4,
  },
  slotChipSelected: { backgroundColor: "#16A34A", borderColor: "#15803D" },
  slotChipDisabled: { backgroundColor: "#F1F5F9", borderColor: "#E2E8F0", opacity: 0.7 },
  slotTime: { fontSize: 11, fontWeight: "700", color: "#16A34A", textAlign: "center" },
  slotTimeSelected: { color: "#FFF" },
  slotTimeDisabled: { color: "#94A3B8", textDecorationLine: "line-through" },
  slotStatus: { fontSize: 9, color: "#16A34A", fontWeight: "600", marginTop: 2 },
  slotStatusDisabled: { color: "#94A3B8" },
  slotSelectedBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "#ECFDF5",
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginBottom: 4,
  },
  slotSelectedText: { color: "#16A34A", fontWeight: "600", fontSize: 13 },

  summaryCard: {
    marginTop: 16,
    backgroundColor: "#F0FDF4",
    borderWidth: 1.5,
    borderColor: "#22C55E",
    borderRadius: 14,
    padding: 14,
  },
  summaryTitle: { fontSize: 13, fontWeight: "700", color: "#16A34A", marginBottom: 10 },
  summaryRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: "#D4FCD7",
  },
  summaryLabel: { fontSize: 12, fontWeight: "600", color: "#64748B" },
  summaryValue: { fontSize: 12, fontWeight: "700", color: "#15803D", flex: 1, textAlign: "right", marginLeft: 10 },

  createBtn: {
    marginTop: 20,
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "#16A34A",
    paddingVertical: 14,
    borderRadius: 14,
    gap: 8,
  },
  createBtnDisabled: { backgroundColor: "#D1D5DB", opacity: 0.6 },
  createBtnText: { color: "#FFF", fontWeight: "800", fontSize: 15 },

  loadingRow: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 14 },
  loadingText: { color: "#64748B", fontSize: 13 },
  emptyState: { alignItems: "center", paddingVertical: 20, gap: 8 },
  emptyText: { color: "#94A3B8", fontSize: 13, textAlign: "center" },
});
