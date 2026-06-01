import { Image } from 'expo-image';
import { useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@/constants/theme';

type VenueGalleryProps = {
  images?: string[];
  loading?: boolean;
  error?: string | null;
};

export default function VenueGallery({ images = [], loading, error }: VenueGalleryProps) {
  const [selectedIndex, setSelectedIndex] = useState(0);
  const { theme, isDark } = useTheme();
  const styles = getStyles(theme, isDark);
  const hasImages = images.length > 0;
  const selectedImage = hasImages && images[selectedIndex] ? images[selectedIndex] : null;

  const thumbnails = hasImages ? images : [];

  return (
    <View style={styles.container}>
      {loading ? (
        <View style={styles.placeholderContainer}>
          <ActivityIndicator size="large" color={theme.primary} />
          <Text style={styles.statusText}>Loading photos...</Text>
        </View>
      ) : error ? (
        <View style={styles.placeholderContainer}>
          <Ionicons name="warning-outline" size={32} color={theme.danger} />
          <Text style={styles.statusText}>{error}</Text>
        </View>
      ) : selectedImage ? (
        <Image source={{ uri: selectedImage }} style={styles.heroImage} contentFit="cover" transition={200} />
      ) : (
        <View style={styles.placeholderContainer}>
          <Ionicons name="images-outline" size={44} color={theme.mutedText} />
          <Text style={styles.placeholderText}>No venue photos yet</Text>
          <Text style={styles.placeholderSubtext}>Venue images will appear here once uploaded.</Text>
        </View>
      )}

      {thumbnails.length > 1 && (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.thumbRow}
          contentContainerStyle={styles.thumbContent}
        >
          {thumbnails.map((uri, index) => (
            <TouchableOpacity
              key={uri + index}
              style={[styles.thumbButton, selectedIndex === index && styles.thumbButtonActive]}
              onPress={() => setSelectedIndex(index)}
            >
              <Image
                source={{ uri }}
                style={styles.thumbImage}
                contentFit="cover"
              />
            </TouchableOpacity>
          ))}
        </ScrollView>
      )}
    </View>
  );
}

const getStyles = (theme: any, isDark: boolean) =>
  StyleSheet.create({
    container: {
      borderRadius: 18,
      overflow: 'hidden',
      backgroundColor: theme.card,
      borderWidth: 1,
      borderColor: theme.border,
      marginBottom: 16,
    },
    heroImage: {
      width: '100%',
      height: 260,
      backgroundColor: theme.softGreen,
    },
    placeholderContainer: {
      width: '100%',
      height: 260,
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      paddingHorizontal: 16,
      backgroundColor: theme.softGreen,
    },
    statusText: {
      color: theme.mutedText,
      fontSize: 14,
      textAlign: 'center',
    },
    placeholderText: {
      color: theme.text,
      fontSize: 16,
      fontWeight: '700',
    },
    placeholderSubtext: {
      color: theme.mutedText,
      fontSize: 13,
      textAlign: 'center',
    },
    thumbRow: {
      paddingVertical: 12,
      paddingLeft: 12,
      backgroundColor: theme.card,
    },
    thumbContent: {
      gap: 10,
      alignItems: 'center',
      paddingRight: 12,
    },
    thumbButton: {
      width: 72,
      height: 52,
      borderRadius: 12,
      overflow: 'hidden',
      borderWidth: 2,
      borderColor: 'transparent',
    },
    thumbButtonActive: {
      borderColor: theme.primary,
    },
    thumbImage: {
      width: '100%',
      height: '100%',
    },
  });
