import { getCurrentUser } from "@/services/auth";
import { getDirectMessages, getUserById, sendDirectMessage } from "@/services/chat";
import { Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import {
    Alert,
    FlatList,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    View,
} from "react-native";

type Message = {
  id: string;
  sender_id: string;
  receiver_id: string;
  content: string;
  created_at: string;
};

export default function DirectChatScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [recipientName, setRecipientName] = useState("Player");
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState<Message[]>([]);
  const [myUserId, setMyUserId] = useState("");

  useEffect(() => {
    if (!id) {
      return;
    }

    const load = async () => {
      try {
        const user = await getCurrentUser();
        setMyUserId(user?.id ?? "");

        const [{ data: recipient }, { data, error }] = await Promise.all([
          getUserById(id),
          getDirectMessages(id),
        ]);

        if (recipient?.full_name) {
          setRecipientName(recipient.full_name);
        }

        if (error) {
          Alert.alert("Failed to load messages", (error as any).message || String(error));
          return;
        }

        setMessages((data as Message[]) ?? []);
      } catch (err: any) {
        console.error("Failed to load direct messages", err);
        Alert.alert("Failed to load messages", err?.message || String(err));
      }
    };

    load();
  }, [id]);

  const normalizedId = useMemo(() => id ?? "", [id]);

  const sendMessage = async () => {
    if (!input.trim() || !normalizedId) return;

    const messageText = input.trim();
    setInput("");

    try {
      const { error } = await sendDirectMessage(normalizedId, messageText) as any;
      if (error) throw error;
      const { data } = await getDirectMessages(normalizedId) as any;
      setMessages((data as Message[]) ?? []);
    } catch (err: any) {
      console.error("Failed to send direct message", err);
      Alert.alert("Message not sent", err?.message || String(err));
    }
  };

  if (!id) {
    return (
      <View style={styles.container}>
        <Text>Chat not found</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()}>
          <Ionicons name="arrow-back" size={24} color="#000" />
        </TouchableOpacity>
        <Text style={styles.headerName}>{recipientName}</Text>
      </View>

      {/* Messages */}
      <FlatList
        data={messages}
        keyExtractor={(item) => item.id}
        contentContainerStyle={{ padding: 16 }}
        showsVerticalScrollIndicator={false}
        renderItem={({ item }) => (
          <View
            style={[
              styles.messageBubble,
              item.sender_id === myUserId
                ? styles.myMessage
                : styles.otherMessage,
            ]}
          >
            <Text
              style={[
                styles.messageText,
                item.sender_id === myUserId && { color: "#FFFFFF" },
              ]}
            >
              {item.content}
            </Text>
          </View>
        )}
      />

      {/* Input */}
      <View style={styles.inputBar}>
        <TextInput
          placeholder="Type a message"
          style={styles.input}
          value={input}
          onChangeText={setInput}
        />
        <TouchableOpacity onPress={sendMessage}>
          <Ionicons name="send" size={22} color="#2563EB" />
        </TouchableOpacity>
      </View>
    </View>
  );
}

/* ================= STYLES ================= */

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#F1F5F9",
  },

  header: {
    flexDirection: "row",
    alignItems: "center",
    padding: 16,
    backgroundColor: "#FFFFFF",
    borderBottomWidth: 1,
    borderBottomColor: "#E5E7EB",
  },

  headerName: {
    marginLeft: 12,
    fontSize: 17,
    fontWeight: "700",
    color: "#0F172A",
  },

  messageBubble: {
    padding: 12,
    borderRadius: 16,
    marginBottom: 10,
    maxWidth: "75%",
  },

  myMessage: {
    backgroundColor: "#2563EB",
    alignSelf: "flex-end",
  },

  otherMessage: {
    backgroundColor: "#E5E7EB",
    alignSelf: "flex-start",
  },

  messageText: {
    fontSize: 15,
    color: "#0F172A",
  },

  inputBar: {
    flexDirection: "row",
    alignItems: "center",
    padding: 12,
    backgroundColor: "#FFFFFF",
    borderTopWidth: 1,
    borderTopColor: "#E5E7EB",
  },

  input: {
    flex: 1,
    backgroundColor: "#F1F5F9",
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 8,
    marginRight: 10,
    fontSize: 15,
  },
});
