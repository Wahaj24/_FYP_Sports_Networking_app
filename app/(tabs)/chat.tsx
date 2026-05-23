import { getCurrentUser } from "@/services/auth";
import { getInboxUsers, getMyChatRooms } from "@/services/chat";
import { supabase } from "@/utils/supabase";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { Alert, FlatList, Image, StyleSheet, Text, TextInput, TouchableOpacity, useWindowDimensions, View } from "react-native";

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

export default function Chat() {
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [users, setUsers] = useState<InboxUser[]>([]);
  const [rooms, setRooms] = useState<Room[]>([]);
  const [myUserId, setMyUserId] = useState("");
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
      console.error("Failed to load chat users/rooms", err);
      Alert.alert("Messages unavailable", "Could not load chats. Please try again.");
    }
  }, [debouncedSearch]);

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
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [loadChat, myUserId]);

  const formatTime = (date?: string) => {
    if (!date) return "";
    return new Date(date).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  };

  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.title}>Messages</Text>
        <View style={styles.headerSpacer} />
      </View>

      <View style={[styles.content, isWide && styles.wideContent]}>
      {/* Search */}
      <View style={styles.searchBox}>
        <Ionicons name="search" size={18} color="#94A3B8" />
        <TextInput
          placeholder="Search username, name, or city"
          style={styles.searchInput}
          value={search}
          onChangeText={setSearch}
        />
      </View>

      <TouchableOpacity style={styles.aiAssistantCard} onPress={() => router.push("/chat/ai" as any)}>
        <View style={styles.aiIcon}>
          <Ionicons name="sparkles" size={22} color="#FFFFFF" />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.aiTitle}>AI Sports Assistant</Text>
          <Text style={styles.aiSubtitle}>Ask for training, tactics, match prep, and fitness help</Text>
        </View>
        <Ionicons name="chevron-forward" size={20} color="#64748B" />
      </TouchableOpacity>

      {!debouncedSearch.trim() && rooms.length > 0 && (
        <View style={styles.roomsSection}>
          <Text style={styles.sectionLabel}>Recent chats</Text>
          {rooms.map((room) => (
            <TouchableOpacity
              key={room.id}
              style={styles.chatItem}
              onPress={() =>
                room.type === "direct" && room.other_user_id
                  ? router.push(
                      `/chat/${room.other_user_id}?name=${encodeURIComponent(
                        room.name || room.other_user?.full_name || room.other_user?.username || "Player"
                      )}&avatar=${encodeURIComponent(room.other_user?.avatar_url || "")}`
                    )
                  : router.push(
                      `/chat/room/${room.id}?name=${encodeURIComponent(
                        room.name || (room.type === "group" ? "Match Chat" : "Direct Chat")
                      )}`
                    )
              }
            >
              <View style={styles.roomIcon}>
                {room.other_user?.avatar_url ? (
                  <Image source={{ uri: room.other_user.avatar_url }} style={styles.avatar} />
                ) : (
                  <Ionicons name={room.type === "group" ? "people" : "person"} size={20} color="#16A34A" />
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
          ))}
        </View>
      )}

      {/* Player List */}
      <Text style={styles.sectionLabel}>
        {debouncedSearch.trim() ? "Search results" : "All registered players"}
      </Text>
      <FlatList
        data={users}
        keyExtractor={(item) => item.id}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        ListEmptyComponent={
          <View style={styles.emptyState}>
            <Ionicons name="people-outline" size={28} color="#94A3B8" />
            <Text style={styles.emptyTitle}>No players found</Text>
            <Text style={styles.emptyText}>Try another username or clear the search box.</Text>
          </View>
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
                source={{ uri: item.avatar_url || "https://randomuser.me/api/portraits/lego/1.jpg" }}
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

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#F8FAFC" },
  content: { flex: 1, width: "100%", alignSelf: "center" },
  wideContent: { maxWidth: 860 },
  header: {
    padding: 20,
    flexDirection: "row",
    justifyContent: "space-between",
    backgroundColor: "#FFFFFF",
  },
  title: { fontSize: 24, fontWeight: "800" },
  headerSpacer: { width: 24, height: 24 },

  searchBox: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    margin: 16,
    padding: 12,
    borderRadius: 14,
  },
  searchInput: { marginLeft: 8, flex: 1 },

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
    color: "#0F172A",
  },
  emptyText: {
    marginTop: 4,
    fontSize: 12,
    color: "#64748B",
    textAlign: "center",
  },

  aiAssistantCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    marginHorizontal: 16,
    marginBottom: 14,
    padding: 14,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#BBF7D0",
  },
  aiIcon: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: "#16A34A",
    alignItems: "center",
    justifyContent: "center",
    marginRight: 12,
  },
  aiTitle: { fontSize: 16, fontWeight: "800", color: "#0F172A" },
  aiSubtitle: { marginTop: 3, fontSize: 12, color: "#64748B", lineHeight: 16 },

  roomsSection: { marginBottom: 8 },
  sectionLabel: {
    marginHorizontal: 20,
    marginBottom: 8,
    color: "#64748B",
    fontSize: 12,
    fontWeight: "700",
    textTransform: "uppercase",
  },

  chatItem: {
    flexDirection: "row",
    padding: 16,
    marginHorizontal: 16,
    marginBottom: 10,
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
  },

  avatarWrapper: { position: "relative", marginRight: 14 },
  roomIcon: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: "#DCFCE7",
    alignItems: "center",
    justifyContent: "center",
    marginRight: 14,
  },
  avatar: { width: 52, height: 52, borderRadius: 26 },
  onlineDot: {
    width: 12,
    height: 12,
    backgroundColor: "#22C55E",
    borderRadius: 6,
    position: "absolute",
    bottom: 2,
    right: 2,
    borderWidth: 2,
    borderColor: "#FFFFFF",
  },

  row: { flexDirection: "row", justifyContent: "space-between" },
  name: { fontSize: 16, fontWeight: "700" },
  username: { marginTop: 2, fontSize: 12, color: "#64748B", fontWeight: "600" },
  time: { fontSize: 12, color: "#64748B" },
  message: { color: "#64748B", flex: 1, marginRight: 6 },

  unreadBadge: {
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: "#16A34A",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 6,
  },
  unreadText: { color: "#FFFFFF", fontSize: 11, fontWeight: "800" },
});
