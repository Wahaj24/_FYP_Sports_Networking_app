import AvailabilityEditor from "@/components/AvailabilityEditor";
import { getCurrentProfile, updateCurrentProfile } from "@/services/profiles";
import { deleteProfileImage, uploadProfileImage, type ProfileImageType } from "@/services/storage";
import type { AvailabilitySlot } from "@/types/matchmaking";
import { resolveAvailabilitySlots, validateAvailabilitySlots } from "@/utils/availability";
import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import * as ImagePicker from "expo-image-picker";
import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  type TextInputProps,
  TouchableOpacity,
  View,
  FlatList,
  Modal,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTheme } from "@/constants/theme";

// ─── Validation ──────────────────────────────────────────────────────────────────

/** Letters and spaces only, minimum 2 characters (player full name) */
const FULL_NAME_REGEX = /^[A-Za-z ]{2,}$/;

/**
 * Business name: 2+ characters, allows letters, digits, spaces and common
 * punctuation (&, -, ., ',  #, /).
 */
const BUSINESS_NAME_REGEX = /^[A-Za-z0-9 &\-.,#\/]{2,}$/;

/** Lowercase letters, numbers, underscore, dot only, minimum 3 characters */
const USERNAME_REGEX = /^[a-z0-9._]{3,}$/;

/**
 * E.164 phone: must start with +, country code [1-9], then 7–14 more digits.
 * Examples: +923001234567  +447911123456  +14155552671
 */
const PHONE_E164_REGEX = /^\+[1-9]\d{7,14}$/;

/**
 * Normalise Pakistani local numbers (03xxxxxxxxx) to E.164 (+923xxxxxxxxx).
 * All other values are returned as-is (trimmed).
 */
function normalisePhone(value: string): string {
  const trimmed = value.trim();
  if (/^03\d{9}$/.test(trimmed)) {
    return "+92" + trimmed.slice(1);
  }
  return trimmed;
}

function validateFullName(value: string): string {
  const trimmed = value.trim();
  if (!trimmed || !FULL_NAME_REGEX.test(trimmed))
    return "Name must be at least 2 characters and contain only letters.";
  return "";
}

function validateBusinessName(value: string): string {
  const trimmed = value.trim();
  if (!trimmed || !BUSINESS_NAME_REGEX.test(trimmed))
    return "Business name must be at least 2 characters (letters, numbers, spaces and & - . , # / are allowed).";
  return "";
}

function validateUsername(value: string): string {
  // Username is optional on edit — only validate if provided
  if (!value) return "";
  if (!USERNAME_REGEX.test(value))
    return "Username must be 3+ characters: lowercase letters, numbers, _ or . only.";
  return "";
}

/**
 * Validates a phone number after normalisation.
 * Accepts: +923001234567, +447911123456, +14155552671, or 03xxxxxxxxx (auto-converted).
 * Rejects: 123, abc123, 03-001234567, 0300 1234567, raw digits without +.
 * Phone is optional on edit — only validated when a value is present.
 */
function validatePhone(value: string): string {
  if (!value.trim()) return ""; // optional field
  const normalised = normalisePhone(value);
  if (!PHONE_E164_REGEX.test(normalised)) return "Please enter a valid phone number.";
  return "";
}

// ─── Constants ────────────────────────────────────────────────────────────────

const CITY_OPTIONS = [
  "Karachi", "Lahore", "Islamabad", "Rawalpindi", "Faisalabad",
  "Multan", "Peshawar", "Quetta", "Sialkot", "Gujranwala",
  "Hyderabad", "Abbottabad", "Bahawalpur", "Sargodha", "Sukkur",
];

const SPORT_OPTIONS = [
  "Football", "Cricket", "Basketball", "Badminton", "Tennis",
  "Volleyball", "Table Tennis", "Hockey", "Squash", "Futsal",
  "Swimming", "Running", "Gym/Fitness", "Cycling", "Athletics",
];

const SKILL_OPTIONS = ["Beginner", "Intermediate", "Advanced", "Professional"];

type EditableProfile = {
  id?: string | null;
  role?: string | null;
  phone?: string | null;
  full_name?: string | null;
  email?: string | null;
  username?: string | null;
  city?: string | null;
  favorite_sport?: string | null;
  skill_level?: string | null;
  bio?: string | null;
  avatar_url?: string | null;
  cover_image_url?: string | null;
  gender?: string | null;
  availability?: AvailabilitySlot[] | string | null;
  preferred_times?: string[] | null;
};

function Field({
  label,
  value,
  onChangeText,
  placeholder,
  hint,
  error,
  keyboardType = "default",
  autoCapitalize = "sentences",
  multiline = false,
}: {
  label: string;
  value: string;
  onChangeText: (v: string) => void;
  placeholder?: string;
  hint?: string;
  error?: string;
  keyboardType?: TextInputProps["keyboardType"];
  autoCapitalize?: TextInputProps["autoCapitalize"];
  multiline?: boolean;
}) {
  const { theme, isDark } = useTheme();
  const styles = getStyles(theme, isDark);
  return (
    <View style={styles.fieldWrap}>
      <Text style={[styles.fieldLabel, !!error && { color: theme.danger }]}>{label}</Text>
      {hint ? <Text style={styles.fieldHint}>{hint}</Text> : null}
      <TextInput
        style={[
          styles.input,
          multiline && styles.inputMulti,
          !!error && { borderColor: theme.danger },
        ]}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder ?? label}
        placeholderTextColor={theme.placeholder}
        keyboardType={keyboardType}
        autoCapitalize={autoCapitalize}
        multiline={multiline}
        textAlignVertical={multiline ? "top" : "center"}
      />
      {!!error && <Text style={styles.fieldError}>{error}</Text>}
    </View>
  );
}

