// app/(tabs)/create.tsx
import { createMatch } from "@/services/matches";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import DateTimePicker from '@react-native-community/datetimepicker';
import { useRouter } from "expo-router";
import { useState } from "react";
import {
  ActivityIndicator,
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";

/* ===== Options ===== */
const sports = [
  { name: "Football", icon: "soccer" },
  { name: "Cricket", icon: "cricket" },
  { name: "Tennis", icon: "tennis" },
  { name: "Basketball", icon: "basketball" },
  { name: "Badminton", icon: "badminton" }
];

const levels = ["Beginner", "Intermediate", "Advanced", "Professional"];
const MIN_PLAYERS = 2;
const MAX_PLAYERS = 100;

export default function CreateMatch() {
  const router = useRouter();
  const [selectedSport, setSelectedSport] = useState<string | null>(null);
  const [selectedLevel, setSelectedLevel] = useState<string | null>(null);
  const [datetime, setDatetime] = useState<Date | null>(null);
  const [location, setLocation] = useState("");
  const [maxPlayers, setMaxPlayers] = useState("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [showTimePicker, setShowTimePicker] = useState(false);

  const validateForm = (): string | null => {
    if (!title.trim()) return "Please enter a match title";
    if (!selectedSport) return "Please select a sport";
    if (!selectedLevel) return "Please select a match level";
    if (!datetime) return "Please set date and time";
    if (!location.trim()) return "Please enter a location";
    if (!maxPlayers.trim()) return "Please enter maximum players";

    // Validate datetime is in future
    const now = new Date();
    if (datetime <= now) return "Match must be scheduled for the future";

    // Validate max players
    const parsedPlayers = parseInt(maxPlayers, 10);
    if (!Number.isFinite(parsedPlayers)) return "Max players must be a valid number";
    if (parsedPlayers < MIN_PLAYERS) return `Minimum ${MIN_PLAYERS} players required`;
    if (parsedPlayers > MAX_PLAYERS) return `Maximum ${MAX_PLAYERS} players allowed`;

    return null;
  };

  const isFormComplete = title.trim() && selectedSport && selectedLevel && datetime && location.trim() && maxPlayers.trim();
  const formError = isFormComplete ? validateForm() : null;

  const onCreateMatch = async () => {
    const error = validateForm();
    if (error) {
      Alert.alert("Invalid Input", error);
      return;
    }

    setIsSubmitting(true);
    const { data: createdMatch, error: createError } = await createMatch({
      sport: selectedSport!,
      level: selectedLevel!,
      location: location.trim(),
      scheduledAt: datetime!.toISOString(),
      maxPlayers: parseInt(maxPlayers, 10),
    });
    setIsSubmitting(false);

    if (createError) {
      Alert.alert("Error Creating Match", createError.message || "Please try again");
      return;
    }

    Alert.alert("Match Created", "Your match is now live and players can join.", [
      {
        text: "OK",
        onPress: () => {
          setTitle("");
          setDescription("");
          setLocation("");
          setMaxPlayers("");
          setSelectedSport(null);
          setSelectedLevel(null);
          setDatetime(null);
          if (createdMatch?.id) {
            router.push(`/match/${createdMatch.id}` as any);
          }
        },
      },
    ]);
  };

  const handleDateChange = (event: any, selectedDate?: Date) => {
    setShowDatePicker(false);
    if (selectedDate) {
      setDatetime((prev) => {
        const newDate = new Date(selectedDate);
        if (prev) {
          newDate.setHours(
            prev.getHours(),
            prev.getMinutes(),
            prev.getSeconds(),
            0
          );
        } else {
          newDate.setHours(10, 0, 0, 0); // Default 10 AM
        }
        return newDate;
      });
    }
  };

  const handleTimeChange = (event: any, selectedTime?: Date) => {
    setShowTimePicker(false);
    if (selectedTime) {
      setDatetime((prev) => {
        const newTime = new Date(prev || selectedTime);
        newTime.setHours(
          selectedTime.getHours(),
          selectedTime.getMinutes(),
          0,
          0
        );
        return newTime;
      });
    }
  };

  const formatDateTime = (): string => {
    if (!datetime) return "Set date & time";
    return datetime.toLocaleDateString("en-US", {
      weekday: "short",
      month: "short",
      day: "numeric",
    }) + " at " + datetime.toLocaleTimeString("en-US", {
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  return (
    <ScrollView
      style={styles.container}
      showsVerticalScrollIndicator={false}
      contentContainerStyle={{ paddingBottom: 120 }}
    >
      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.title}>Create Match</Text>
        <Text style={styles.subtitle}>
          Organize a game & invite nearby players
        </Text>
      </View>

      {/* Title */}
      <Text style={styles.sectionTitle}>Match Title</Text>
      <View style={[styles.inputBox, title.trim() ? styles.inputBoxFilled : {}]}>
        <Ionicons name="text-outline" size={20} color="#64748B" />
        <TextInput
          placeholder="e.g. Weekend Knockout"
          placeholderTextColor="#94A3B8"
          style={styles.textInput}
          value={title}
          onChangeText={setTitle}
        />
      </View>

      {/* Description */}
      <Text style={styles.sectionTitle}>Description (Optional)</Text>
      <View style={[styles.inputBox, { height: 80, alignItems: 'flex-start' }]}>
        <Ionicons name="document-text-outline" size={20} color="#64748B" style={{ marginTop: 2 }} />
        <TextInput
          placeholder="Add details like rules or equipment needed"
          placeholderTextColor="#94A3B8"
          style={[styles.textInput, { height: '100%', textAlignVertical: 'top' }]}
          value={description}
          onChangeText={setDescription}
          multiline
        />
      </View>

      {/* Select Sport */}
      <Text style={styles.sectionTitle}>Select Sport</Text>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.sportGrid}
      >
        {sports.map((item) => {
          const active = selectedSport === item.name;
          return (
            <TouchableOpacity
              key={item.name}
              style={[styles.sportChip, active && styles.sportChipActive]}
              onPress={() => setSelectedSport(item.name)}
            >
              <MaterialCommunityIcons
                name={item.icon as any}
                size={18}
                color={active ? "#FFFFFF" : "#16A34A"}
              />
              <Text style={[styles.sportText, active && styles.sportTextActive]}>
                {item.name}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      {/* Match Level */}
      <Text style={styles.sectionTitle}>Match Level</Text>
      <View style={styles.levelRow}>
        {levels.map((level) => {
          const active = selectedLevel === level;
          return (
            <TouchableOpacity
              key={level}
              style={[styles.levelChip, active && styles.levelChipActive]}
              onPress={() => setSelectedLevel(level)}
            >
              <Text style={[styles.levelText, active && styles.levelTextActive]}>
                {level}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {/* Date & Time - Combined */}
      <Text style={styles.sectionTitle}>When</Text>
      <View style={styles.dateTimeContainer}>
        <TouchableOpacity
          style={[styles.dateTimeBox, datetime && styles.dateTimeBoxSelected]}
          onPress={() => {
            setShowDatePicker(true);
          }}
        >
          <Ionicons
            name="calendar-outline"
            size={20}
            color={datetime ? "#16A34A" : "#64748B"}
          />
          <Text style={[styles.dateTimeText, datetime && styles.dateTimeTextSelected]}>
            {formatDateTime()}
          </Text>
        </TouchableOpacity>

        {datetime && (
          <TouchableOpacity
            style={styles.editTimeBtn}
            onPress={() => {
              setShowTimePicker(true);
            }}
          >
            <Ionicons name="time-outline" size={16} color="#16A34A" />
            <Text style={styles.editTimeBtnText}>Change Time</Text>
          </TouchableOpacity>
        )}
      </View>

      {showDatePicker && (
        <DateTimePicker
          value={datetime || new Date()}
          mode="date"
          display="default"
          minimumDate={new Date()}
          onChange={handleDateChange}
        />
      )}

      {showTimePicker && (
        <DateTimePicker
          value={datetime || new Date()}
          mode="time"
          display="default"
          is24Hour={false}
          onChange={handleTimeChange}
        />
      )}

      {/* Location */}
      <Text style={styles.sectionTitle}>Location</Text>
      <View style={[styles.inputBox, location.trim() && styles.inputBoxFilled]}>
        <Ionicons name="location-outline" size={20} color="#64748B" />
        <TextInput
          placeholder="Enter match location or venue"
          placeholderTextColor="#94A3B8"
          style={styles.textInput}
          value={location}
          onChangeText={setLocation}
        />
        {location.trim() && (
          <TouchableOpacity onPress={() => setLocation("")}>
            <Ionicons name="close-circle" size={18} color="#94A3B8" />
          </TouchableOpacity>
        )}
      </View>

      {/* Max Players */}
      <Text style={styles.sectionTitle}>
        Max Players <Text style={styles.sectionHint}>({MIN_PLAYERS}-{MAX_PLAYERS})</Text>
      </Text>
      <View style={[styles.inputBox, maxPlayers.trim() && styles.inputBoxFilled]}>
        <Ionicons name="people-outline" size={20} color="#64748B" />
        <TextInput
          placeholder={`e.g. ${MIN_PLAYERS * 2}`}
          placeholderTextColor="#94A3B8"
          keyboardType="number-pad"
          style={styles.textInput}
          value={maxPlayers}
          onChangeText={setMaxPlayers}
        />
        {maxPlayers.trim() && (
          <Text style={styles.playerBadge}>{maxPlayers}</Text>
        )}
      </View>

      {/* Match Summary */}
      {isFormComplete && (
        <View style={styles.summaryCard}>
          <Text style={styles.summaryTitle}>Match Summary</Text>
          <View style={styles.summaryRow}>
            <Text style={styles.summaryLabel}>Sport:</Text>
            <Text style={styles.summaryValue}>{selectedSport}</Text>
          </View>
          <View style={styles.summaryRow}>
            <Text style={styles.summaryLabel}>Level:</Text>
            <Text style={styles.summaryValue}>{selectedLevel}</Text>
          </View>
          <View style={styles.summaryRow}>
            <Text style={styles.summaryLabel}>When:</Text>
            <Text style={styles.summaryValue}>{formatDateTime()}</Text>
          </View>
          <View style={styles.summaryRow}>
            <Text style={styles.summaryLabel}>Location:</Text>
            <Text style={styles.summaryValue}>{location.trim()}</Text>
          </View>
          <View style={styles.summaryRow}>
            <Text style={styles.summaryLabel}>Players:</Text>
            <Text style={styles.summaryValue}>1-{maxPlayers}</Text>
          </View>
        </View>
      )}

      {/* Error Alert */}
      {formError && (
        <View style={styles.errorBox}>
          <Ionicons name="alert-circle" size={18} color="#DC2626" />
          <Text style={styles.errorText}>{formError}</Text>
        </View>
      )}

      {/* Create Button */}
      <TouchableOpacity
        style={[
          styles.createBtn,
          !isFormComplete && styles.createBtnDisabled,
          isSubmitting && styles.createBtnLoading,
        ]}
        onPress={onCreateMatch}
        disabled={!isFormComplete || isSubmitting}
      >
        {isSubmitting ? (
          <>
            <ActivityIndicator color="#FFFFFF" size={20} />
            <Text style={styles.createText}>Creating...</Text>
          </>
        ) : (
          <>
            <Ionicons name="add-circle-outline" size={22} color="#FFFFFF" />
            <Text style={styles.createText}>Create Match</Text>
          </>
        )}
      </TouchableOpacity>
    </ScrollView>
  );
}

/* ================= STYLES ================= */

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#F8FAFC",
    paddingHorizontal: 16,
  },

  header: {
    marginTop: 16,
    marginBottom: 18,
  },

  title: {
    fontSize: 28,
    fontWeight: "800",
    color: "#0F172A",
  },

  subtitle: {
    marginTop: 6,
    fontSize: 13,
    color: "#64748B",
    lineHeight: 18,
  },

  sectionTitle: {
    marginTop: 18,
    marginBottom: 10,
    fontSize: 15,
    fontWeight: "700",
    color: "#0F172A",
  },

  sectionHint: {
    fontSize: 12,
    fontWeight: "500",
    color: "#94A3B8",
  },

  /* Sport Grid */
  sportGrid: {
    paddingHorizontal: 0,
    paddingVertical: 0,
    gap: 8,
  },

  sportChip: {
    width: 80,
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#F1F5F9",
    paddingVertical: 10,
    paddingHorizontal: 6,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: "transparent",
  },

  sportChipActive: {
    backgroundColor: "#16A34A",
    borderColor: "#16A34A",
  },

  sportText: {
    marginTop: 4,
    fontWeight: "600",
    color: "#16A34A",
    fontSize: 10,
    textAlign: "center",
  },

  sportTextActive: {
    color: "#FFFFFF",
  },

  /* Level Row */
  levelRow: {
    flexDirection: "row",
    gap: 8,
    justifyContent: "space-between",
  },

  levelChip: {
    flex: 1,
    backgroundColor: "#F1F5F9",
    paddingVertical: 10,
    paddingHorizontal: 8,
    borderRadius: 11,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1.5,
    borderColor: "#E2E8F0",
  },

  levelChipActive: {
    backgroundColor: "#16A34A",
    borderColor: "#16A34A",
  },

  levelText: {
    fontWeight: "600",
    color: "#334155",
    fontSize: 11,
    textAlign: "center",
  },

  levelTextActive: {
    color: "#FFFFFF",
  },

  /* Date/Time */
  dateTimeContainer: {
    gap: 10,
  },

  dateTimeBox: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    borderWidth: 1.5,
    borderColor: "#E2E8F0",
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },

  dateTimeBoxSelected: {
    borderColor: "#16A34A",
    backgroundColor: "#F0FDF4",
  },

  dateTimeText: {
    marginLeft: 10,
    flex: 1,
    fontSize: 14,
    color: "#64748B",
  },

  dateTimeTextSelected: {
    color: "#16A34A",
    fontWeight: "600",
  },

  editTimeBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#F0FDF4",
    borderWidth: 1.5,
    borderColor: "#16A34A",
    borderRadius: 11,
    paddingVertical: 9,
    gap: 6,
  },

  editTimeBtnText: {
    color: "#16A34A",
    fontWeight: "600",
    fontSize: 12,
  },

  /* Inputs */
  inputBox: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    borderWidth: 1.5,
    borderColor: "#E2E8F0",
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 11,
  },

  inputBoxFilled: {
    borderColor: "#16A34A",
    backgroundColor: "#F0FDF4",
  },

  textInput: {
    marginLeft: 10,
    flex: 1,
    fontSize: 14,
    color: "#0F172A",
    padding: 0,
  },

  playerBadge: {
    backgroundColor: "#16A34A",
    color: "#FFFFFF",
    fontWeight: "700",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
    fontSize: 12,
    marginLeft: 8,
  },

  /* Summary Card */
  summaryCard: {
    marginTop: 16,
    backgroundColor: "#F0FDF4",
    borderWidth: 1.5,
    borderColor: "#22C55E",
    borderRadius: 12,
    padding: 12,
  },

  summaryTitle: {
    fontSize: 13,
    fontWeight: "700",
    color: "#16A34A",
    marginBottom: 10,
  },

  summaryRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: "#D4FC7D",
  },

  summaryLabel: {
    fontSize: 12,
    fontWeight: "600",
    color: "#64748B",
  },

  summaryValue: {
    fontSize: 12,
    fontWeight: "700",
    color: "#16A34A",
    textAlign: "right",
    flex: 1,
    marginLeft: 10,
  },

  /* Error Box */
  errorBox: {
    marginTop: 12,
    flexDirection: "row",
    alignItems: "flex-start",
    backgroundColor: "#FEF2F2",
    borderWidth: 1,
    borderColor: "#FECACA",
    borderRadius: 11,
    paddingHorizontal: 11,
    paddingVertical: 9,
    gap: 8,
  },

  errorText: {
    flex: 1,
    fontSize: 12,
    fontWeight: "600",
    color: "#DC2626",
    lineHeight: 16,
  },

  /* Create Button */
  createBtn: {
    marginTop: 18,
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "#16A34A",
    paddingVertical: 13,
    borderRadius: 12,
    gap: 8,
  },

  createBtnDisabled: {
    backgroundColor: "#D1D5DB",
    opacity: 0.6,
  },

  createBtnLoading: {
    backgroundColor: "#16A34A",
  },

  createText: {
    color: "#FFFFFF",
    fontWeight: "800",
    fontSize: 15,
  },
});
