import { getInboxUsers } from "@/services/chat";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { FlatList, Image, StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";

type InboxUser = {
  id: string;
  full_name: string | null;
  avatar_url: string | null;
  city: string | null;
};

export default function Chat() {
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [users, setUsers] = useState<InboxUser[]>([]);

  useEffect(() => {
    const loadUsers = async () => {
      const { data } = await getInboxUsers(search);
      setUsers((data as InboxUser[]) ?? []);
    };

    loadUsers();
  }, [search]);

  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.title}>Messages</Text>
        <Ionicons name="create-outline" size={24} color="#2563EB" />
      </View>

      {/* Search */}
      <View style={styles.searchBox}>
        <Ionicons name="search" size={18} color="#94A3B8" />
        <TextInput
          placeholder="Search players"
          style={styles.searchInput}
          value={search}
          onChangeText={setSearch}
        />
      </View>

      {/* Chat List */}
      <FlatList
        data={users}
        keyExtractor={(item) => item.id}
        showsVerticalScrollIndicator={false}
        renderItem={({ item }) => (
          <TouchableOpacity
            style={styles.chatItem}
            onPress={() =>
              router.push({
                pathname: "/chat/[id]",
                params: {
                  id: item.id,
                  name: item.full_name || "Player",
                  avatar: item.avatar_url || "",
                },
              })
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

              <View style={styles.row}>
                <Text style={styles.message} numberOfLines={1}>
                  {item.city || "Tap to start chatting"}
                </Text>
              </View>
            </View>
          </TouchableOpacity>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#F8FAFC" },
  header: {
    padding: 20,
    flexDirection: "row",
    justifyContent: "space-between",
    backgroundColor: "#FFFFFF",
  },
  title: { fontSize: 24, fontWeight: "800" },

  searchBox: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    margin: 16,
    padding: 12,
    borderRadius: 14,
  },
  searchInput: { marginLeft: 8, flex: 1 },

  chatItem: {
    flexDirection: "row",
    padding: 16,
    marginHorizontal: 16,
    marginBottom: 10,
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
  },

  avatarWrapper: { position: "relative", marginRight: 14 },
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
  time: { fontSize: 12, color: "#64748B" },
  message: { color: "#64748B", flex: 1, marginRight: 6 },

  unreadBadge: { display: "none" },
  unreadText: { display: "none" },
});
