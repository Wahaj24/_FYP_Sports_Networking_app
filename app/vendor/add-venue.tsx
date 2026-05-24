import { createVenue, type VenueInput } from '@/services/vendorService';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@/constants/theme';

const SPORTS = [
  'Football', 'Cricket', 'Tennis', 'Basketball',
  'Badminton', 'Swimming', 'Volleyball', 'Squash', 'Golf', 'Gym',
];

const SURFACES = ['Grass', 'Synthetic', 'Hard Court', 'Clay', 'Indoor', 'Concrete', 'Turf'];

const HOURS = Array.from({ length: 24 }, (_, i) => {
  const h = i.toString().padStart(2, '0');
  const label = i === 0 ? '12:00 AM' : i < 12 ? `${i}:00 AM` : i === 12 ? '12:00 PM' : `${i - 12}:00 PM`;
  return { value: `${h}:00:00`, label };
});

function HourPicker({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
}) {
  const { theme, isDark } = useTheme();
  const styles = getStyles(theme, isDark);
  const [open, setOpen] = useState(false);
  const selected = HOURS.find(h => h.value === value);
  return (
    <View style={{ marginBottom: 14 }}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <TouchableOpacity style={styles.pickerBtn} onPress={() => setOpen(!open)}>
        <Text style={styles.pickerBtnText}>{selected?.label ?? 'Select time'}</Text>
        <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={16} color={theme.mutedText} />
      </TouchableOpacity>
      {open && (
        <View style={styles.pickerDropdown}>
          <ScrollView style={{ maxHeight: 200 }} nestedScrollEnabled>
            {HOURS.map(h => (
              <TouchableOpacity
                key={h.value}
                style={[styles.pickerOption, h.value === value && styles.pickerOptionActive]}
                onPress={() => { onChange(h.value); setOpen(false); }}
              >
                <Text style={[styles.pickerOptionText, h.value === value && styles.pickerOptionTextActive]}>
                  {h.label}
                </Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        </View>
      )}
    </View>
  );
}

export default function AddVenue() {
  const router = useRouter();
  const { theme, isDark } = useTheme();
  const styles = getStyles(theme, isDark);
  const [saving, setSaving] = useState(false);
  const insets = useSafeAreaInsets();

  const [name, setName] = useState('');
  const [address, setAddress] = useState('');
  const [city, setCity] = useState('');
  const [phone, setPhone] = useState('');
  const [pricePerHour, setPricePerHour] = useState('');
  const [capacity, setCapacity] = useState('');
  const [openTime, setOpenTime] = useState('08:00:00');
  const [closeTime, setCloseTime] = useState('22:00:00');
  const [selectedSports, setSelectedSports] = useState<string[]>([]);
  const [surfaceType, setSurfaceType] = useState('');
  const [showSurfaces, setShowSurfaces] = useState(false);

  const toggleSport = (sport: string) => {
    setSelectedSports(prev =>
      prev.includes(sport) ? prev.filter(s => s !== sport) : [...prev, sport]
    );
  };

  const validate = (): string | null => {
    if (!name.trim()) return 'Venue name is required';
    if (!address.trim()) return 'Address is required';
    if (!city.trim()) return 'City is required';
    if (selectedSports.length === 0) return 'Select at least one sport';
    if (!pricePerHour.trim() || isNaN(Number(pricePerHour))) return 'Enter a valid price per hour';
    if (Number(pricePerHour) <= 0) return 'Price must be greater than 0';
    if (openTime >= closeTime) return 'Opening time must be before closing time';
    return null;
  };

  const onSave = async () => {
    const err = validate();
    if (err) { Alert.alert('Missing Info', err); return; }

    setSaving(true);
    const input: VenueInput = {
      name: name.trim(),
      address: address.trim(),
      city: city.trim(),
      phone: phone.trim(),
      sports: selectedSports,
      price_per_hour: Number(pricePerHour),
      open_time: openTime,
      close_time: closeTime,
      surface_type: surfaceType,
      capacity: capacity ? Number(capacity) : 0,
    };

    const { data, error } = await createVenue(input);
    setSaving(false);

    if (error || !data) {
      Alert.alert('Error', error ?? 'Could not create venue. Please try again.');
      return;
    }

    Alert.alert(
      '✅ Venue Created',
      `"${data.name}" has been added to your dashboard. You can now generate time slots for it.`,
      [{ text: 'OK', onPress: () => router.back() }]
    );
  };

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: theme.background }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={22} color="#FFFFFF" />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={styles.headerTitle}>Add New Venue</Text>
          <Text style={styles.headerSub}>Register your sports venue</Text>
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>

        {/* ── Basic Info ── */}
        <Text style={styles.sectionTitle}>Basic Information</Text>

        <Text style={styles.fieldLabel}>Venue Name *</Text>
        <TextInput
          style={styles.input}
          placeholder="e.g. DHA Sports Complex"
          placeholderTextColor={theme.placeholder}
          value={name}
          onChangeText={setName}
        />

        <Text style={styles.fieldLabel}>Full Address *</Text>
        <TextInput
          style={styles.input}
          placeholder="Street, Area"
          placeholderTextColor={theme.placeholder}
          value={address}
          onChangeText={setAddress}
        />

        <Text style={styles.fieldLabel}>City *</Text>
        <TextInput
          style={styles.input}
          placeholder="e.g. Lahore"
          placeholderTextColor={theme.placeholder}
          value={city}
          onChangeText={setCity}
        />

        <Text style={styles.fieldLabel}>Contact Phone</Text>
        <TextInput
          style={styles.input}
          placeholder="03XX-XXXXXXX"
          placeholderTextColor={theme.placeholder}
          keyboardType="phone-pad"
          value={phone}
          onChangeText={setPhone}
        />

        {/* ── Sports ── */}
        <Text style={styles.sectionTitle}>Sports Supported *</Text>
        <Text style={styles.fieldHint}>Select all sports available at this venue</Text>
        <View style={styles.chipGrid}>
          {SPORTS.map(sport => (
            <TouchableOpacity
              key={sport}
              style={[styles.chip, selectedSports.includes(sport) && styles.chipActive]}
              onPress={() => toggleSport(sport)}
            >
              <Text style={[styles.chipText, selectedSports.includes(sport) && styles.chipTextActive]}>
                {sport}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        {/* ── Pricing & Capacity ── */}
        <Text style={styles.sectionTitle}>Pricing & Capacity</Text>

        <Text style={styles.fieldLabel}>Price per Hour (Rs) *</Text>
        <TextInput
          style={styles.input}
          placeholder="e.g. 2500"
          placeholderTextColor={theme.placeholder}
          keyboardType="numeric"
          value={pricePerHour}
          onChangeText={setPricePerHour}
        />

        <Text style={styles.fieldLabel}>Capacity (players)</Text>
        <TextInput
          style={styles.input}
          placeholder="e.g. 22"
          placeholderTextColor={theme.placeholder}
          keyboardType="numeric"
          value={capacity}
          onChangeText={setCapacity}
        />

        {/* ── Surface ── */}
        <Text style={styles.fieldLabel}>Surface Type</Text>
        <TouchableOpacity
          style={styles.pickerBtn}
          onPress={() => setShowSurfaces(!showSurfaces)}
        >
          <Text style={styles.pickerBtnText}>{surfaceType || 'Select surface...'}</Text>
          <Ionicons name={showSurfaces ? 'chevron-up' : 'chevron-down'} size={16} color={theme.mutedText} />
        </TouchableOpacity>
        {showSurfaces && (
          <View style={styles.pickerDropdown}>
            {SURFACES.map(s => (
              <TouchableOpacity
                key={s}
                style={[styles.pickerOption, s === surfaceType && styles.pickerOptionActive]}
                onPress={() => { setSurfaceType(s); setShowSurfaces(false); }}
              >
                <Text style={[styles.pickerOptionText, s === surfaceType && styles.pickerOptionTextActive]}>
                  {s}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        )}

        {/* ── Operating Hours ── */}
        <Text style={styles.sectionTitle}>Operating Hours</Text>
        <Text style={styles.fieldHint}>These determine which time slots can be generated each day</Text>

        <HourPicker label="Opening Time *" value={openTime} onChange={setOpenTime} />
        <HourPicker label="Closing Time *" value={closeTime} onChange={setCloseTime} />

        {/* ── Summary Preview ── */}
        {name.trim() && selectedSports.length > 0 && pricePerHour.trim() && (
          <View style={styles.previewCard}>
            <Text style={styles.previewTitle}>Preview</Text>
            <Text style={styles.previewName}>{name}</Text>
            <Text style={styles.previewDetail}>📍 {address || 'Address'}, {city || 'City'}</Text>
            <Text style={styles.previewDetail}>🏅 {selectedSports.join(', ')}</Text>
            <Text style={styles.previewDetail}>💰 Rs {pricePerHour}/hr</Text>
            <Text style={styles.previewDetail}>
              🕐 {HOURS.find(h => h.value === openTime)?.label} – {HOURS.find(h => h.value === closeTime)?.label}
            </Text>
          </View>
        )}

        {/* ── Save Button ── */}
        <TouchableOpacity
          style={[styles.saveBtn, saving && { opacity: 0.7 }]}
          onPress={onSave}
          disabled={saving}
        >
          {saving ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <>
              <Ionicons name="checkmark-circle-outline" size={20} color="#FFFFFF" />
              <Text style={styles.saveBtnText}>Create Venue</Text>
            </>
          )}
        </TouchableOpacity>

        <View style={{ height: 60 + insets.bottom }} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const getStyles = (theme: any, isDark: boolean) => StyleSheet.create({
  header: {
    backgroundColor: theme.primary,
    paddingTop: 50,
    paddingBottom: 18,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(255,255,255,0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: { color: '#FFFFFF', fontSize: 18, fontWeight: '800' },
  headerSub: { color: 'rgba(255,255,255,0.75)', fontSize: 12 },

  content: { padding: 20, paddingBottom: 40 },

  sectionTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: theme.text,
    marginTop: 24,
    marginBottom: 10,
    borderLeftWidth: 3,
    borderLeftColor: theme.primary,
    paddingLeft: 10,
  },

  fieldLabel: { fontSize: 13, fontWeight: '700', color: theme.text, marginBottom: 6 },
  fieldHint: { fontSize: 12, color: theme.mutedText, marginBottom: 10, marginTop: -6 },

  input: {
    backgroundColor: theme.input,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: theme.border,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 14,
    color: theme.text,
    marginBottom: 14,
  },

  chipGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 6 },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: theme.chip,
    borderWidth: 1,
    borderColor: theme.border,
  },
  chipActive: { backgroundColor: theme.primary, borderColor: theme.primary },
  chipText: { fontSize: 13, color: theme.mutedText, fontWeight: '600' },
  chipTextActive: { color: '#FFFFFF' },

  pickerBtn: {
    backgroundColor: theme.input,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: theme.border,
    paddingHorizontal: 14,
    paddingVertical: 12,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  pickerBtnText: { fontSize: 14, color: theme.text },
  pickerDropdown: {
    backgroundColor: theme.card,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: theme.border,
    marginBottom: 14,
    overflow: 'hidden',
    elevation: 4,
    shadowColor: theme.shadow,
    shadowOpacity: 0.08,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
  },
  pickerOption: {
    paddingHorizontal: 16,
    paddingVertical: 11,
    borderBottomWidth: 1,
    borderBottomColor: theme.border,
  },
  pickerOptionActive: { backgroundColor: theme.softGreen },
  pickerOptionText: { fontSize: 14, color: theme.mutedText },
  pickerOptionTextActive: { color: theme.primary, fontWeight: '700' },

  previewCard: {
    backgroundColor: theme.softGreen,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: theme.border,
    padding: 16,
    marginTop: 20,
    marginBottom: 8,
  },
  previewTitle: { fontSize: 11, color: theme.primary, fontWeight: '800', textTransform: 'uppercase', marginBottom: 8 },
  previewName: { fontSize: 17, fontWeight: '800', color: theme.text, marginBottom: 8 },
  previewDetail: { fontSize: 13, color: theme.text, marginBottom: 4 },

  saveBtn: {
    backgroundColor: theme.primary,
    borderRadius: 14,
    paddingVertical: 15,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 24,
    elevation: 2,
  },
  saveBtnText: { color: isDark ? theme.background : '#FFFFFF', fontSize: 16, fontWeight: '800' },
});
