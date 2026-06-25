import { updateVenue, deleteVenue, type VenueInput } from '@/services/vendorService';
import type { Venue } from '@/services/venues';
import VenueImageManager from '@/components/VenueImageManager';
import { supabase } from '@/utils/supabase';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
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

function HourPicker({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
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

export default function EditVenue() {
  const router = useRouter();
  const { theme, isDark } = useTheme();
  const styles = getStyles(theme, isDark);
  const { venueId } = useLocalSearchParams<{ venueId: string }>();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [showSurfaces, setShowSurfaces] = useState(false);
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

  useEffect(() => {
    const loadVenue = async () => {
      if (!venueId) return;
      const { data, error } = await supabase
        .from('venues')
        .select('*')
        .eq('id', venueId)
        .single();

      if (error || !data) {
        Alert.alert('Error', 'Could not load venue details.');
        router.back();
        return;
      }

      const v = data as Venue;
      setName(v.name ?? '');
      setAddress(v.address ?? '');
      setCity(v.city ?? '');
      setPhone(v.phone ?? '');
      setPricePerHour(String(v.price_per_hour ?? ''));
      setCapacity(String(v.capacity ?? ''));
      setOpenTime(v.open_time ?? '08:00:00');
      setCloseTime(v.close_time ?? '22:00:00');
      setSelectedSports(v.sports ?? []);
      setSurfaceType(v.surface_type ?? '');
      setLoading(false);
    };
    loadVenue();
  }, [venueId]);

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
    if (!pricePerHour.trim()) return 'Price per hour is required';
    if (!/^\d+(\.\d+)?$/.test(pricePerHour.trim())) return 'Price must be a valid number (no letters or special characters)';
    if (Number(pricePerHour) <= 0) return 'Price must be greater than 0';
    if (capacity.trim() && !/^\d+$/.test(capacity.trim())) return 'Capacity must be a whole number (no letters, decimals, or special characters)';
    if (capacity.trim() && Number(capacity) < 0) return 'Capacity cannot be negative';
    if (openTime >= closeTime) return 'Opening time must be before closing time';
    return null;
  };

  const onSave = async () => {
    const err = validate();
    if (err) { Alert.alert('Missing Info', err); return; }
    if (!venueId) return;

    setSaving(true);
    const input: Partial<VenueInput> = {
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

    const { data, error } = await updateVenue(venueId, input);
    setSaving(false);

    if (error || !data) {
      Alert.alert('Error', error ?? 'Could not update venue. Please try again.');
      return;
    }

    Alert.alert('✅ Venue Updated', `"${data.name}" has been updated.`, [
      { text: 'OK', onPress: () => router.back() },
    ]);
  };

  const handleDeleteVenue = () => {
    if (!venueId) return;
    Alert.alert(
      'Delete this venue?',
      'This will remove the venue from users and cannot be undone.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete Venue',
          style: 'destructive',
          onPress: async () => {
            setDeleting(true);
            const { success, error } = await deleteVenue(venueId);
            setDeleting(false);
            if (!success) {
              Alert.alert('Error', error ?? 'Could not delete venue. Please try again.');
              return;
            }
            // Navigate back to vendor dashboard/venue list
            router.back();
          },
        },
      ]
    );
  };

  // Refresh venue data whenever images change (so photos column stays in sync)
  const handleImagesUpdate = useCallback(() => {
    // Images are managed independently; no field reload needed here
  }, []);

  if (loading) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: theme.background }}>
        <ActivityIndicator size="large" color={theme.primary} />
      </View>
    );
  }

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
          <Text style={styles.headerTitle}>Edit Venue</Text>
          <Text style={styles.headerSub}>{name}</Text>
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>

        <Text style={styles.sectionTitle}>Basic Information</Text>

        <Text style={styles.fieldLabel}>Venue Name *</Text>
        <TextInput style={styles.input} value={name} onChangeText={setName} placeholderTextColor={theme.placeholder} />

        <Text style={styles.fieldLabel}>Full Address *</Text>
        <TextInput style={styles.input} value={address} onChangeText={setAddress} placeholderTextColor={theme.placeholder} />

        <Text style={styles.fieldLabel}>City *</Text>
        <TextInput style={styles.input} value={city} onChangeText={setCity} placeholderTextColor={theme.placeholder} />

        <Text style={styles.fieldLabel}>Contact Phone</Text>
        <TextInput style={styles.input} value={phone} onChangeText={setPhone} keyboardType="phone-pad" placeholderTextColor={theme.placeholder} />

        {/* ── Venue Image Manager ── */}
        {venueId ? <VenueImageManager venueId={venueId} onUpdate={handleImagesUpdate} /> : null}

        <Text style={styles.sectionTitle}>Sports Supported *</Text>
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

        <Text style={styles.sectionTitle}>Pricing & Capacity</Text>

        <Text style={styles.fieldLabel}>Price per Hour (Rs) *</Text>
        <TextInput
          style={styles.input}
          value={pricePerHour}
          onChangeText={setPricePerHour}
          keyboardType="numeric"
          placeholderTextColor={theme.placeholder}
        />

        <Text style={styles.fieldLabel}>Capacity (players)</Text>
        <TextInput
          style={styles.input}
          value={capacity}
          onChangeText={setCapacity}
          keyboardType="numeric"
          placeholderTextColor={theme.placeholder}
        />

        <Text style={styles.fieldLabel}>Surface Type</Text>
        <TouchableOpacity style={styles.pickerBtn} onPress={() => setShowSurfaces(!showSurfaces)}>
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
                <Text style={[styles.pickerOptionText, s === surfaceType && styles.pickerOptionTextActive]}>{s}</Text>
              </TouchableOpacity>
            ))}
          </View>
        )}

        <Text style={styles.sectionTitle}>Operating Hours</Text>
        <HourPicker label="Opening Time *" value={openTime} onChange={setOpenTime} />
        <HourPicker label="Closing Time *" value={closeTime} onChange={setCloseTime} />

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
              <Text style={styles.saveBtnText}>Save Changes</Text>
            </>
          )}
        </TouchableOpacity>

        {/* ── Danger Zone: Delete Venue ── */}
        <View style={styles.dangerZone}>
          <Text style={styles.dangerZoneTitle}>Danger Zone</Text>
          <Text style={styles.dangerZoneDesc}>
            Deleting this venue will remove it from users immediately. Existing bookings will not be affected.
          </Text>
          <TouchableOpacity
            style={[styles.deleteVenueBtn, deleting && { opacity: 0.6 }]}
            onPress={handleDeleteVenue}
            disabled={deleting}
          >
            {deleting ? (
              <ActivityIndicator color="#FFFFFF" size="small" />
            ) : (
              <>
                <Ionicons name="trash-outline" size={18} color="#FFFFFF" />
                <Text style={styles.deleteVenueBtnText}>Delete This Venue</Text>
              </>
            )}
          </TouchableOpacity>
        </View>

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
  },
  pickerOption: { paddingHorizontal: 16, paddingVertical: 11, borderBottomWidth: 1, borderBottomColor: theme.border },
  pickerOptionActive: { backgroundColor: theme.softGreen },
  pickerOptionText: { fontSize: 14, color: theme.mutedText },
  pickerOptionTextActive: { color: theme.primary, fontWeight: '700' },
  saveBtn: {
    backgroundColor: theme.primary,
    borderRadius: 14,
    paddingVertical: 15,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 24,
  },
  saveBtnText: { color: isDark ? theme.background : '#FFFFFF', fontSize: 16, fontWeight: '800' },

  // Danger zone
  dangerZone: {
    marginTop: 32,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: theme.danger,
    padding: 16,
    backgroundColor: isDark ? 'rgba(239,68,68,0.07)' : 'rgba(239,68,68,0.04)',
  },
  dangerZoneTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: theme.danger,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 6,
  },
  dangerZoneDesc: {
    fontSize: 12,
    color: theme.mutedText,
    marginBottom: 14,
    lineHeight: 18,
  },
  deleteVenueBtn: {
    backgroundColor: theme.danger,
    borderRadius: 12,
    paddingVertical: 13,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  deleteVenueBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
  },
});
