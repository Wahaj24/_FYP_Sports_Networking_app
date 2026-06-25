// app/(tabs)/create.tsx - Create Match with Venue + Slot selection
import { useTheme, Colors } from "@/constants/theme";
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
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useToast } from "@/hooks/useToast";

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

export default function CreateMatchScreen() {
  const router = useRouter();
  const { theme, isDark } = useTheme();
  const styles = getStyles(theme, isDark);
  const { showToast, showErrorToast } = useToast();
  const insets = useSafeAreaInsets();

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
    searchVenuesBySport(selectedSport)
      .then((data) => setVenues(data || []))
      .catch((err) => {
        if (__DEV__) console.error("Failed to load venues", err);
        showToast({ type: "error", message: `Failed to load venues for ${selectedSport}` });
      })
      .finally(() => setVenuesLoading(false));
  }, [selectedSport, showToast]);

  const loadSlots = async () => {
    if (!selectedVenue || !selectedDate) return;
    setSlotsLoading(true);
    try {
      const dateStr = formatYMD(selectedDate);
      const data = await getSlotsByVenueAndDate(selectedVenue.id, dateStr);

      const isToday = dateStr === formatYMD(new Date());
      let filteredSlots = data || [];
      if (isToday) {
        const now = new Date();
        const currentHour = now.getHours();
        const currentMinute = now.getMinutes();

        filteredSlots = filteredSlots.filter(slot => {
          const [hour, minute] = slot.start_time.split(':').map(Number);
          if (hour > currentHour) return true;
          if (hour === currentHour && minute > currentMinute) return true;
          return false;
        });
      }
      setSlots(filteredSlots);

      // If our selected slot was taken by someone else, reset it
      if (selectedSlot) {
        const stillAvailable = filteredSlots?.some(
          (s) => s.id === selectedSlot.id && s.status === "available"
        );
        if (!stillAvailable && !bookingInProgress.current) {
          setSlot(null);
          showToast({ type: "warning", message: "The slot you selected was booked by someone else." });
        }
      }
    } catch (err: any) {
      if (__DEV__) console.error("Failed to load slots", err);
      showToast({ type: "error", message: "Could not load slots for selected date." });
    } finally {
      setSlotsLoading(false);
    }
  };

  useEffect(() => {
    realtimeUnsub.current?.();
    loadSlots();

    if (selectedVenue && selectedDate) {
      const dateStr = formatYMD(selectedDate);
      realtimeUnsub.current = subscribeToVenueSlots(selectedVenue.id, dateStr, () => {
        loadSlots();
      });
    }

    return () => {
      realtimeUnsub.current?.();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedVenue, selectedDate]);

  const onDateChange = (event: any, date?: Date) => {
    setShowDate(false);
    if (date) {
      setDate(date);
      setSlot(null);
    }
  };

  const validate = () => {
    if (!title.trim()) return "Please enter a match title.";
    if (!selectedSport) return "Please select a sport.";
    if (!selectedLevel) return "Please select a match skill level.";
    if (!selectedVenue) return "Please select a venue.";
    if (!selectedDate) return "Please select a date.";
    if (!selectedSlot) return "Please select an available slot.";

    const dateStr = formatYMD(selectedDate);
    const isToday = dateStr === formatYMD(new Date());
    if (isToday) {
      const now = new Date();
      const [hour, minute] = selectedSlot.start_time.split(':').map(Number);
      if (hour < now.getHours() || (hour === now.getHours() && minute <= now.getMinutes())) {
        return "This time slot has already passed.";
      }
    }

    const trimmedPlayers = maxPlayers.trim();
    if (!/^\d+$/.test(trimmedPlayers)) {
      return `Max players must be a whole number (no letters, decimals, or special characters).`;
    }
    const playersCount = parseInt(trimmedPlayers, 10);
    if (playersCount < MIN_PLAYERS || playersCount > MAX_PLAYERS) {
      return `Max players must be between ${MIN_PLAYERS} and ${MAX_PLAYERS}.`;
    }

    return null;
  };

  const onCreateMatch = async () => {
    const err = validate();
    if (err) {
      showToast({ type: "warning", message: err });
      return;
    }

    setSubmitting(true);
    bookingInProgress.current = true;

    try {
      const { success, error } = await createMatchWithVenueSlot({
        title: title.trim(),
        description: description.trim() || undefined,
        sport: selectedSport!,
        level: selectedLevel!,
        maxPlayers: parseInt(maxPlayers.trim(), 10),
        slotId: selectedSlot!.id,
      });

      if (!success || error) {
        throw error || new Error("Failed to create match.");
      }

      showToast({ type: "success", message: "Match created and venue slot booked." });
      setTitle("");
      setDescription("");
      setSport(null);
      setLevel(null);
      setMaxPlayers("");
      setVenue(null);
      setDate(null);
      setSlots([]);
      setSlot(null);
      router.push("/(tabs)/home");
    } catch (err: any) {
      if (__DEV__) console.error("Match creation failed", err);
      // Call services level solver helper to see if it was taken
      const isTaken = await resolveVenueSlotForAction(selectedSlot!);
      if (isTaken) {
        showToast({ type: "warning", message: "This slot was just booked by another player. Please choose another slot." });
        loadSlots();
      } else {
        showErrorToast(err, "Could not publish match. Please try again.");
      }
    } finally {
      setSubmitting(false);
      bookingInProgress.current = false;
    }
  };

  const isFormComplete =
    title.trim() &&
    selectedSport &&
    selectedLevel &&
    selectedVenue &&
    selectedDate &&
    selectedSlot &&
    maxPlayers.trim();

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: theme.background }}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
    >
      <ScrollView
        style={styles.container}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          paddingTop: Math.max(16, insets.top),
          paddingBottom: insets.bottom + 90,
        }}
      >
        <View style={styles.header}>
          <Text style={styles.pageTitle}>Create Match</Text>
          <Text style={styles.pageSubtitle}>Pick a venue, choose a slot, and go!</Text>
        </View>

        <SectionLabel>Match Title</SectionLabel>
        <View style={[styles.inputBox, title.trim() && styles.inputBoxFilled]}>
          <Ionicons name="text-outline" size={18} color={theme.placeholder} />
          <TextInput
            placeholder="e.g. Weekend Knockout"
            placeholderTextColor={theme.placeholder}
            style={styles.textInput}
            value={title}
            onChangeText={setTitle}
          />
        </View>

        <SectionLabel>Description (Optional)</SectionLabel>
        <View style={[styles.inputBox, { height: 72, alignItems: "flex-start" }]}>
          <Ionicons name="document-text-outline" size={18} color={theme.placeholder} style={{ marginTop: 2 }} />
          <TextInput
            placeholder="Rules, equipment, notes..."
            placeholderTextColor={theme.placeholder}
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
                <MaterialCommunityIcons name={icon as any} size={18} color={active ? "#FFF" : theme.primary} />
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
                          <Ionicons name="location-outline" size={12} color={theme.mutedText} /> {v.city}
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
                      {active && <Ionicons name="checkmark-circle" size={24} color={theme.success} style={{ marginLeft: 8 }} />}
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
              <Ionicons name="calendar-outline" size={20} color={selectedDate ? theme.primary : theme.placeholder} />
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
                themeVariant={isDark ? "dark" : "light"}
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
                <Ionicons name="time" size={16} color={theme.primary} />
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
          <Ionicons name="people-outline" size={18} color={theme.placeholder} />
          <TextInput
            placeholder="e.g. 10"
            placeholderTextColor={theme.placeholder}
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
    </KeyboardAvoidingView>
  );
}

