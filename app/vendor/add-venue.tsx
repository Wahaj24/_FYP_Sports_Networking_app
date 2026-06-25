import { createVenue, type VenueInput } from '@/services/vendorService';
import { uploadVenueImage, MAX_VENUE_IMAGES } from '@/services/venueImages';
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
import * as ImagePicker from 'expo-image-picker';
import { Image } from 'expo-image';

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

  const [localPhotos, setLocalPhotos] = useState<string[]>([]);
  const [uploadingPhotos, setUploadingPhotos] = useState(false);

  const atMax = localPhotos.length >= MAX_VENUE_IMAGES;

  const handlePickImages = async () => {
    if (atMax) {
      Alert.alert('Photo Limit', `You can upload up to ${MAX_VENUE_IMAGES} photos per venue.`);
      return;
    }

    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      Alert.alert('Permission Denied', 'Please allow photo library access to add venue images.');
      return;
    }

    const remaining = MAX_VENUE_IMAGES - localPhotos.length;

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsMultipleSelection: true,
      quality: 0.7,
    });

    if (result.canceled || !result.assets) return;

    const newUris = result.assets.map(asset => asset.uri).filter(Boolean);
    // Enforce max — take only as many as remaining slots allow
    const toAdd = newUris.slice(0, remaining);
    setLocalPhotos(prev => [...prev, ...toAdd]);

    if (newUris.length > remaining) {
      Alert.alert('Photo Limit', `You can upload up to ${MAX_VENUE_IMAGES} photos per venue. Only the first ${remaining} photo(s) were added.`);
    }
  };

  const handleRemoveLocalPhoto = (index: number) => {
    setLocalPhotos(prev => prev.filter((_, i) => i !== index));
  };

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
    if (localPhotos.length === 0) return 'Please add at least one venue photo.';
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

    if (error || !data) {
      setSaving(false);
      Alert.alert('Error', error ?? 'Could not create venue. Please try again.');
      return;
    }

    // Upload selected photos
    let uploadFailed = false;
    setUploadingPhotos(true);
    for (const uri of localPhotos) {
      try {
        const { image, error: uploadError } = await uploadVenueImage(data.id, uri);
        if (uploadError || !image) {
          console.warn('[add-venue] photo upload error:', uploadError);
          uploadFailed = true;
        }
      } catch (uploadErr) {
        console.warn('[add-venue] photo upload exception:', uploadErr);
        uploadFailed = true;
      }
    }
    setUploadingPhotos(false);
    setSaving(false);

    if (uploadFailed) {
      Alert.alert(
        '✅ Venue Created',
        'Venue created, but some photos could not be uploaded. You can add them later from Edit Venue.',
        [{ text: 'OK', onPress: () => router.back() }]
      );
    } else {
      Alert.alert(
        '✅ Venue Created',
        `"${data.name}" has been added to your dashboard. You can now generate time slots for it.`,
        [{ text: 'OK', onPress: () => router.back() }]
      );
    }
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

        {/* ── Venue Photos ── */}
        <View style={styles.photoSectionHeader}>
          <Text style={styles.sectionTitle}>Venue Photos *</Text>
          <Text style={[styles.photoCount, atMax && styles.photoCountMax]}>
            {localPhotos.length}/{MAX_VENUE_IMAGES}
          </Text>
        </View>
        <Text style={styles.fieldHint}>At least 1 photo required. Max {MAX_VENUE_IMAGES} photos.</Text>

        <TouchableOpacity
          style={[styles.photoUploadBtn, atMax && styles.photoUploadBtnDisabled]}
          onPress={handlePickImages}
          disabled={uploadingPhotos || atMax}
        >
          <Ionicons name="images-outline" size={20} color={atMax ? theme.mutedText : theme.primary} />
          <Text style={[styles.photoUploadBtnText, atMax && { color: theme.mutedText }]}>
            {atMax ? `Maximum ${MAX_VENUE_IMAGES} photos reached` : 'Add Photos'}
          </Text>
        </TouchableOpacity>

        {localPhotos.length === 0 && (
          <View style={styles.photoRequiredHint}>
            <Ionicons name="alert-circle-outline" size={14} color={theme.danger} />
            <Text style={styles.photoRequiredText}>Please add at least one venue photo.</Text>
          </View>
        )}

        {localPhotos.length > 0 && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.localPhotoRow} contentContainerStyle={{ gap: 10 }}>
            {localPhotos.map((uri, index) => (
              <View key={index} style={styles.localPhotoWrapper}>
                <Image source={{ uri }} style={styles.localPhoto} contentFit="cover" />
                {index === 0 && (
                  <View style={styles.coverBadge}>
                    <Text style={styles.coverBadgeText}>Cover</Text>
                  </View>
                )}
                <TouchableOpacity style={styles.localPhotoRemoveBtn} onPress={() => handleRemoveLocalPhoto(index)}>
                  <Ionicons name="close-circle" size={22} color={theme.danger} />
                </TouchableOpacity>
              </View>
            ))}
          </ScrollView>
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
          style={[styles.saveBtn, (saving || uploadingPhotos) && { opacity: 0.7 }]}
          onPress={onSave}
          disabled={saving || uploadingPhotos}
        >
          {saving || uploadingPhotos ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <ActivityIndicator color="#FFFFFF" />
              <Text style={styles.saveBtnText}>
                {uploadingPhotos ? 'Uploading photos...' : 'Creating...'}
              </Text>
            </View>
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

  photoSectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 24,
    marginBottom: 2,
  },
  photoCount: {
    fontSize: 13,
    fontWeight: '800',
    color: theme.mutedText,
    marginRight: 4,
  },
  photoCountMax: {
    color: theme.primary,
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

  photoUploadBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: theme.input,
    borderWidth: 1,
    borderColor: theme.border,
    borderRadius: 12,
    paddingVertical: 12,
    marginBottom: 8,
  },
  photoUploadBtnDisabled: {
    opacity: 0.55,
  },
  photoUploadBtnText: {
    color: theme.text,
    fontSize: 14,
    fontWeight: '700',
  },
  photoRequiredHint: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginBottom: 10,
  },
  photoRequiredText: {
    fontSize: 12,
    color: theme.danger,
    fontWeight: '600',
  },
  localPhotoRow: {
    flexDirection: 'row',
    marginBottom: 16,
    marginTop: 4,
  },
  localPhotoWrapper: {
    position: 'relative',
    width: 110,
    height: 110,
    borderRadius: 14,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: theme.border,
  },
  localPhoto: {
    width: '100%',
    height: '100%',
  },
  coverBadge: {
    position: 'absolute',
    bottom: 6,
    left: 6,
    backgroundColor: 'rgba(22,163,74,0.85)',
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 6,
  },
  coverBadgeText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '800',
  },
  localPhotoRemoveBtn: {
    position: 'absolute',
    top: 4,
    right: 4,
    backgroundColor: 'rgba(255,255,255,0.85)',
    borderRadius: 11,
  },
});
