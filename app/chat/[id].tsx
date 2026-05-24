import { getCurrentUser } from "@/services/auth";
import {
  getDirectMessages,
  sendDirectMessage,
  getUserById,
  markConversationRead,
  markMessageDelivered,
  type BackendMessage,
} from "@/services/chat";
import { supabase } from "@/utils/supabase";
import { Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  useWindowDimensions,
  View,
  Keyboard,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTheme, Colors } from "@/constants/theme";

export default function DirectChatScreen() {
  const router = useRouter();
  const { id, name } = useLocalSearchParams<{ id: string; name?: string }>();
  const { theme, isDark } = useTheme();
  const styles = getStyles(theme, isDark);
  const [recipientName, setRecipientName] = useState(name || "Player");
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState<BackendMessage[]>([]);
  const [myUserId, setMyUserId] = useState("");
  const [errorText, setErrorText] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [keyboardVisible, setKeyboardVisible] = useState(false);
  const listRef = useRef<FlatList<BackendMessage>>(null);
  const { width } = useWindowDimensions();
  const isWide = width >= 700;

  useEffect(() => {
    const showSub = Keyboard.addListener(
      Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow",
      () => {
        setKeyboardVisible(true);
        setTimeout(() => {
          listRef.current?.scrollToEnd({ animated: true });
        }, 150);
      }
    );
    const hideSub = Keyboard.addListener(
      Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide",
      () => setKeyboardVisible(false)
    );
    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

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

      if (user.id === id) {
        setErrorText("You cannot chat with yourself.");
        Alert.alert("Invalid Chat", "You cannot chat with yourself.");
        router.back();
        return;
      }

      const [{ data: recipient }, { data, error }] = await Promise.all([
        getUserById(id),
        getDirectMessages(id),
      ]);

      if (recipient?.full_name) setRecipientName(recipient.full_name);
      if (error) throw error;
      const msgs = (data as BackendMessage[]) ?? [];
      setMessages(msgs);
      setErrorText("");

      // Mark messages as read when opening chat
      const unreadFromOther = msgs.filter(m => m.receiver_id === user.id && !m.is_read);
      if (unreadFromOther.length > 0) {
        const { data: conversation } = await supabase
          .from("conversations")
          .select("id")
          .or(`and(user1_id.eq.${user.id},user2_id.eq.${id}),and(user1_id.eq.${id},user2_id.eq.${user.id})`)
          .single();

        if (conversation) {
          await markConversationRead(conversation.id, user.id);
        }
      }
    } catch (err: any) {
      console.error("Failed to load direct chat", err);
      setErrorText(err?.message || "Could not load messages. Please try again.");
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (!id || !myUserId) return;

    const channel = supabase
      .channel(`direct-chat:${myUserId}:${id}:${Math.random().toString(36).slice(2, 9)}`)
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

          // If I am the receiver, mark as delivered immediately
          if (message.receiver_id === myUserId) {
            markMessageDelivered(message.id);
            // Also mark as read since I am on the screen
            supabase.from("messages").update({
              is_read: true,
              read_at: new Date().toISOString(),
              is_delivered: true,
              delivered_at: new Date().toISOString()
            }).eq("id", message.id).then();

            // Update local copy for immediate UI feedback
            message.is_read = true;
            message.is_delivered = true;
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
            prev.map((message) => (message.id === updated.id ? { ...message, ...updated } : message))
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
    let optimisticId = "";
    setInput("");
    setIsSending(true);
    setErrorText("");

    try {
      const userId = await ensureCurrentUser();
      optimisticId = `temp-${Date.now()}`;

      const optimisticMessage: BackendMessage = {
        id: optimisticId,
        conversation_id: [userId, id].sort().join(":"),
        sender_id: userId,
        receiver_id: id,
        message: messageText,
        is_read: false,
        is_delivered: false,
        delivered_at: null,
        read_at: null,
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
      if (optimisticId) {
        setMessages((current) => current.filter((message) => message.id !== optimisticId));
      }
      setInput(messageText);
      setErrorText("Message not sent. Please try again.");
      Alert.alert("Message not sent", "Please try again.");
    } finally {
      setIsSending(false);
    }
  };

  const insets = useSafeAreaInsets();

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
      keyboardVerticalOffset={Platform.OS === "ios" ? 90 : 0}
    >
      <View style={[styles.shell, isWide && styles.wideShell]}>
        <View style={styles.header}>
          <TouchableOpacity onPress={() => router.back()}>
            <Ionicons name="arrow-back" size={24} color={theme.text} />
          </TouchableOpacity>
          <Text style={[styles.headerName, { color: theme.text }]} numberOfLines={1}>{recipientName}</Text>
        </View>

        <FlatList
          ref={listRef}
          style={{ flex: 1 }}
          data={messages}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.messagesContent}
          keyboardShouldPersistTaps="handled"
          onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: true })}
          onLayout={() => listRef.current?.scrollToEnd({ animated: false })}
          showsVerticalScrollIndicator={false}
          renderItem={({ item }) => {
            const mine = item.sender_id === myUserId;
            const isTemp = item.id.startsWith("temp-");

            return (
              <View style={[styles.messageBubble, isWide && styles.messageBubbleWide, mine ? styles.myMessage : styles.otherMessage]}>
                <Text style={[styles.messageText, mine && styles.myMessageText]}>{item.message}</Text>

                {mine && (
                  <View style={styles.statusContainer}>
                    {isTemp ? (
                      <>
                        <Text style={styles.sendingText}>Sending</Text>
                        <Ionicons name="time-outline" size={12} color="#D1FAE5" />
                      </>
                    ) : item.is_read ? (
                      <Ionicons name="checkmark-done" size={14} color="#34B7F1" />
                    ) : item.is_delivered ? (
                      <Ionicons name="checkmark-done" size={14} color="#D1FAE5" />
                    ) : (
                      <Ionicons name="checkmark" size={14} color="#D1FAE5" />
                    )}
                  </View>
                )}
              </View>
            );
          }}
        />

        {errorText ? <Text style={styles.errorText}>{errorText}</Text> : null}

        <View style={[styles.inputBar, { paddingBottom: keyboardVisible ? 10 : (10 + insets.bottom) }]}>
          <TextInput
            placeholder="Type a message"
            placeholderTextColor={theme.placeholder}
            style={[styles.input, { color: theme.text }]}
            value={input}
            onChangeText={handleInputChange}
            multiline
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
    </KeyboardAvoidingView>
  );
}