function SectionLabel({ children }: { children: React.ReactNode }) {
  const { theme, isDark } = useTheme();
  const styles = getStyles(theme, isDark);
  return <Text style={styles.sectionLabel}>{children}</Text>;
}

function LoadingRow({ label }: { label: string }) {
  const { theme, isDark } = useTheme();
  const styles = getStyles(theme, isDark);
  return (
    <View style={styles.loadingRow}>
      <ActivityIndicator color={theme.primary} size="small" />
      <Text style={styles.loadingText}>{label}</Text>
    </View>
  );
}

function EmptyState({ icon, text }: { icon: any; text: string }) {
  const { theme, isDark } = useTheme();
  const styles = getStyles(theme, isDark);
  return (
    <View style={styles.emptyState}>
      <View style={[styles.emptyIconCircle, { backgroundColor: isDark ? 'rgba(255,255,255,0.05)' : 'rgba(22, 163, 74, 0.05)' }]}>
        <Ionicons name={icon} size={24} color={theme.primary} />
      </View>
      <Text style={styles.emptyText}>{text}</Text>
    </View>
  );
}

function SummaryRow({ label, value }: { label: string; value: string }) {
  const { theme, isDark } = useTheme();
  const styles = getStyles(theme, isDark);
  return (
    <View style={styles.summaryRow}>
      <Text style={styles.summaryLabel}>{label}:</Text>
      <Text style={styles.summaryValue} numberOfLines={1}>
        {value}
      </Text>
    </View>
  );
}