function PickerField({
  label,
  value,
  options,
  onSelect,
  hint,
}: {
  label: string;
  value: string;
  options: string[];
  onSelect: (v: string) => void;
  hint?: string;
}) {
  const [open, setOpen] = useState(false);
  const { theme, isDark } = useTheme();
  const styles = getStyles(theme, isDark);
  return (
    <View style={styles.fieldWrap}>
      <Text style={styles.fieldLabel}>{label}</Text>
      {hint ? <Text style={styles.fieldHint}>{hint}</Text> : null}
      <TouchableOpacity style={styles.pickerBtn} onPress={() => setOpen(true)}>
        <Text style={[styles.pickerBtnText, !value && { color: theme.placeholder }]}>
          {value || `Select ${label}`}
        </Text>
        <Ionicons name="chevron-down" size={16} color={theme.mutedText} />
      </TouchableOpacity>
      <Modal visible={open} transparent animationType="fade">
        <TouchableOpacity style={styles.modalOverlay} activeOpacity={1} onPress={() => setOpen(false)}>
          <View style={styles.pickerSheet}>
            <Text style={styles.pickerSheetTitle}>{label}</Text>
            <FlatList
              data={options}
              keyExtractor={(item) => item}
              renderItem={({ item }) => (
                <TouchableOpacity
                  style={[styles.pickerOption, item === value && styles.pickerOptionSelected]}
                  onPress={() => { onSelect(item); setOpen(false); }}
                >
                  <Text style={[styles.pickerOptionText, item === value && styles.pickerOptionTextSelected]}>
                    {item}
                  </Text>
                  {item === value && <Ionicons name="checkmark" size={18} color={theme.success} />}
                </TouchableOpacity>
              )}
            />
          </View>
        </TouchableOpacity>
      </Modal>
    </View>
  );
}

