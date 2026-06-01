import { useTheme, Colors } from "@/constants/theme";
import { getCurrentUser } from "@/services/auth";
import { getInboxUsers, getMyChatRooms } from "@/services/chat";
import { supabase } from "@/utils/supabase";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { FlatList, Image, RefreshControl, StyleSheet, Text, TextInput, TouchableOpacity, useWindowDimensions, View } from "react-native";
import { ChatListSkeleton } from "@/components/ui/LoadingState";
import { useToast } from "@/hooks/useToast";
import EmptyState from "@/components/ui/EmptyState";

type InboxUser = {
  id: string;
  full_name: string | null;
  username?: string | null;
  avatar_url: string | null;
  city: string | null;
  favorite_sport?: string | null;
};

type Room = {
  id: string;
  type: "direct" | "group";
  name: string | null;
  match_id: string | null;
  created_at: string;
  other_user_id?: string;
  other_user?: InboxUser | null;
  last_message?: {
    message: string;
    sender_id: string;
    created_at: string;
    is_read: boolean;
  } | null;
  unread_count?: number;
};

type ChatListHeaderProps = {
  search: string;
  setSearch: (value: string) => void;
  debouncedSearch: string;
  rooms: Room[];
  myUserId: string;
  styles: ReturnType<typeof getStyles>;
  theme: typeof Colors.light;
  onOpenAi: () => void;
  onOpenRoom: (room: Room) => void;
  formatTime: (date?: string) => string;
};

function ChatListHeader({
  search,
  setSearch,
  debouncedSearch,
  rooms,
  myUserId,
  styles,
  theme,
  onOpenAi,
  onOpenRoom,
  formatTime,
}: ChatListHeaderProps) {
  return (
    <View>
      <View style={styles.searchBox}>
        <Ionicons name="search" size={18} color={theme.mutedText} />
        <TextInput
          placeholder="Search username, name, or city"
          placeholderTextColor={theme.placeholder}
          style={[styles.searchInput, { color: theme.text }]}
          value={search}
          onChangeText={setSearch}
          autoCorrect={false}
          autoCapitalize="none"
          returnKeyType="search"
        />
      </View>

      <TouchableOpacity style={styles.aiAssistantCard} onPress={onOpenAi}>
        <View style={styles.aiIcon}>
          <Ionicons name="sparkles" size={22} color="#FFFFFF" />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.aiTitle}>AI Sports Assistant</Text>
          <Text style={styles.aiSubtitle}>Ask for training, tactics, match prep, and fitness help</Text>
        </View>
        <Ionicons name="chevron-forward" size={20} color={theme.mutedText} />
      </TouchableOpacity>

      {!debouncedSearch.trim() && (
        <View style={styles.roomsSection}>
          <Text style={styles.sectionLabel}>Recent Chats</Text>
          {rooms.length === 0 ? (
            <View style={styles.emptyRecentState}>
              <Text style={styles.emptyRecentText}>No recent chats yet.</Text>
            </View>
          ) : (
            rooms.map((room) => (
              <TouchableOpacity
                key={room.id}
                style={styles.chatItem}
                onPress={() => onOpenRoom(room)}
              >
                <View style={styles.roomIcon}>
                  {room.other_user?.avatar_url ? (
                    <Image source={{ uri: room.other_user.avatar_url }} style={styles.avatar} />
                  ) : (
                    <Ionicons name={room.type === "group" ? "people" : "person"} size={20} color={theme.primary} />
                  )}
                </View>
                <View style={{ flex: 1 }}>
                  <View style={styles.row}>
                    <Text style={styles.name}>{room.name || (room.type === "group" ? "Match Chat" : "Direct Chat")}</Text>
                    <Text style={styles.time}>{formatTime(room.last_message?.created_at)}</Text>
                  </View>
                  <View style={styles.row}>
                    <Text style={styles.message} numberOfLines={1}>
                      {room.last_message
                        ? `${room.last_message.sender_id === myUserId ? "You: " : ""}${room.last_message.message}`
                        : "Tap to continue conversation"}
                    </Text>
                    {(room.unread_count ?? 0) > 0 && (
                      <View style={styles.unreadBadge}>
                        <Text style={styles.unreadText}>{room.unread_count}</Text>
                      </View>
                    )}
                  </View>
                </View>
              </TouchableOpacity>
            ))
          )}
        </View>
      )}

      <Text style={styles.sectionLabel}>
        {debouncedSearch.trim() ? "Search results" : "All Registered Players"}
      </Text>
    </View>
  );
}

