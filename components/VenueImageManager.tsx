import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@/constants/theme';
import { useToast } from '@/hooks/useToast';
import {
  checkVenueOwnership,
  deleteVenueImage,
  getVenueImages,
  MAX_VENUE_IMAGES,
  setCoverImage,
  uploadVenueImage,
  VenueImage,
} from '@/services/venueImages';

type Props = {
  venueId: string;
  onUpdate?: () => void;
};

export default function VenueImageManager({ venueId, onUpdate }: Props) {
  const { theme, isDark } = useTheme();
  const { showToast } = useToast();
  const styles = getStyles(theme, isDark);
  const [images, setImages] = useState<VenueImage[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [activeActionId, setActiveActionId] = useState<string | null>(null);
  const [isOwner, setIsOwner] = useState<boolean | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadImages = useCallback(async () => {
    setLoading(true);
    try {
      setError(null);
      const owner = await checkVenueOwnership(venueId);
      setIsOwner(owner);
      if (!owner) {
        setImages([]);
        return;
      }
      const venueImages = await getVenueImages(venueId);
      setImages(venueImages);
    } catch (err: any) {
      setError(err?.message ?? 'Could not load venue images.');
    } finally {
      setLoading(false);
    }
  }, [venueId]);

  useEffect(() => {
    if (!venueId) return;
    void loadImages();
  }, [venueId, loadImages]);

  const handlePickImage = async () => {
    if (images.length >= MAX_VENUE_IMAGES) {
      showToast({ message: `You can upload up to ${MAX_VENUE_IMAGES} photos per venue.`, type: 'warning' });
      return;
    }

    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      showToast({ message: 'Please allow photo library access to upload venue images.', type: 'warning' });
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      quality: 0.7,
    });

    if (result.canceled || !result.assets?.[0]?.uri) return;

    setUploading(true);
    try {
      const { image, error: uploadError } = await uploadVenueImage(venueId, result.assets[0].uri);
      if (uploadError || !image) throw uploadError ?? new Error('Upload failed');
      await loadImages();
      onUpdate?.();
      showToast({ message: 'Venue photo uploaded successfully.', type: 'success' });
    } catch (err: any) {
      console.warn('[VenueImageManager] uploadVenueImage error:', err);
      showToast({ message: 'Could not upload venue photo. Please try again.', type: 'error' });
    } finally {
      setUploading(false);
    }
  };

  const handleDelete = (image: VenueImage) => {
    if (images.length <= 1) {
      Alert.alert(
        'Cannot Remove Photo',
        'A venue must have at least one photo. Delete the venue to remove all photos.',
        [{ text: 'OK' }]
      );
      return;
    }

    Alert.alert(
      'Delete photo?',
      'This will permanently remove the image from the venue gallery.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            setActiveActionId(image.id);
            try {
              const { success, error: deleteError } = await deleteVenueImage(image.id, image.storage_path);
              if (!success) throw deleteError ?? new Error('Delete failed');
              await loadImages();
              onUpdate?.();
              showToast({ message: 'Venue photo removed.', type: 'success' });
            } catch (err: any) {
              console.warn('[VenueImageManager] delete error:', err);
              showToast({ message: 'Could not remove venue photo. Please try again.', type: 'error' });
            } finally {
              setActiveActionId(null);
            }
          },
        },
      ]
    );
  };

  const handleSetCover = async (image: VenueImage) => {
    setActiveActionId(image.id);
    try {
      const { success, error: coverError } = await setCoverImage(venueId, image.id);
      if (!success) throw coverError ?? new Error('Could not set cover image.');
      await loadImages();
      onUpdate?.();
      showToast({ message: 'Cover image updated.', type: 'success' });
    } catch (err: any) {
      console.warn('[VenueImageManager] set cover error:', err);
      showToast({ message: 'Could not set cover image. Please try again.', type: 'error' });
    } finally {
      setActiveActionId(null);
    }
  };

  const coverImage = useMemo(() => images.find((img) => img.is_cover) ?? images[0], [images]);
  const atMax = images.length >= MAX_VENUE_IMAGES;

  if (isOwner === false) {
    return (
      <View style={styles.managerCard}>
        <Text style={styles.sectionTitle}>Venue Photos</Text>
        <Text style={styles.accessText}>Only the venue owner can manage photos for this venue.</Text>
      </View>
    );
  }

  return (
    <View style={styles.managerCard}>
      {/* Header row with count + upload button */}
      <View style={styles.headerRow}>
        <View>
          <Text style={styles.sectionTitle}>Venue Photos</Text>
          {!loading && (
            <Text style={[styles.countText, atMax && styles.countTextMax]}>
              Photos {images.length}/{MAX_VENUE_IMAGES}
              {atMax ? ' — Max reached' : ''}
            </Text>
          )}
        </View>
        <TouchableOpacity
          style={[styles.uploadButton, (uploading || atMax) && styles.actionButtonDisabled]}
          onPress={handlePickImage}
          disabled={uploading || atMax || loading}
        >
          {uploading ? (
            <ActivityIndicator color="#FFFFFF" size="small" />
          ) : (
            <>
              <Ionicons name="cloud-upload-outline" size={16} color="#FFFFFF" />
              <Text style={styles.uploadText}>Add Photo</Text>
            </>
          )}
        </TouchableOpacity>
      </View>

      {atMax && (
        <View style={styles.maxBanner}>
          <Ionicons name="information-circle-outline" size={15} color={theme.primary} />
          <Text style={styles.maxBannerText}>
            You can upload up to {MAX_VENUE_IMAGES} photos per venue.
          </Text>
        </View>
      )}

      {loading ? (
        <View style={styles.loadingRow}>
          <ActivityIndicator color={theme.primary} />
          <Text style={styles.loadingText}>Loading gallery...</Text>
        </View>
      ) : error ? (
        <Text style={styles.errorText}>{error}</Text>
      ) : images.length === 0 ? (
        <View style={styles.emptyBox}>
          <Ionicons name="images-outline" size={34} color={theme.mutedText} />
          <Text style={styles.emptyText}>No venue photos yet.</Text>
          <Text style={styles.emptyHint}>Add photos to make your venue stand out.</Text>
        </View>
      ) : (
        <View>
          {coverImage && (
            <View style={styles.coverPreview}>
              <Image
                source={{ uri: coverImage.image_url }}
                style={styles.coverImage}
                contentFit="cover"
              />
              <View style={styles.coverLabel}>
                <Text style={styles.coverLabelText}>Cover Image</Text>
              </View>
            </View>
          )}

          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.thumbRow} contentContainerStyle={styles.thumbContent}>
            {images.map((image) => (
              <View key={image.id} style={styles.imageTile}>
                <Image source={{ uri: image.image_url }} style={styles.imageThumb} contentFit="cover" />
                <View style={styles.imageActionsRow}>
                  <TouchableOpacity
                    style={[styles.actionButton, image.is_cover && styles.coverActionButton]}
                    onPress={() => handleSetCover(image)}
                    disabled={activeActionId === image.id || !!image.is_cover}
                  >
                    <Ionicons name="star" size={13} color={image.is_cover ? '#FFFFFF' : theme.text} />
                    <Text style={[styles.actionText, image.is_cover && styles.coverActionText]}>
                      {image.is_cover ? 'Cover' : 'Set Cover'}
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.actionButton, styles.deleteButton]}
                    onPress={() => handleDelete(image)}
                    disabled={activeActionId === image.id}
                  >
                    <Ionicons name="trash-outline" size={13} color={theme.danger} />
                    <Text style={[styles.actionText, styles.deleteActionText]}>Delete</Text>
                  </TouchableOpacity>
                </View>
              </View>
            ))}
          </ScrollView>
        </View>
      )}
    </View>
  );
}