const getStyles = (theme: typeof Colors.light, isDark: boolean) => StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.background },
  shell: { flex: 1, width: "100%", alignSelf: "center", backgroundColor: theme.background },
  wideShell: { maxWidth: 860, borderLeftWidth: 1, borderRightWidth: 1, borderColor: theme.border },
  header: {
    flexDirection: "row",
    alignItems: "center",
    padding: 16,
    backgroundColor: theme.card,
    borderBottomWidth: 1,
    borderBottomColor: theme.border,
  },
  headerName: { flex: 1, marginLeft: 12, fontSize: 17, fontWeight: "700", color: theme.text },
  messagesContent: { padding: 16, paddingBottom: 40 },
  messageBubble: { padding: 12, borderRadius: 16, marginBottom: 10, maxWidth: "75%" },
  messageBubbleWide: { maxWidth: "62%" },
  myMessage: {
    backgroundColor: theme.primary,
    alignSelf: "flex-end",
    borderBottomRightRadius: 4,
  },
  otherMessage: {
    backgroundColor: theme.card,
    alignSelf: "flex-start",
    borderBottomLeftRadius: 4,
    borderWidth: 1,
    borderColor: theme.border,
  },
  messageText: { fontSize: 15, color: theme.text },
  myMessageText: { color: isDark ? theme.background : "#FFFFFF" },
  statusContainer: {
    flexDirection: "row",
    justifyContent: "flex-end",
    marginTop: 2,
    alignItems: "center",
    gap: 4,
  },
  sendingText: { color: "#D1FAE5", fontSize: 10, fontWeight: "700" },
  inputBar: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: theme.card,
    borderTopWidth: 1,
    borderTopColor: theme.border,
  },
  input: {
    flex: 1,
    backgroundColor: theme.background,
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 8,
    marginRight: 10,
    fontSize: 15,
    borderWidth: 1,
    borderColor: theme.border,
  },
  sendButton: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: theme.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  sendButtonDisabled: { opacity: 0.5 },
  errorText: {
    backgroundColor: isDark ? "rgba(239, 68, 68, 0.1)" : "#FEF2F2",
    color: theme.danger,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 12,
  },
});
