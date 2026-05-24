import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, FlatList, ActivityIndicator, TouchableOpacity, Alert } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { supabase } from '@/utils/supabase';
import { getMyCoachBookings, cancelCoachBooking } from '@/services/coaches';
import { useTheme } from '@/constants/theme';

export default function MyCoachBookingsScreen() {
  const router = useRouter();
  const { theme, isDark } = useTheme();
  const styles = getStyles(theme, isDark);
  const [bookings, setBookings] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [processing, setProcessing] = useState<string | null>(null);

  useEffect(() => {
    fetchBookings();
  }, []);

  const fetchBookings = async () => {
    setLoading(true);
    const { data: { user } } = await supabase.auth.getUser();
    if (user) {
      const { data, error } = await getMyCoachBookings(user.id);
      if (!error) {
        setBookings(data || []);
      }
    }
    setLoading(false);
  };

  const handleCancel = async (bookingId: string) => {
    Alert.alert('Cancel Booking', 'Are you sure you want to cancel this session?', [
      { text: 'No', style: 'cancel' },
      { 
        text: 'Yes, Cancel', 
        style: 'destructive',
        onPress: async () => {
          setProcessing(bookingId);
          const { error } = await cancelCoachBooking(bookingId);
          setProcessing(null);
          if (error) {
            Alert.alert('Failed', error.message);
          } else {
            fetchBookings();
          }
        }
      }
    ]);
  };

  const renderItem = ({ item }: { item: any }) => {
    const isCancelled = item.booking_status === 'cancelled';
    
    return (
      <View style={[styles.card, isCancelled && styles.cardCancelled]}>
        <View style={styles.cardHeader}>
          <Text style={styles.coachName}>{item.coach.full_name}</Text>
          <View style={[styles.statusBadge, isCancelled ? styles.statusCancelled : styles.statusConfirmed]}>
            <Text style={[styles.statusText, isCancelled ? styles.textCancelled : styles.textConfirmed]}>
              {item.booking_status.toUpperCase()}
            </Text>
          </View>
        </View>
        
        <View style={styles.detailRow}>
          <Ionicons name="calendar-outline" size={16} color={theme.mutedText} />
          <Text style={styles.detailText}>{new Date(item.booking_date).toLocaleDateString()}</Text>
        </View>
        <View style={styles.detailRow}>
          <Ionicons name="time-outline" size={16} color={theme.mutedText} />
          <Text style={styles.detailText}>{item.start_time.substring(0, 5)} - {item.end_time.substring(0, 5)}</Text>
        </View>

        {!isCancelled && (
          <TouchableOpacity 
            style={styles.cancelBtn} 
            onPress={() => handleCancel(item.id)}
            disabled={processing === item.id}
          >
            {processing === item.id ? (
              <ActivityIndicator size="small" color={theme.danger} />
            ) : (
              <Text style={styles.cancelBtnText}>Cancel Session</Text>
            )}
          </TouchableOpacity>
        )}
      </View>
    );
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
          <Ionicons name="arrow-back" size={24} color={theme.text} />
        </TouchableOpacity>
        <Text style={styles.title}>My Bookings</Text>
        <View style={{ width: 24 }} />
      </View>

      {loading ? (
        <ActivityIndicator size="large" color={theme.primary} style={styles.loader} />
      ) : (
        <FlatList
          data={bookings}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContainer}
          renderItem={renderItem}
          ListEmptyComponent={
            <View style={styles.emptyContainer}>
              <Ionicons name="calendar-outline" size={48} color={theme.border} />
              <Text style={styles.emptyText}>You have no coaching sessions.</Text>
            </View>
          }
        />
      )}
    </View>
  );
}

const getStyles = (theme: any, isDark: boolean) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.background,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 60,
    paddingBottom: 16,
    backgroundColor: theme.card,
    borderBottomWidth: 1,
    borderBottomColor: theme.border,
  },
  backButton: {
    padding: 4,
  },
  title: {
    fontSize: 20,
    fontWeight: '800',
    color: theme.text,
  },
  listContainer: {
    padding: 20,
  },
  loader: {
    marginTop: 40,
  },
  emptyContainer: {
    alignItems: 'center',
    marginTop: 80,
  },
  emptyText: {
    marginTop: 16,
    fontSize: 16,
    color: theme.mutedText,
  },
  card: {
    backgroundColor: theme.card,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: theme.border,
    marginBottom: 12,
  },
  cardCancelled: {
    opacity: 0.7,
    backgroundColor: theme.chip,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  coachName: {
    fontSize: 18,
    fontWeight: '700',
    color: theme.text,
  },
  statusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  statusConfirmed: {
    backgroundColor: isDark ? 'rgba(16, 185, 129, 0.15)' : '#ECFDF5',
  },
  statusCancelled: {
    backgroundColor: isDark ? 'rgba(239, 68, 68, 0.15)' : '#FEF2F2',
  },
  statusText: {
    fontSize: 10,
    fontWeight: '700',
  },
  textConfirmed: {
    color: isDark ? theme.success : '#16A34A',
    fontSize: 10,
    fontWeight: '700',
  },
  textCancelled: {
    color: theme.danger,
    fontSize: 10,
    fontWeight: '700',
  },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
  },
  detailText: {
    marginLeft: 8,
    fontSize: 14,
    color: theme.text,
  },
  cancelBtn: {
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: theme.border,
    alignItems: 'center',
  },
  cancelBtnText: {
    color: theme.danger,
    fontSize: 14,
    fontWeight: '600',
  },
});