export default function EditProfile() {
  const router = useRouter();
  const { theme, isDark } = useTheme();
  const styles = getStyles(theme, isDark);

  const [role, setRole] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingImage, setUploadingImage] = useState<ProfileImageType | null>(null);
  const [removingImage, setRemovingImage] = useState<ProfileImageType | null>(null);
  const insets = useSafeAreaInsets();

  // Per-field inline error state
  const [fullNameError, setFullNameError] = useState("");
  const [usernameError, setUsernameError] = useState("");
  const [phoneError, setPhoneError] = useState("");

  const [profileId, setProfileId] = useState("");
  const [avatarUrl, setAvatarUrl] = useState("");
  const [coverImageUrl, setCoverImageUrl] = useState("");
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [username, setUsername] = useState("");
  const [city, setCity] = useState("");
  const [favoriteSport, setFavoriteSport] = useState("");
  const [skillLevel, setSkillLevel] = useState("");
  const [bio, setBio] = useState("");
  const [gender, setGender] = useState("");
  const [availability, setAvailability] = useState<AvailabilitySlot[]>([]);

  const [businessName, setBusinessName] = useState("");
  const [contactEmail, setContactEmail] = useState("");

  useEffect(() => {
    const load = async () => {
      try {
        const { data, error } = await getCurrentProfile();
        if (error) {
          throw error;
        }

        const profile = data as EditableProfile | null;

        if (!profile) {
          Alert.alert("Profile unavailable", "We couldn't load your profile right now.");
          router.back();
          return;
        }

        setRole(profile.role ?? "user");
        setProfileId(profile.id ?? "");
        setAvatarUrl(profile.avatar_url ?? "");
        setCoverImageUrl(profile.cover_image_url ?? "");
        setPhone(profile.phone ?? "");
        setFullName(profile.full_name ?? "");
        setContactEmail(profile.email ?? "");
        setGender(profile.gender ?? "Prefer not to say");

        // Pre-validate phone on load: if the stored value is non-E.164,
        // show the error immediately so the user must fix it before saving.
        if (profile.phone) {
          setPhoneError(validatePhone(profile.phone));
        }

        if (profile.role === "vendor") {
          setBusinessName(profile.full_name ?? "");
          setCity(profile.city ?? "");
          return;
        }

        setUsername(profile.username ?? "");
        setCity(profile.city ?? "");
        setFavoriteSport(profile.favorite_sport ?? "");
        setSkillLevel(profile.skill_level ?? "");
        setBio(profile.bio ?? "");
        setAvailability(resolveAvailabilitySlots(profile));
      } catch (error) {
        const message =
          error instanceof Error ? error.message : "Please try again.";
        Alert.alert("Profile load failed", message);
      } finally {
        setLoading(false);
      }
    };

    load();
  }, [router]);

  const onSave = async () => {
    // ── Inline field validation ──────────────────────────────────────────────
    const isVendorSave = role === "vendor";
    // Vendor uses a relaxed name rule (allows digits & punctuation); player uses letters+spaces only
    const nameErr = isVendorSave
      ? validateBusinessName(businessName)
      : validateFullName(fullName);
    const userErr = isVendorSave ? "" : validateUsername(username);
    const phoneErr = validatePhone(phone);

    setFullNameError(nameErr);
    setUsernameError(userErr);
    setPhoneError(phoneErr);

    if (nameErr || userErr || phoneErr) return;

    const availabilityError = isVendorSave ? "" : validateAvailabilitySlots(availability);
    if (availabilityError) {
      Alert.alert("Availability Error", availabilityError);
      return;
    }

    setSaving(true);

    // Normalise phone to E.164 before sending to Supabase
    const normalisedPhone = phone.trim() ? normalisePhone(phone) : undefined;

    // Build only the fields that belong to this role
    const updates =
      role === "vendor"
        ? {
          full_name: businessName.trim() || fullName.trim(),
          phone: normalisedPhone,
          city: city || undefined,
          gender: gender || "Prefer not to say",
        }
        : {
          full_name: fullName.trim(),
          username: username.trim() || undefined,
          phone: normalisedPhone,
          city: city || undefined,
          favorite_sport: favoriteSport || undefined,
          skill_level: skillLevel || "Intermediate",
          bio: bio.trim() || undefined,
          gender: gender || "Prefer not to say",
          availability: availability.length > 0 ? availability : undefined,
        };

    try {
      const { error } = await updateCurrentProfile(updates);
      if (error) {
        Alert.alert("Could not save profile", error.message || "Please try again.");
        return;
      }

      Alert.alert(
        "Profile updated",
        role === "vendor"
          ? "Your vendor profile has been saved."
          : "Your sports profile is ready.",
        [{ text: "OK", onPress: () => router.back() }]
      );
    } catch {
      Alert.alert("Could not save profile", "Please try again.");
    } finally {
      setSaving(false);
    }
  };

  const onPickProfileImage = async (type: ProfileImageType, crop = false) => {
    if (!profileId) {
      Alert.alert("Profile unavailable", "Please reload your profile and try again.");
      return;
    }

    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      Alert.alert(
        "Permission needed",
        "Please allow photo library access to choose a profile image."
      );
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      allowsEditing: crop,
      aspect: type === "avatar" ? [1, 1] : [16, 9],
      quality: 0.7,
    });

    if (result.canceled || !result.assets?.[0]?.uri) {
      return;
    }

    setUploadingImage(type);
    try {
      const { publicUrl, error } = await uploadProfileImage(
        profileId,
        result.assets[0].uri,
        type
      );

      if (error || !publicUrl) {
        throw error ?? new Error("Image upload failed.");
      }

      const cacheBustedUrl = `${publicUrl}${publicUrl.includes("?") ? "&" : "?"}v=${Date.now()}`;
      const update =
        type === "avatar"
          ? { avatar_url: cacheBustedUrl }
          : { cover_image_url: cacheBustedUrl };
      const { error: updateError } = await updateCurrentProfile(update);

      if (updateError) {
        throw updateError;
      }

      if (type === "avatar") {
        setAvatarUrl(cacheBustedUrl);
      } else {
        setCoverImageUrl(cacheBustedUrl);
      }
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Please try again.";
      Alert.alert(
        type === "avatar" ? "Avatar upload failed" : "Cover upload failed",
        message
      );
    } finally {
      setUploadingImage(null);
    }
  };

  const onRemoveProfileImage = (type: ProfileImageType) => {
    if (!profileId) {
      Alert.alert("Profile unavailable", "Please reload your profile and try again.");
      return;
    }

    const isAvatar = type === "avatar";
    Alert.alert(
      isAvatar ? "Remove Avatar?" : "Remove Cover Image?",
      isAvatar
        ? "Your avatar will be removed from your profile."
        : "Your cover image will be removed from your profile.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Remove",
          style: "destructive",
          onPress: async () => {
            setRemovingImage(type);
            try {
              const { error: deleteError } = await deleteProfileImage(profileId, type);
              if (deleteError) {
                console.warn("[EditProfile] profile image delete warning:", deleteError);
              }

              const update = isAvatar
                ? { avatar_url: null }
                : { cover_image_url: null };
              const { error: updateError } = await updateCurrentProfile(update);
              if (updateError) throw updateError;

              if (isAvatar) {
                setAvatarUrl("");
              } else {
                setCoverImageUrl("");
              }
            } catch (error) {
              const message =
                error instanceof Error ? error.message : "Please try again.";
              Alert.alert(
                isAvatar ? "Avatar removal failed" : "Cover removal failed",
                message
              );
            } finally {
              setRemovingImage(null);
            }
          },
        },
      ]
    );
  };

  if (loading) {
    return (
      <View style={styles.loader}>
        <ActivityIndicator size="large" color={theme.primary} />
      </View>
    );
  }

  const isVendor = role === "vendor";
  const accentColor = theme.primary;
  const mediaBusy = uploadingImage !== null || removingImage !== null;
  const displayName = (isVendor ? businessName : fullName).trim() || "Profile";
  const initials = displayName
    .split(" ")
    .map((part) => part.charAt(0).toUpperCase())
    .slice(0, 2)
    .join("");

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: theme.background }}
      behavior="padding"
    >
      <View style={[styles.header, { backgroundColor: accentColor }]}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={22} color="#FFFFFF" />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={styles.headerTitle}>Edit Profile</Text>
          <Text style={styles.headerSub}>
            {isVendor ? "Vendor account settings" : "Player profile settings"}
          </Text>
        </View>
        <View style={[styles.roleBadge, { backgroundColor: "rgba(255,255,255,0.2)" }]}>
          <Ionicons
            name={isVendor ? "business-outline" : "person-outline"}
            size={12}
            color="#FFFFFF"
          />
          <Text style={styles.roleBadgeText}>{isVendor ? "Vendor" : "Player"}</Text>
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <Text style={[styles.sectionTitle, { borderLeftColor: accentColor }]}>
          Profile Images
        </Text>

        <View style={styles.imagePanel}>
          <View style={styles.mediaPreviewStack}>
            <View style={styles.coverPreview}>
              {coverImageUrl ? (
                <Image source={{ uri: coverImageUrl }} style={styles.coverImage} contentFit="cover" />
              ) : (
                <View style={styles.emptyImageState}>
                  <Ionicons name="image-outline" size={24} color="#FFFFFF" />
                  <Text style={styles.emptyImageText}>No cover image</Text>
                </View>
              )}
            </View>

            <View style={styles.avatarPreview}>
              {avatarUrl ? (
                <Image source={{ uri: avatarUrl }} style={styles.avatarImage} contentFit="cover" />
              ) : initials ? (
                <Text style={styles.avatarInitials}>{initials}</Text>
              ) : (
                <Ionicons name="person-outline" size={30} color={theme.mutedText} />
              )}
            </View>
          </View>

          <Text style={styles.cropHelpText}>
            On Android, use the checkmark/Done button to confirm crop.
          </Text>

          <View style={styles.mediaGroups}>
            <View style={styles.mediaGroup}>
              <Text style={styles.mediaGroupTitle}>Avatar</Text>
              <View style={styles.mediaButtonRow}>
                <TouchableOpacity
                  style={[styles.mediaPillBtn, uploadingImage === "avatar" && styles.imageBtnDisabled]}
                  onPress={() => onPickProfileImage("avatar", false)}
                  disabled={mediaBusy || saving}
                >
                  {uploadingImage === "avatar" ? (
                    <ActivityIndicator size="small" color={theme.primary} />
                  ) : (
                    <Ionicons name="camera-outline" size={15} color={theme.primary} />
                  )}
                  <Text style={styles.imageBtnText}>
                    {uploadingImage === "avatar" ? "Uploading avatar..." : "Change Avatar"}
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.mediaPillBtn, uploadingImage === "avatar" && styles.imageBtnDisabled]}
                  onPress={() => onPickProfileImage("avatar", true)}
                  disabled={mediaBusy || saving}
                >
                  <Ionicons name="crop-outline" size={15} color={theme.primary} />
                  <Text style={styles.imageBtnText}>Crop Avatar</Text>
                </TouchableOpacity>

                {avatarUrl ? (
                  <TouchableOpacity
                    style={[styles.removeImageBtn, removingImage === "avatar" && styles.imageBtnDisabled]}
                    onPress={() => onRemoveProfileImage("avatar")}
                    disabled={mediaBusy || saving}
                  >
                    {removingImage === "avatar" ? (
                      <ActivityIndicator size="small" color={theme.danger} />
                    ) : (
                      <Ionicons name="trash-outline" size={15} color={theme.danger} />
                    )}
                    <Text style={styles.removeImageBtnText}>
                      {removingImage === "avatar" ? "Removing avatar..." : "Remove Avatar"}
                    </Text>
                  </TouchableOpacity>
                ) : null}
              </View>
            </View>

            <View style={styles.mediaGroup}>
              <Text style={styles.mediaGroupTitle}>Cover</Text>
              <View style={styles.mediaButtonRow}>
                <TouchableOpacity
                  style={[styles.mediaPillBtn, uploadingImage === "cover" && styles.imageBtnDisabled]}
                  onPress={() => onPickProfileImage("cover", false)}
                  disabled={mediaBusy || saving}
                >
                  {uploadingImage === "cover" ? (
                    <ActivityIndicator size="small" color={theme.primary} />
                  ) : (
                    <Ionicons name="images-outline" size={15} color={theme.primary} />
                  )}
                  <Text style={styles.imageBtnText}>
                    {uploadingImage === "cover" ? "Uploading cover..." : "Change Cover"}
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.mediaPillBtn, uploadingImage === "cover" && styles.imageBtnDisabled]}
                  onPress={() => onPickProfileImage("cover", true)}
                  disabled={mediaBusy || saving}
                >
                  <Ionicons name="crop-outline" size={15} color={theme.primary} />
                  <Text style={styles.imageBtnText}>Crop Cover</Text>
                </TouchableOpacity>

                {coverImageUrl ? (
                  <TouchableOpacity
                    style={[styles.removeImageBtn, removingImage === "cover" && styles.imageBtnDisabled]}
                    onPress={() => onRemoveProfileImage("cover")}
                    disabled={mediaBusy || saving}
                  >
                    {removingImage === "cover" ? (
                      <ActivityIndicator size="small" color={theme.danger} />
                    ) : (
                      <Ionicons name="trash-outline" size={15} color={theme.danger} />
                    )}
                    <Text style={styles.removeImageBtnText}>
                      {removingImage === "cover" ? "Removing cover..." : "Remove Cover"}
                    </Text>
                  </TouchableOpacity>
                ) : null}
              </View>
            </View>
          </View>
        </View>

        {isVendor ? (
          <>
            <Text style={[styles.sectionTitle, { borderLeftColor: accentColor }]}>
              Business Details
            </Text>

            <Field
              label="Business / Venue Name"
              value={businessName}
              onChangeText={(v) => { setBusinessName(v); if (fullNameError) setFullNameError(""); }}
              placeholder="e.g. DHA Sports Complex"
              hint="This name appears on your venues and bookings"
              error={fullNameError}
            />
            <Field
              label="Contact Phone"
              value={phone}
              onChangeText={(v) => {
                setPhone(v);
                // Only clear error when value becomes valid; re-set error when it becomes invalid
                const err = validatePhone(v);
                setPhoneError(err);
              }}
              placeholder="+923XXXXXXXXXX"
              keyboardType="phone-pad"
              autoCapitalize="none"
              error={phoneError}
            />
            <PickerField
              label="Gender"
              value={gender}
              options={["Male", "Female", "Other", "Prefer not to say"]}
              onSelect={setGender}
            />
            <PickerField
              label="City"
              value={city}
              options={CITY_OPTIONS}
              onSelect={setCity}
              hint="Choose your business/operation city"
            />

            <Text style={[styles.sectionTitle, { borderLeftColor: accentColor }]}>
              Account
            </Text>

            <View style={styles.readonlyField}>
              <Text style={styles.fieldLabel}>Email</Text>
              <Text style={styles.readonlyText}>{contactEmail || "No email available"}</Text>
              <Text style={styles.fieldHint}>Email cannot be changed here</Text>
            </View>

            <View style={styles.infoCard}>
              <Ionicons name="information-circle-outline" size={18} color={theme.primary} />
              <Text style={styles.infoText}>
                To update venue details (name, hours, pricing, sports), use the{" "}
                <Text style={{ fontWeight: "800" }}>Edit</Text> button on each venue card in
                your Dashboard.
              </Text>
            </View>
          </>
        ) : (
          <>
            <Text style={[styles.sectionTitle, { borderLeftColor: accentColor }]}>
              Personal Info
            </Text>

            <Field
              label="Full Name"
              value={fullName}
              onChangeText={(v) => { setFullName(v); if (fullNameError) setFullNameError(""); }}
              placeholder="Your full name"
              error={fullNameError}
            />
            <Field
              label="Username"
              value={username}
              onChangeText={(v) => { setUsername(v); if (usernameError) setUsernameError(""); }}
              placeholder="@username"
              autoCapitalize="none"
              error={usernameError}
            />
            <Field
              label="Phone"
              value={phone}
              onChangeText={(v) => {
                setPhone(v);
                // Only clear error when value becomes valid; re-set error when it becomes invalid
                const err = validatePhone(v);
                setPhoneError(err);
              }}
              placeholder="+923XXXXXXXXXX"
              keyboardType="phone-pad"
              autoCapitalize="none"
              error={phoneError}
            />
            <PickerField
              label="Gender"
              value={gender}
              options={["Male", "Female", "Other", "Prefer not to say"]}
              onSelect={setGender}
            />
            <PickerField
              label="City"
              value={city}
              options={CITY_OPTIONS}
              onSelect={setCity}
              hint="Choose the city where you play"
            />

            <Text style={[styles.sectionTitle, { borderLeftColor: accentColor }]}>
              Sports Profile
            </Text>

            <PickerField
              label="Favourite Sport"
              value={favoriteSport}
              options={SPORT_OPTIONS}
              onSelect={setFavoriteSport}
            />
            <PickerField
              label="Skill Level"
              value={skillLevel}
              options={SKILL_OPTIONS}
              onSelect={setSkillLevel}
              hint="Be honest — this helps us match you better"
            />
            <Field
              label="Bio"
              value={bio}
              onChangeText={setBio}
              placeholder="Tell players about your sports style..."
              multiline
            />
            <AvailabilityEditor
              value={availability}
              onChange={setAvailability}
              accentColor={accentColor}
            />
          </>
        )}

        <TouchableOpacity
          style={[styles.saveBtn, { backgroundColor: accentColor }, saving && { opacity: 0.7 }]}
          onPress={onSave}
          disabled={saving}
        >
          {saving ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <>
              <Ionicons name="checkmark-circle-outline" size={20} color="#FFFFFF" />
              <Text style={styles.saveText}>Save Changes</Text>
            </>
          )}
        </TouchableOpacity>

        <View style={{ height: 60 + insets.bottom }} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const getStyles = (theme: any, isDark: boolean) => StyleSheet.create({
  loader: { flex: 1, justifyContent: "center", alignItems: "center", backgroundColor: theme.background },

  header: {
    paddingTop: 50,
    paddingBottom: 18,
    paddingHorizontal: 16,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: "rgba(255,255,255,0.2)",
    alignItems: "center",
    justifyContent: "center",
  },
  headerTitle: { color: "#FFFFFF", fontSize: 18, fontWeight: "800" },
  headerSub: { color: "rgba(255,255,255,0.75)", fontSize: 12 },
  roleBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 20,
  },
  roleBadgeText: { color: "#FFFFFF", fontSize: 11, fontWeight: "700" },

  content: { padding: 20 },

  sectionTitle: {
    fontSize: 14,
    fontWeight: "800",
    color: theme.text,
    marginTop: 20,
    marginBottom: 14,
    borderLeftWidth: 3,
    paddingLeft: 10,
  },

  imagePanel: {
    backgroundColor: isDark ? "#10281F" : theme.card,
    borderWidth: 1,
    borderColor: isDark ? "#214534" : theme.border,
    borderRadius: 18,
    padding: 14,
    marginBottom: 4,
  },
  mediaPreviewStack: {
    marginBottom: 14,
  },
  coverPreview: {
    height: 158,
    borderRadius: 16,
    overflow: "hidden",
    backgroundColor: isDark ? "#12402A" : "#0F7A4E",
    borderWidth: 1,
    borderColor: theme.border,
  },
  coverImage: {
    width: "100%",
    height: "100%",
  },
  emptyImageState: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    backgroundColor: isDark ? "#12402A" : "#0F7A4E",
  },
  emptyImageText: {
    fontSize: 12,
    color: "#FFFFFF",
    fontWeight: "800",
  },
  avatarPreview: {
    width: 86,
    height: 86,
    borderRadius: 43,
    backgroundColor: isDark ? "#183228" : theme.card,
    borderWidth: 4,
    borderColor: isDark ? "#10281F" : theme.card,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
    marginLeft: 18,
    marginTop: -43,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: isDark ? 0.35 : 0.18,
    shadowRadius: 12,
    elevation: 4,
  },
  avatarImage: {
    width: "100%",
    height: "100%",
  },
  avatarInitials: {
    fontSize: 24,
    fontWeight: "900",
    color: theme.primary,
  },
  cropHelpText: {
    color: theme.mutedText,
    fontSize: 11,
    lineHeight: 16,
    marginBottom: 14,
  },
  mediaGroups: {
    gap: 14,
  },
  mediaGroup: {
    gap: 8,
  },
  mediaGroupTitle: {
    color: theme.text,
    fontSize: 12,
    fontWeight: "900",
    textTransform: "uppercase",
  },
  mediaButtonRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  mediaPillBtn: {
    minHeight: 38,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: theme.border,
    backgroundColor: theme.input,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingHorizontal: 11,
    flexGrow: 1,
  },
  removeImageBtn: {
    minHeight: 38,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: theme.danger + "44",
    backgroundColor: theme.danger + "12",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingHorizontal: 11,
    flexGrow: 1,
  },
  imageBtnDisabled: {
    opacity: 0.7,
  },
  imageBtnText: {
    fontSize: 13,
    fontWeight: "800",
    color: theme.primary,
  },
  removeImageBtnText: {
    fontSize: 13,
    fontWeight: "800",
    color: theme.danger,
  },

  fieldWrap: { marginBottom: 14 },
  fieldLabel: { fontSize: 12, fontWeight: "700", color: theme.text, marginBottom: 4 },
  fieldHint: { fontSize: 11, color: theme.mutedText, marginBottom: 6 },
  input: {
    backgroundColor: theme.input,
    borderWidth: 1,
    borderColor: theme.border,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 14,
    color: theme.text,
  },
  inputMulti: { minHeight: 90 },
  fieldError: { fontSize: 12, color: theme.danger, marginTop: 4, marginLeft: 2 },

  pickerBtn: {
    backgroundColor: theme.input,
    borderWidth: 1,
    borderColor: theme.border,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  pickerBtnText: { fontSize: 14, color: theme.text },
  modalOverlay: {
    flex: 1,
    backgroundColor: theme.overlay,
    justifyContent: "flex-end",
  },
  pickerSheet: {
    backgroundColor: theme.card,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
    maxHeight: 420,
  },
  pickerSheetTitle: {
    fontSize: 16,
    fontWeight: "800",
    color: theme.text,
    marginBottom: 14,
    textAlign: "center",
  },
  pickerOption: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 13,
    paddingHorizontal: 4,
    borderBottomWidth: 1,
    borderBottomColor: theme.border,
  },
  pickerOptionSelected: { backgroundColor: theme.softGreen, borderRadius: 8 },
  pickerOptionText: { fontSize: 15, color: theme.text },
  pickerOptionTextSelected: { color: theme.primary, fontWeight: "700" },

  readonlyField: {
    backgroundColor: theme.chip,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: theme.border,
    padding: 14,
    marginBottom: 14,
  },
  readonlyText: { fontSize: 14, color: theme.mutedText, marginTop: 4 },

  infoCard: {
    flexDirection: "row",
    backgroundColor: theme.softGreen,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: theme.border,
    padding: 14,
    gap: 10,
    marginTop: 8,
    alignItems: "flex-start",
  },
  infoText: { flex: 1, fontSize: 13, color: theme.text, lineHeight: 19 },

  saveBtn: {
    borderRadius: 14,
    paddingVertical: 15,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    marginTop: 24,
  },
  saveText: { color: isDark ? theme.background : "#FFFFFF", fontWeight: "800", fontSize: 16 },
});
