import { getCurrentUser } from "@/services/auth";
import { getRoomMessages, sendRoomMessage, type RoomMessage } from "@/services/chat";
import { supabase } from "@/utils/supabase";
import { Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { Alert, FlatList, StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

export default function RoomChatScreen() {
  const router = useRouter();
  const { id, name } = useLocalSearchParams<{ id: string; name?: string }>();
  const [messages, setMessages] = useState<RoomMessage[]>([]);
  const [input, setInput] = useState("");
  const [myUserId, setMyUserId] = useState("");

  const loadMessages = useCallback(async () => {
    if (!id) return;
    try {
      const [{ data: user }, { data, error }] = await Promise.all([
        getCurrentUser().then((user) => ({ data: user })),
        getRoomMessages(id),
      ]);
      setMyUserId(user?.id ?? "");
      if (error) {
        throw error;
      }
      setMessages((data as RoomMessage[]) ?? []);
    } catch (err: any) {
      console.error("Failed to load room messages", err);
      Alert.alert("Failed to load chat", err?.message || String(err));
    }
  }, [id]);

  useEffect(() => {
    loadMessages();
  }, [loadMessages]);

  useEffect(() => {
    if (!id) return;

    const channel = supabase
      .channel(`room:${id}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "chat_messages",
          filter: `room_id=eq.${id}`,
        },
        (payload) => {
          const newMessage = payload.new as RoomMessage;
          setMessages((prev) => {
            if (prev.some((m) => m.id === newMessage.id)) return prev;
            return [...prev, newMessage];
          });
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [id]);

  const onSend = async () => {
    if (!id || !input.trim()) return;
    const content = input.trim();
    setInput("");
    try {
      const { error } = await sendRoomMessage(id, content);
      if (error) throw error;
    } catch (err: any) {
      console.error("Failed to send message", err);
      Alert.alert("Message not sent", err?.message || String(err));
    }
  };

  const insets = useSafeAreaInsets();

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()}>
          <Ionicons name="arrow-back" size={24} color="#0F172A" />
        </TouchableOpacity>
        <Text style={styles.title}>{name || "Team Chat"}</Text>
      </View>

      <FlatList
        data={messages}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.messages}
        renderItem={({ item }) => {
          const mine = item.sender_id === myUserId;
          return (
            <View style={[styles.bubble, mine ? styles.mine : styles.theirs]}>
              <Text style={[styles.messageText, mine && styles.mineText]}>{item.content}</Text>
            </View>
          );
        }}
      />

      <View style={[styles.inputBar, { paddingBottom: 12 + insets.bottom }]}>
        <TextInput
          placeholder="Type a message"
          value={input}
          onChangeText={setInput}
          style={styles.input}
        />
        <TouchableOpacity style={styles.sendButton} onPress={onSend}>
          <Ionicons name="send" size={18} color="#FFFFFF" />
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#F8FAFC" },
  header: {
    backgroundColor: "#FFFFFF",
    padding: 16,
    flexDirection: "row",
    alignItems: "center",
    borderBottomWidth: 1,
    borderBottomColor: "#E5E7EB",
  },
  title: { marginLeft: 12, fontSize: 18, fontWeight: "800", color: "#0F172A" },
  messages: { padding: 16, paddingBottom: 24 },
  bubble: { maxWidth: "78%", padding: 12, borderRadius: 16, marginBottom: 10 },
  mine: { alignSelf: "flex-end", backgroundColor: "#16A34A" },
  theirs: { alignSelf: "flex-start", backgroundColor: "#E5E7EB" },
  messageText: { color: "#0F172A", fontSize: 15 },
  mineText: { color: "#FFFFFF" },
  inputBar: {
    backgroundColor: "#FFFFFF",
    flexDirection: "row",
    alignItems: "center",
    padding: 12,
    borderTopWidth: 1,
    borderTopColor: "#E5E7EB",
  },
  input: {
    flex: 1,
    backgroundColor: "#F1F5F9",
    borderRadius: 18,
    paddingHorizontal: 14,
    paddingVertical: 10,
    marginRight: 10,
  },
  sendButton: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: "#16A34A",
    alignItems: "center",
    justifyContent: "center",
  },
});
