import React, { useEffect, useState, useCallback } from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  FlatList,
  ActivityIndicator,
  Alert,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { Image } from "expo-image";
import { getBlockedUsers, unblockUser } from "@/services/safety";
import { useTheme } from "@/constants/theme";

type BlockedUser = {
  id: string;
  blocked_id: string;
  created_at: string;
  profiles: {
    id: string;
    full_name: string;
    username: string;
    avatar_url: string;
  };
};

export default function BlockedUsersScreen() {
  const router = useRouter();
  const { theme, isDark } = useTheme();
  const styles = getStyles(theme, isDark);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [blockedList, setBlockedList] = useState<BlockedUser[]>([]);

  const fetchBlockedUsers = useCallback(async () => {
    try {
      const { data, error } = await getBlockedUsers();
      if (error) throw error;
      setBlockedList(data as any[] || []);
    } catch (err: any) {
      if (__DEV__) {
        console.error("[BlockedUsers] fetch error:", err);
      }
      Alert.alert("Error", err.message || "Failed to load blocked users");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchBlockedUsers();
  }, [fetchBlockedUsers]);

  const handleUnblock = async (blockedId: string) => {
    Alert.alert(
      "Unblock User",
      "Are you sure you want to unblock this user? They will be able to message you and see you in matchmaking again.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Unblock",
          style: "default",
          onPress: async () => {
            try {
              const { error } = await unblockUser(blockedId);
              if (error) throw error;
              
              // Remove from list
              setBlockedList((prev) => prev.filter((item) => item.blocked_id !== blockedId));
            } catch (err: any) {
              if (__DEV__) {
                console.error("[BlockedUsers] unblock error:", err);
              }
              Alert.alert("Error", err.message || "Failed to unblock user");
            }
          },
        },
      ]
    );
  };

  const renderItem = ({ item }: { item: BlockedUser }) => {
    const profile = item.profiles;
    return (
      <View style={styles.card}>
        <Image
          source={{ uri: profile.avatar_url || "https://i.pravatar.cc/150?img=12" }}
          style={styles.avatar}
        />
        <View style={styles.userInfo}>
          <Text style={styles.name}>{profile.full_name || "Unknown User"}</Text>
          <Text style={styles.username}>@{profile.username || "user"}</Text>
        </View>
        <TouchableOpacity
          style={styles.unblockBtn}
          onPress={() => handleUnblock(item.blocked_id)}
        >
          <Text style={styles.unblockBtnText}>Unblock</Text>
        </TouchableOpacity>
      </View>
    );
  };

  return (
    <View style={styles.screen}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={() => router.back()}>
          <Ionicons name="arrow-back" size={24} color={theme.text} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Blocked Users</Text>
        <View style={{ width: 40 }} />
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={theme.primary} />
        </View>
      ) : blockedList.length === 0 ? (
        <View style={styles.center}>
          <Ionicons name="shield-checkmark-outline" size={64} color={theme.border} />
          <Text style={styles.emptyTitle}>No Blocked Users</Text>
          <Text style={styles.emptySubtitle}>
            When you block someone, they will appear here.
          </Text>
        </View>
      ) : (
        <FlatList
          data={blockedList}
          keyExtractor={(item) => item.id}
          renderItem={renderItem}
          contentContainerStyle={styles.listContent}
          refreshing={refreshing}
          onRefresh={() => {
            setRefreshing(true);
            fetchBlockedUsers();
          }}
        />
      )}
    </View>
  );
}

const getStyles = (theme: any, isDark: boolean) => StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: theme.background,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: theme.card,
    paddingTop: 50,
    paddingBottom: 16,
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: theme.border,
  },
  backBtn: {
    padding: 8,
    marginLeft: -8,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: "800",
    color: theme.text,
  },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 20,
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: "800",
    color: theme.text,
    marginTop: 16,
  },
  emptySubtitle: {
    fontSize: 14,
    color: theme.mutedText,
    marginTop: 8,
    textAlign: "center",
  },
  listContent: {
    padding: 16,
    gap: 12,
  },
  card: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: theme.card,
    padding: 16,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: theme.border,
  },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: theme.chip,
  },
  userInfo: {
    flex: 1,
    marginLeft: 12,
  },
  name: {
    fontSize: 16,
    fontWeight: "700",
    color: theme.text,
  },
  username: {
    fontSize: 13,
    color: theme.mutedText,
    marginTop: 2,
  },
  unblockBtn: {
    backgroundColor: theme.chip,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 8,
  },
  unblockBtnText: {
    fontSize: 13,
    fontWeight: "700",
    color: theme.text,
  },
});
