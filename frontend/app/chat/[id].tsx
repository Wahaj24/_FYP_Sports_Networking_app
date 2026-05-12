import { getCurrentUser } from "@/services/auth";
import {
  getDirectMessages,
  sendDirectMessage,
  getUserById,
  type BackendMessage,
} from "@/services/chat";
import { supabase } from "@/utils/supabase";
import { Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { Alert, FlatList, StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";

export default function DirectChatScreen() {
  const router = useRouter();
  const { id, name } = useLocalSearchParams<{ id: string; name?: string }>();
  const [recipientName, setRecipientName] = useState(name || "Player");
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState<BackendMessage[]>([]);
  const [myUserId, setMyUserId] = useState("");
  const [errorText, setErrorText] = useState("");
  const [isSending, setIsSending] = useState(false);

  const upsertIncomingMessage = (message: BackendMessage) => {
    setMessages((prev) => {
      const withoutOptimisticCopy = prev.filter(
        (existing) =>
          !(
            existing.id.startsWith("temp-") &&
            existing.sender_id === message.sender_id &&
            existing.message === message.message
          )
      );

      if (withoutOptimisticCopy.some((existing) => existing.id === message.id)) {
        return withoutOptimisticCopy;
      }

      return [...withoutOptimisticCopy, message];
    });
  };

  const load = useCallback(async () => {
    if (!id) return;
    try {
      const user = await getCurrentUser();
      setMyUserId(user?.id ?? "");
      if (!user?.id) {
        throw new Error("You must be logged in");
      }

      const [{ data: recipient }, { data, error }] = await Promise.all([
        getUserById(id),
        getDirectMessages(id),
      ]);

      if (recipient?.full_name) setRecipientName(recipient.full_name);
      if (error) throw error;
      setMessages((data as BackendMessage[]) ?? []);
      setErrorText("");
    } catch (err: any) {
      console.error("Failed to load direct chat", err);
      setErrorText(err?.message || String(err));
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (!id || !myUserId) return;

    const channel = supabase
      .channel(`direct-chat:${myUserId}:${id}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "direct_messages",
        },
        (payload) => {
          const row = payload.new as any;
          if (
            !(
              (row.sender_id === myUserId && row.receiver_id === id) ||
              (row.sender_id === id && row.receiver_id === myUserId)
            )
          ) {
            return;
          }

          const message: BackendMessage = {
            id: row.id,
            conversation_id: [row.sender_id, row.receiver_id].sort().join(":"),
            sender_id: row.sender_id,
            receiver_id: row.receiver_id,
            message: row.content || "",
            is_read: false,
            created_at: row.created_at,
          };

          upsertIncomingMessage(message);
        }
      )
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "messages",
        },
        (payload) => {
          const message = payload.new as BackendMessage;
          if (
            !(
              (message.sender_id === myUserId && message.receiver_id === id) ||
              (message.sender_id === id && message.receiver_id === myUserId)
            )
          ) {
            return;
          }

          upsertIncomingMessage(message);
        }
      )
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "messages",
        },
        (payload) => {
          const updated = payload.new as BackendMessage;
          if (
            !(
              (updated.sender_id === myUserId && updated.receiver_id === id) ||
              (updated.sender_id === id && updated.receiver_id === myUserId)
            )
          ) {
            return;
          }

          setMessages((prev) =>
            prev.map((message) => (message.id === updated.id ? updated : message))
          );
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [id, myUserId]);

  const handleInputChange = (value: string) => {
    setInput(value);
  };

  const ensureCurrentUser = async () => {
    if (!id) {
      throw new Error("Chat recipient is missing");
    }

    const user = await getCurrentUser();
    if (!user?.id) {
      throw new Error("You must be logged in to send messages");
    }

    setMyUserId(user.id);
    return user.id;
  };

  const sendMessage = async () => {
    if (!input.trim() || !id || isSending) return;
    const messageText = input.trim();
    setInput("");
    setIsSending(true);
    setErrorText("");

    try {
      const userId = await ensureCurrentUser();
      const optimisticId = `temp-${Date.now()}`;

      const optimisticMessage: BackendMessage = {
        id: optimisticId,
        conversation_id: [userId, id].sort().join(":"),
        sender_id: userId,
        receiver_id: id,
        message: messageText,
        is_read: false,
        created_at: new Date().toISOString(),
      };

      setMessages((current) => [...current, optimisticMessage]);

      const { data, error } = await sendDirectMessage(id, messageText);
      if (error) throw error;

      if (data) {
        setMessages((current) =>
          current.map((message) =>
            message.id === optimisticId ? (data as BackendMessage) : message
          )
        );
      }
    } catch (err: any) {
      console.error("Failed to send message", err);
      setInput(messageText);
      setErrorText(err?.message || String(err));
      Alert.alert("Message not sent", err?.message || String(err));
    } finally {
      setIsSending(false);
    }
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()}>
          <Ionicons name="arrow-back" size={24} color="#0F172A" />
        </TouchableOpacity>
        <Text style={styles.headerName}>{recipientName}</Text>
      </View>

      <FlatList
        data={messages}
        keyExtractor={(item) => item.id}
        contentContainerStyle={{ padding: 16 }}
        showsVerticalScrollIndicator={false}
        renderItem={({ item }) => {
          const mine = item.sender_id === myUserId;
          return (
            <View style={[styles.messageBubble, mine ? styles.myMessage : styles.otherMessage]}>
              <Text style={[styles.messageText, mine && styles.myMessageText]}>{item.message}</Text>
            </View>
          );
        }}
      />

      {errorText ? <Text style={styles.errorText}>{errorText}</Text> : null}

      <View style={styles.inputBar}>
        <TextInput
          placeholder="Type a message"
          style={styles.input}
          value={input}
          onChangeText={handleInputChange}
        />
        <TouchableOpacity
          style={[styles.sendButton, isSending && styles.sendButtonDisabled]}
          disabled={isSending}
          onPress={sendMessage}
        >
          <Ionicons name="send" size={18} color="#FFFFFF" />
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#F1F5F9" },
  header: {
    flexDirection: "row",
    alignItems: "center",
    padding: 16,
    backgroundColor: "#FFFFFF",
    borderBottomWidth: 1,
    borderBottomColor: "#E5E7EB",
  },
  headerName: { marginLeft: 12, fontSize: 17, fontWeight: "700", color: "#0F172A" },
  messageBubble: { padding: 12, borderRadius: 16, marginBottom: 10, maxWidth: "75%" },
  myMessage: { backgroundColor: "#16A34A", alignSelf: "flex-end" },
  otherMessage: { backgroundColor: "#E5E7EB", alignSelf: "flex-start" },
  messageText: { fontSize: 15, color: "#0F172A" },
  myMessageText: { color: "#FFFFFF" },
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
  sendButton: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: "#16A34A",
    alignItems: "center",
    justifyContent: "center",
  },
  sendButtonDisabled: { opacity: 0.5 },
  errorText: {
    backgroundColor: "#FEF2F2",
    color: "#B91C1C",
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 12,
  },
});