const getStyles = (theme: any, isDark: boolean) =>
  StyleSheet.create({
    managerCard: {
      marginBottom: 24,
      padding: 16,
      borderRadius: 18,
      backgroundColor: theme.card,
      borderWidth: 1,
      borderColor: theme.border,
    },
    headerRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'flex-start',
      marginBottom: 10,
    },
    sectionTitle: {
      fontSize: 16,
      fontWeight: '800',
      color: theme.text,
    },
    countText: {
      fontSize: 12,
      color: theme.mutedText,
      marginTop: 2,
      fontWeight: '600',
    },
    countTextMax: {
      color: theme.primary,
    },
    maxBanner: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      backgroundColor: isDark ? 'rgba(22,163,74,0.12)' : 'rgba(22,163,74,0.08)',
      borderRadius: 10,
      paddingHorizontal: 10,
      paddingVertical: 7,
      marginBottom: 12,
    },
    maxBannerText: {
      fontSize: 12,
      color: theme.primary,
      fontWeight: '600',
      flex: 1,
    },
    accessText: {
      color: theme.mutedText,
      fontSize: 13,
      marginTop: 8,
    },
    uploadButton: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingHorizontal: 12,
      paddingVertical: 9,
      backgroundColor: '#16A34A',
      borderRadius: 12,
    },
    uploadText: {
      color: '#FFFFFF',
      fontSize: 13,
      fontWeight: '700',
    },
    actionButtonDisabled: {
      opacity: 0.45,
    },
    loadingRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      paddingVertical: 18,
    },
    loadingText: {
      color: theme.mutedText,
      fontSize: 14,
    },
    errorText: {
      color: theme.danger,
      fontSize: 14,
      marginTop: 6,
    },
    emptyBox: {
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      paddingVertical: 20,
      borderRadius: 14,
      borderWidth: 1,
      borderColor: theme.border,
      backgroundColor: theme.softGreen,
    },
    emptyText: {
      color: theme.text,
      fontSize: 15,
      fontWeight: '700',
    },
    emptyHint: {
      color: theme.mutedText,
      fontSize: 13,
      textAlign: 'center',
      maxWidth: '85%',
    },
    coverPreview: {
      width: '100%',
      borderRadius: 16,
      overflow: 'hidden',
      marginBottom: 12,
    },
    coverImage: {
      width: '100%',
      height: 160,
      backgroundColor: theme.softGreen,
    },
    coverLabel: {
      position: 'absolute',
      bottom: 12,
      left: 12,
      backgroundColor: 'rgba(0,0,0,0.45)',
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderRadius: 10,
    },
    coverLabelText: {
      color: '#FFFFFF',
      fontSize: 12,
      fontWeight: '700',
    },
    thumbRow: {
      marginTop: 4,
    },
    thumbContent: {
      paddingRight: 14,
      gap: 10,
      alignItems: 'flex-start',
    },
    imageTile: {
      width: 150,
      borderRadius: 14,
      overflow: 'hidden',
      backgroundColor: theme.background,
      borderWidth: 1,
      borderColor: theme.border,
    },
    imageThumb: {
      width: '100%',
      height: 100,
      backgroundColor: theme.softGreen,
    },
    imageActionsRow: {
      padding: 8,
      gap: 6,
    },
    actionButton: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      paddingVertical: 7,
      paddingHorizontal: 8,
      borderRadius: 10,
      backgroundColor: theme.input,
    },
    coverActionButton: {
      backgroundColor: theme.primary,
    },
    actionText: {
      fontSize: 11,
      fontWeight: '700',
      color: theme.text,
    },
    coverActionText: {
      color: '#FFFFFF',
    },
    deleteButton: {
      backgroundColor: isDark ? 'rgba(239,68,68,0.12)' : 'rgba(239,68,68,0.07)',
    },
    deleteActionText: {
      color: theme.danger,
    },
  });
