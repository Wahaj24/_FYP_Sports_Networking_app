import { getAiStatus, sendAiChat, type AiChatMessage, type AiStatus } from "@/services/ai";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";

const starterPrompts = [
  "Football fitness plan",
  "Improve cricket batting",
  "Warmup before match",
  "Balance two teams",
];

const welcomeMessage: AiChatMessage = {
  id: "welcome",
  role: "assistant",
  content:
    "Hi, I am your SportsMatch AI assistant. Ask me about training, tactics, match preparation, venues, or improving your game.",
};

function cleanAssistantText(text: string) {
  return text
    .replace(/^#{1,6}\s*/gm, "")
    .replace(/\*\*(.*?)\*\*/g, "$1")
    .replace(/^\*\s/gm, "• ")
    .trim();
}

export default function AiChatScreen() {
  const router = useRouter();
  const listRef = useRef<FlatList<AiChatMessage>>(null);
  const [messages, setMessages] = useState<AiChatMessage[]>([welcomeMessage]);
  const [input, setInput] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [status, setStatus] = useState<AiStatus | null>(null);
  const [statusError, setStatusError] = useState("");

  useEffect(() => {
    const loadStatus = async () => {
      try {
        const nextStatus = await getAiStatus();
        setStatus(nextStatus);
        setStatusError("");
      } catch (error: any) {
        setStatus(null);
        setStatusError(error?.message || "Backend not connected");
      }
    };

    loadStatus();
  }, []);

  const submitMessage = async (text?: string) => {
    const content = (text ?? input).trim();
    if (!content || isSending) return;

    const userMessage: AiChatMessage = {
      id: `user-${Date.now()}`,
      role: "user",
      content,
    };

    const nextMessages = [...messages, userMessage];
    setMessages(nextMessages);
    setInput("");
    setIsSending(true);

    try {
      const { reply, provider, model } = await sendAiChat(
        nextMessages.filter((message) => message.id !== "welcome")
      );
      setStatus({ connected: true, provider, model });
      setMessages((current) => [
        ...current,
        {
          id: `assistant-${Date.now()}`,
          role: "assistant",
          content: cleanAssistantText(reply),
        },
      ]);
    } catch (error: any) {
      const errorMessage = error?.message || "Please try again.";
      setStatusError(errorMessage);
      setMessages((current) => [
        ...current,
        {
          id: `assistant-error-${Date.now()}`,
          role: "assistant",
          content: `I cannot reach the AI assistant right now. Please try again in a moment.\n\nDetails: ${errorMessage}`,
        },
      ]);
    } finally {
      setIsSending(false);
      setTimeout(() => listRef.current?.scrollToEnd({ animated: true }), 100);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.iconButton}>
          <Ionicons name="arrow-back" size={22} color="#0F172A" />
        </TouchableOpacity>
        <View style={styles.headerTitleWrap}>
          <Text style={styles.title}>AI Sports Assistant</Text>
          <Text style={styles.subtitle}>
            {status?.connected
              ? "Online and ready"
              : statusError
                ? "Temporarily unavailable"
                : "Checking connection..."}
          </Text>
        </View>
        <View style={styles.aiBadge}>
          <Ionicons name="sparkles" size={18} color="#FFFFFF" />
        </View>
      </View>

      <FlatList
        ref={listRef}
        data={messages}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.messages}
        onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: true })}
        renderItem={({ item }) => {
          const mine = item.role === "user";
          return (
            <View style={[styles.bubble, mine ? styles.userBubble : styles.aiBubble]}>
              <Text style={[styles.messageText, mine && styles.userText]}>{item.content}</Text>
            </View>
          );
        }}
        ListFooterComponent={
          isSending ? (
            <View style={styles.loadingRow}>
              <ActivityIndicator size="small" color="#16A34A" />
              <Text style={styles.loadingText}>Thinking...</Text>
            </View>
          ) : null
        }
      />

      <View style={styles.promptArea}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <TouchableOpacity
            style={styles.mediaChip}
            onPress={() =>
              Alert.alert(
                "Media support",
                "Images, videos, and voice notes need upload/transcription support on the backend. Text AI is wired first; media can be added as the next module."
              )
            }
          >
            <Ionicons name="image-outline" size={15} color="#166534" />
            <Text style={styles.promptText}>Media</Text>
          </TouchableOpacity>
          {starterPrompts.map((prompt) => (
            <TouchableOpacity key={prompt} style={styles.promptChip} onPress={() => submitMessage(prompt)}>
              <Text style={styles.promptText}>{prompt}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      </View>

      <View style={styles.inputBar}>
        <TextInput
          value={input}
          onChangeText={setInput}
          placeholder="Ask about training, tactics, or match prep"
          placeholderTextColor="#94A3B8"
          style={styles.input}
          multiline
        />
        <TouchableOpacity
          style={[styles.sendButton, (!input.trim() || isSending) && styles.sendButtonDisabled]}
          disabled={!input.trim() || isSending}
          onPress={() => submitMessage()}
        >
          <Ionicons name="send" size={18} color="#FFFFFF" />
        </TouchableOpacity>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#F8FAFC" },
  header: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    borderBottomWidth: 1,
    borderBottomColor: "#E5E7EB",
    padding: 14,
  },
  iconButton: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#F1F5F9",
  },
  headerTitleWrap: { flex: 1, marginLeft: 12 },
  title: { fontSize: 18, fontWeight: "800", color: "#0F172A" },
  subtitle: { marginTop: 2, fontSize: 12, color: "#64748B" },
  aiBadge: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: "#16A34A",
    alignItems: "center",
    justifyContent: "center",
  },
  messages: { padding: 16, paddingBottom: 8 },
  bubble: {
    maxWidth: "82%",
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 11,
    marginBottom: 10,
  },
  userBubble: { alignSelf: "flex-end", backgroundColor: "#16A34A" },
  aiBubble: {
    alignSelf: "flex-start",
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E5E7EB",
  },
  messageText: { color: "#0F172A", fontSize: 15, lineHeight: 21 },
  userText: { color: "#FFFFFF" },
  loadingRow: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  loadingText: { marginLeft: 8, color: "#64748B", fontSize: 12 },
  promptArea: {
    paddingVertical: 8,
    paddingLeft: 12,
    backgroundColor: "#FFFFFF",
    borderTopWidth: 1,
    borderTopColor: "#E5E7EB",
  },
  promptChip: {
    backgroundColor: "#ECFDF5",
    borderWidth: 1,
    borderColor: "#BBF7D0",
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginRight: 8,
  },
  mediaChip: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F0FDF4",
    borderWidth: 1,
    borderColor: "#BBF7D0",
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginRight: 8,
    gap: 5,
  },
  promptText: { color: "#166534", fontSize: 12, fontWeight: "700" },
  inputBar: {
    backgroundColor: "#FFFFFF",
    flexDirection: "row",
    alignItems: "flex-end",
    padding: 12,
    borderTopWidth: 1,
    borderTopColor: "#E5E7EB",
  },
  input: {
    flex: 1,
    maxHeight: 110,
    backgroundColor: "#F1F5F9",
    borderRadius: 18,
    paddingHorizontal: 14,
    paddingVertical: 10,
    marginRight: 10,
    color: "#0F172A",
  },
  sendButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "#16A34A",
    alignItems: "center",
    justifyContent: "center",
  },
  sendButtonDisabled: { opacity: 0.5 },
});
