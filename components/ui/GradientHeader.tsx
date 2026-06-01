import React from 'react';
import { StyleSheet, Text, View, Pressable, ViewStyle, Platform } from 'react-native';
import { useTheme } from '@/constants/theme';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

interface GradientHeaderProps {
  title: string;
  showBackButton?: boolean;
  onBackPress?: () => void;
  rightAction?: React.ReactNode;
  style?: ViewStyle;
}

export default function GradientHeader({
  title,
  showBackButton = true,
  onBackPress,
  rightAction,
  style,
}: GradientHeaderProps) {
  const { typography, gradients } = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const handleBack = () => {
    if (onBackPress) {
      onBackPress();
    } else if (router.canGoBack()) {
      router.back();
    }
  };

  return (
    <LinearGradient
      colors={gradients.primary as any}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={[
        styles.container,
        {
          paddingTop: insets.top + (Platform.OS === 'ios' ? 8 : 12),
          paddingBottom: 16,
        },
        style,
      ]}
    >
      <View style={styles.contentRow}>
        <View style={styles.leftCol}>
          {showBackButton ? (
            <Pressable
              onPress={handleBack}
              style={({ pressed }) => [
                styles.backButton,
                { opacity: pressed ? 0.7 : 1 },
              ]}
            >
              <Ionicons name="arrow-back" size={24} color="#FFFFFF" />
            </Pressable>
          ) : null}
        </View>

        <View style={styles.centerCol}>
          <Text
            style={[
              typography.headingMD,
              styles.titleText,
            ]}
            numberOfLines={1}
          >
            {title}
          </Text>
        </View>

        <View style={styles.rightCol}>
          {rightAction || null}
        </View>
      </View>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  container: {
    width: '100%',
    paddingHorizontal: 16,
    borderBottomLeftRadius: 20,
    borderBottomRightRadius: 20,
  },
  contentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    height: 40,
  },
  leftCol: {
    width: 44,
    alignItems: 'flex-start',
    justifyContent: 'center',
  },
  centerCol: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rightCol: {
    width: 44,
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
  backButton: {
    padding: 4,
    marginLeft: -4,
  },
  titleText: {
    color: '#FFFFFF',
    fontWeight: '700',
    textAlign: 'center',
  },
});