export default function Chat() {
  const router = useRouter();
  const { theme, isDark } = useTheme();
  const styles = getStyles(theme, isDark);
  const { showErrorToast } = useToast();
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [users, setUsers] = useState<InboxUser[]>([]);
  const [rooms, setRooms] = useState<Room[]>([]);
  const [myUserId, setMyUserId] = useState("");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const { width } = useWindowDimensions();
  const isWide = width >= 700;

  const loadChat = useCallback(async () => {
    try {
      const user = await getCurrentUser();
      setMyUserId(user?.id ?? "");

      const { data: userData } = await getInboxUsers(debouncedSearch);
      setUsers((userData as InboxUser[]) ?? []);

      try {
        const { data: roomData } = await getMyChatRooms();
        setRooms(((roomData as Room[]) ?? []).filter((room) => room.type === "direct"));
      } catch (roomError) {
        console.warn("Recent rooms unavailable", roomError);
        setRooms([]);
      }
    } catch (err: any) {
      if (__DEV__) {
        console.error("Failed to load chat users/rooms", err);
      }
      showErrorToast(err, "Could not load messages.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [debouncedSearch, showErrorToast]);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    void loadChat();
  }, [loadChat]);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search), 250);
    return () => clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    loadChat();
  }, [loadChat]);

  useEffect(() => {
    if (!myUserId) return;

    const channel = supabase
      .channel(`chat-inbox:${myUserId}:${Math.random().toString(36).slice(2, 9)}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "messages" }, loadChat)
      .on("postgres_changes", { event: "*", schema: "public", table: "conversations" }, loadChat)
      .on("postgres_changes", { event: "*", schema: "public", table: "chat_clears" }, loadChat)
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [loadChat, myUserId]);

  const formatTime = (date?: string) => {
    if (!date) return "";
    return new Date(date).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  };

  const openAiAssistant = useCallback(() => {
    router.push("/chat/ai" as any);
  }, [router]);

  const openRoom = useCallback((room: Room) => {
    if (room.type === "direct" && room.other_user_id) {
      router.push(
        `/chat/${room.other_user_id}?name=${encodeURIComponent(
          room.name || room.other_user?.full_name || room.other_user?.username || "Player"
        )}&avatar=${encodeURIComponent(room.other_user?.avatar_url || "")}`
      );
      return;
    }

    router.push(
      `/chat/room/${room.id}?name=${encodeURIComponent(
        room.name || (room.type === "group" ? "Match Chat" : "Direct Chat")
      )}`
    );
  }, [router]);

  // Deduplicate: filter registered players so they don't repeat if already present in Recent Chats
  const recentChatUserIds = new Set(rooms.map((room) => room.other_user_id).filter(Boolean));
  const filteredUsers = users.filter((user) => !recentChatUserIds.has(user.id));

  if (loading) {
    return (
      <View style={styles.container}>
        {/* Header */}
        <View style={styles.header}>
          <Text style={styles.title}>Messages</Text>
          <View style={styles.headerSpacer} />
        </View>
        <ChatListSkeleton />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.title}>Messages</Text>
        <View style={styles.headerSpacer} />
      </View>

      <View style={[styles.content, isWide && styles.wideContent]}>
        <FlatList
          data={filteredUsers}
          keyExtractor={(item) => item.id}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
          ListHeaderComponent={
            <ChatListHeader
              search={search}
              setSearch={setSearch}
              debouncedSearch={debouncedSearch}
              rooms={rooms}
              myUserId={myUserId}
              styles={styles}
              theme={theme}
              onOpenAi={openAiAssistant}
              onOpenRoom={openRoom}
              formatTime={formatTime}
            />
          }
          contentContainerStyle={{ paddingBottom: 130 }}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="none"
          ListEmptyComponent={
            <EmptyState
              iconName="people-outline"
              title="No Players Found"
              description={debouncedSearch.trim() ? "Try searching for a different username or clear the filters." : "Start connecting with other sports enthusiasts nearby!"}
            />
          }
          renderItem={({ item }) => (
            <TouchableOpacity
              style={styles.chatItem}
              onPress={() =>
                router.push(
                  `/chat/${item.id}?name=${encodeURIComponent(item.full_name || "Player")}&avatar=${encodeURIComponent(
                    item.avatar_url || ""
                  )}`
                )
              }
            >
              <View style={styles.avatarWrapper}>
                <Image
                  source={{ uri: item.avatar_url || "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=120&h=120&q=80" }}
                  style={styles.avatar}
                />
                <View style={styles.onlineDot} />
              </View>

              <View style={{ flex: 1 }}>
                <View style={styles.row}>
                  <Text style={styles.name}>{item.full_name || "Player"}</Text>
                  <Text style={styles.time}>Now</Text>
                </View>

                {item.username ? <Text style={styles.username}>@{item.username}</Text> : null}

                <View style={styles.row}>
                  <Text style={styles.message} numberOfLines={1}>
                    {[item.favorite_sport, item.city].filter(Boolean).join(" • ") || "Tap to start chatting"}
                  </Text>
                </View>
              </View>
            </TouchableOpacity>
          )}
        />
      </View>
    </View>
  );
}

const getStyles = (theme: typeof Colors.light, isDark: boolean) => StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.background },
  content: { flex: 1, width: "100%", alignSelf: "center" },
  wideContent: { maxWidth: 860 },
  header: {
    padding: 20,
    flexDirection: "row",
    justifyContent: "space-between",
    backgroundColor: theme.card,
  },
  title: { fontSize: 24, fontWeight: "800", color: theme.text },
  headerSpacer: { width: 24, height: 24 },

  searchBox: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: theme.card,
    marginHorizontal: 16,
    marginTop: 16,
    marginBottom: 14,
    padding: 12,
    borderRadius: 14,
    borderWidth: isDark ? 1 : 0,
    borderColor: theme.border,
  },
  searchInput: { marginLeft: 8, flex: 1, color: theme.text },

  emptyState: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 30,
    marginHorizontal: 16,
  },
  emptyTitle: {
    marginTop: 8,
    fontSize: 16,
    fontWeight: "800",
    color: theme.text,
  },
  emptyText: {
    marginTop: 4,
    fontSize: 12,
    color: theme.mutedText,
    textAlign: "center",
  },

  aiAssistantCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: theme.card,
    marginHorizontal: 16,
    marginBottom: 14,
    padding: 14,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: isDark ? "rgba(34, 197, 94, 0.2)" : theme.border,
  },
  aiIcon: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: theme.primary,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 12,
  },
  aiTitle: { fontSize: 16, fontWeight: "800", color: theme.text },
  aiSubtitle: { marginTop: 3, fontSize: 12, color: theme.mutedText, lineHeight: 16 },

  roomsSection: { marginBottom: 4 },
  sectionLabel: {
    marginHorizontal: 20,
    marginTop: 18,
    marginBottom: 10,
    color: theme.mutedText,
    fontSize: 12,
    fontWeight: "700",
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },

  chatItem: {
    flexDirection: "row",
    padding: 16,
    marginHorizontal: 16,
    marginBottom: 10,
    backgroundColor: theme.card,
    borderRadius: 16,
    borderWidth: isDark ? 1 : 0,
    borderColor: theme.border,
  },

  avatarWrapper: { position: "relative", marginRight: 14 },
  roomIcon: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: theme.softGreen,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 14,
  },
  avatar: { width: 52, height: 52, borderRadius: 26 },
  onlineDot: {
    width: 12,
    height: 12,
    backgroundColor: theme.success,
    borderRadius: 6,
    position: "absolute",
    bottom: 2,
    right: 2,
    borderWidth: 2,
    borderColor: theme.card,
  },

  row: { flexDirection: "row", justifyContent: "space-between" },
  name: { fontSize: 16, fontWeight: "700", color: theme.text },
  username: { marginTop: 2, fontSize: 12, color: theme.mutedText, fontWeight: "600" },
  time: { fontSize: 12, color: theme.mutedText },
  message: { color: theme.mutedText, flex: 1, marginRight: 6 },

  unreadBadge: {
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: theme.primary,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 6,
  },
  unreadText: { color: "#FFFFFF", fontSize: 11, fontWeight: "800" },

  emptyRecentState: {
    padding: 20,
    backgroundColor: theme.card,
    borderRadius: 16,
    marginHorizontal: 16,
    marginBottom: 10,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: isDark ? 1 : 0,
    borderColor: theme.border,
  },
  emptyRecentText: {
    color: theme.mutedText,
    fontSize: 13,
    fontWeight: "500",
  },
});
