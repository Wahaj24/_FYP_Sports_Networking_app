import { getCurrentUser } from "@/services/auth";
import { getDirectMessages, getUserById, sendDirectMessage } from "@/services/chat";
import { supabase } from "@/utils/supabase";
import { Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useMemo, useState, useRef } from "react";
import {
  Alert,
  FlatList,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  ActionSheetIOS,
  Platform,
  KeyboardAvoidingView,
  useWindowDimensions,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { isUserBlocked, blockUser, reportUser, reportMessage } from "@/services/safety";
import ReportModal from "@/components/ReportModal";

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
  const [isBlocked, setIsBlocked] = useState(false);
  const [messagesDisabled, setMessagesDisabled] = useState(false);
  const [reportModalVisible, setReportModalVisible] = useState(false);
  const [reportContext, setReportContext] = useState<{ type: "user" | "message", id: string } | null>(null);

  const listRef = useRef<FlatList<Message>>(null);
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const isWide = width >= 700;

  useEffect(() => {
    if (!id) {
      return;
    }

    const load = async () => {
      try {
        const user = await getCurrentUser();
        setMyUserId(user?.id ?? "");

        const [{ data: recipient }, { data, error }, { data: blocked }, { data: settings }] = await Promise.all([
          getUserById(id),
          getDirectMessages(id),
          isUserBlocked(id),
          supabase.from("user_settings").select("allow_messages").eq("user_id", id).single()
        ]);

        setIsBlocked(blocked ?? false);
        setMessagesDisabled(settings?.allow_messages === false);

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

  const handleBlockUser = () => {
    Alert.alert(
      "Block User?",
      "You will no longer see each other in matchmaking, chats, or invites.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Block",
          style: "destructive",
          onPress: async () => {
            const { error } = await blockUser(id as string);
            if (error) Alert.alert("Error", error.message);
            else {
              setIsBlocked(true);
              Alert.alert("Blocked", "User has been blocked.");
            }
          }
        }
      ]
    );
  };

  const handleHeaderMenu = () => {
    Alert.alert("Options", "", [
      { text: "Report User", onPress: () => { setReportContext({ type: "user", id }); setReportModalVisible(true); } },
      { text: "Block User", style: "destructive", onPress: handleBlockUser },
      { text: "Cancel", style: "cancel" }
    ]);
  };

  const handleMessageLongPress = (messageId: string) => {
    Alert.alert("Message Options", "", [
      { text: "Report Message", onPress: () => { setReportContext({ type: "message", id: messageId }); setReportModalVisible(true); } },
      { text: "Cancel", style: "cancel" }
    ]);
  };

  const handleReportSubmit = async (reason: any, description: string) => {
    if (!reportContext) return;
    let error;
    if (reportContext.type === "user") {
      const res = await reportUser(reportContext.id, reason, description);
      error = res.error;
    } else {
      const res = await reportMessage(reportContext.id, id, reason, description);
      error = res.error;
    }

    if (error) {
      Alert.alert("Error", error.message);
    } else {
      Alert.alert("Report Submitted", "Thank you for helping keep PlayPal safe.");
      setReportModalVisible(false);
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
    <KeyboardAvoidingView
      style={styles.container}
      behavior="padding"
    >
      <View style={[styles.shell, isWide && styles.wideShell]}>
        {/* Header */}
        <View style={styles.header}>
          <TouchableOpacity onPress={() => router.back()}>
            <Ionicons name="arrow-back" size={24} color="#000" />
          </TouchableOpacity>
          <Text style={styles.headerName}>{recipientName}</Text>
          <View style={{ flex: 1 }} />
          <TouchableOpacity onPress={handleHeaderMenu} style={{ padding: 4 }}>
            <Ionicons name="ellipsis-horizontal" size={24} color="#0F172A" />
          </TouchableOpacity>
        </View>

        {/* Messages */}
        <FlatList
          ref={listRef}
          data={messages}
          keyExtractor={(item) => item.id}
          contentContainerStyle={{ padding: 16, paddingBottom: 24 }}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: true })}
          onLayout={() => listRef.current?.scrollToEnd({ animated: false })}
          renderItem={({ item }) => (
            <TouchableOpacity
              activeOpacity={0.8}
              onLongPress={() => handleMessageLongPress(item.id)}
              style={[
                styles.messageBubble,
                isWide && styles.messageBubbleWide,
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
            </TouchableOpacity>
          )}
        />

        {/* Input */}
        {isBlocked ? (
          <View style={[styles.blockedBar, { paddingBottom: 16 + insets.bottom }]}>
            <Text style={styles.blockedText}>You cannot message this user.</Text>
          </View>
        ) : messagesDisabled ? (
          <View style={[styles.blockedBar, { paddingBottom: 16 + insets.bottom }]}>
            <Text style={styles.blockedText}>This user does not accept direct messages.</Text>
          </View>
        ) : (
          <View style={[styles.inputBar, { paddingBottom: 12 + insets.bottom }]}>
            <TextInput
              placeholder="Type a message"
              style={styles.input}
              value={input}
              onChangeText={setInput}
              multiline
            />
            <TouchableOpacity onPress={sendMessage}>
              <Ionicons name="send" size={22} color="#2563EB" />
            </TouchableOpacity>
          </View>
        )}

        <ReportModal
          visible={reportModalVisible}
          onClose={() => setReportModalVisible(false)}
          onSubmit={handleReportSubmit}
        />
      </View>
    </KeyboardAvoidingView>
  );
}

/* ================= STYLES ================= */

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#F1F5F9",
  },
  shell: {
    flex: 1,
    width: "100%",
    alignSelf: "center",
    backgroundColor: "#F1F5F9",
  },
  wideShell: {
    maxWidth: 860,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderColor: "#E5E7EB",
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
  messageBubbleWide: {
    maxWidth: "62%",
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

  blockedBar: {
    padding: 16,
    backgroundColor: "#F1F5F9",
    alignItems: "center",
    justifyContent: "center",
    borderTopWidth: 1,
    borderTopColor: "#E5E7EB",
  },

  blockedText: {
    color: "#64748B",
    fontSize: 14,
    fontWeight: "600",
  },
});