const getStyles = (theme: typeof Colors.light, isDark: boolean) => StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.background, paddingHorizontal: 16 },
  header: { marginTop: 16, marginBottom: 18 },
  pageTitle: { fontSize: 28, fontWeight: "800", color: theme.text },
  pageSubtitle: { marginTop: 4, fontSize: 13, color: theme.mutedText },
  sectionLabel: { marginTop: 18, marginBottom: 8, fontSize: 14, fontWeight: "700", color: theme.text },
  hint: { fontSize: 11, fontWeight: "500", color: theme.mutedText },

  inputBox: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: theme.card,
    borderWidth: 1.5,
    borderColor: theme.border,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 11,
  },
  inputBoxFilled: { borderColor: theme.primary, backgroundColor: theme.softGreen },
  textInput: { flex: 1, marginLeft: 8, fontSize: 14, color: theme.text, padding: 0 },
  playerBadge: {
    backgroundColor: theme.primary,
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
    backgroundColor: theme.chip,
    paddingVertical: 10,
    paddingHorizontal: 10,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: "transparent",
    minWidth: 72,
  },
  sportChipActive: { backgroundColor: theme.primary, borderColor: theme.primary },
  sportText: { marginTop: 4, fontWeight: "600", color: theme.primary, fontSize: 10, textAlign: "center" },
  sportTextActive: { color: "#FFF" },

  levelRow: { flexDirection: "row", gap: 8 },
  levelChip: {
    flex: 1,
    backgroundColor: theme.chip,
    paddingVertical: 10,
    borderRadius: 11,
    alignItems: "center",
    borderWidth: 1.5,
    borderColor: theme.border,
  },
  levelChipActive: { backgroundColor: theme.primary, borderColor: theme.primary },
  levelText: { fontWeight: "600", color: theme.text, fontSize: 11 },
  levelTextActive: { color: "#FFF" },

  venueCard: {
    backgroundColor: theme.card,
    borderWidth: 1.5,
    borderColor: theme.border,
    borderRadius: 14,
    padding: 14,
    marginBottom: 10,
  },
  venueCardActive: { borderColor: theme.primary, backgroundColor: theme.softGreen },
  venueCardInner: { flexDirection: "row", alignItems: "center" },
  venueName: { fontSize: 15, fontWeight: "700", color: theme.text, marginBottom: 2 },
  venueNameActive: { color: theme.primaryDark },
  venueCity: { fontSize: 12, color: theme.mutedText, marginBottom: 2 },
  venuePrice: { fontSize: 12, fontWeight: "700", color: theme.primary, marginBottom: 4 },
  sportTagRow: { flexDirection: "row", gap: 6, marginTop: 4 },
  sportTag: { backgroundColor: theme.chip, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8 },
  sportTagHighlight: { backgroundColor: theme.softGreen },
  sportTagText: { fontSize: 10, color: theme.mutedText, fontWeight: "600" },
  sportTagTextHighlight: { color: theme.primaryDark },

  dateBox: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: theme.card,
    borderWidth: 1.5,
    borderColor: theme.border,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 13,
  },
  dateBoxSelected: { borderColor: theme.primary, backgroundColor: theme.softGreen },
  dateText: { marginLeft: 10, fontSize: 14, color: theme.mutedText },
  dateTextSelected: { color: theme.primary, fontWeight: "600" },

  slotsGrid: { flexDirection: "row", flexWrap: "wrap", gap: 10, marginBottom: 4 },
  slotChip: {
    width: "22%",
    alignItems: "center",
    backgroundColor: theme.softGreen,
    borderWidth: 1.5,
    borderColor: theme.primary,
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 4,
  },
  slotChipSelected: { backgroundColor: theme.primary, borderColor: theme.primaryDark },
  slotChipDisabled: { backgroundColor: theme.chip, borderColor: theme.border, opacity: 0.7 },
  slotTime: { fontSize: 11, fontWeight: "700", color: theme.primary, textAlign: "center" },
  slotTimeSelected: { color: "#FFF" },
  slotTimeDisabled: { color: theme.mutedText, textDecorationLine: "line-through" },
  slotStatus: { fontSize: 9, color: theme.primary, fontWeight: "600", marginTop: 2 },
  slotStatusDisabled: { color: theme.mutedText },
  slotSelectedBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: theme.softGreen,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginBottom: 4,
  },
  slotSelectedText: { color: theme.primary, fontWeight: "600", fontSize: 13 },

  summaryCard: {
    marginTop: 16,
    backgroundColor: theme.softGreen,
    borderWidth: 1.5,
    borderColor: theme.primary,
    borderRadius: 14,
    padding: 14,
  },
  summaryTitle: { fontSize: 13, fontWeight: "700", color: theme.primary, marginBottom: 10 },
  summaryRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: isDark ? "rgba(34, 197, 94, 0.15)" : "#D4FCD7",
  },
  summaryLabel: { fontSize: 12, fontWeight: "600", color: theme.mutedText },
  summaryValue: { fontSize: 12, fontWeight: "700", color: theme.primaryDark, flex: 1, textAlign: "right", marginLeft: 10 },

  createBtn: {
    marginTop: 20,
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: theme.primary,
    paddingVertical: 14,
    borderRadius: 14,
    gap: 8,
  },
  createBtnDisabled: { backgroundColor: theme.border, opacity: 0.6 },
  createBtnText: { color: "#FFF", fontWeight: "800", fontSize: 15 },

  loadingRow: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 14 },
  loadingText: { color: theme.mutedText, fontSize: 13 },
  emptyState: { alignItems: "center", paddingVertical: 20, gap: 4 },
  emptyIconCircle: { width: 48, height: 48, borderRadius: 24, alignItems: "center", justifyContent: "center", marginBottom: 4 },
  emptyText: { color: theme.mutedText, fontSize: 13, textAlign: "center", fontWeight: "500" },
});
