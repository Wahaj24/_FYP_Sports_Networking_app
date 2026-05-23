import { getAiStatus, sendAiChat, type AiChatMessage, type AiStatus } from "@/services/ai";
import { getCurrentUser } from "@/services/auth";
import { getCurrentUserProfile } from "@/services/matchmaking";
import AsyncStorage from "@react-native-async-storage/async-storage";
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
  Animated,
  useWindowDimensions,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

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

function TypingIndicator() {
  const dot1 = useRef(new Animated.Value(0)).current;
  const dot2 = useRef(new Animated.Value(0)).current;
  const dot3 = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const animateDot = (dot: Animated.Value, delay: number) => {
      return Animated.loop(
        Animated.sequence([
          Animated.delay(delay),
          Animated.timing(dot, {
            toValue: 1,
            duration: 400,
            useNativeDriver: true,
          }),
          Animated.timing(dot, {
            toValue: 0,
            duration: 400,
            useNativeDriver: true,
          }),
        ])
      );
    };

    const anim = Animated.parallel([
      animateDot(dot1, 0),
      animateDot(dot2, 200),
      animateDot(dot3, 400),
    ]);
    
    anim.start();
    return () => anim.stop();
  }, [dot1, dot2, dot3]);

  const getStyle = (dot: Animated.Value) => {
    const translateY = dot.interpolate({
      inputRange: [0, 1],
      outputRange: [0, -6],
    });
    const opacity = dot.interpolate({
      inputRange: [0, 1],
      outputRange: [0.4, 1],
    });
    return {
      transform: [{ translateY }],
      opacity,
    };
  };

  return (
    <View style={styles.typingRow}>
      <View style={styles.typingBubble}>
        <Animated.View style={[styles.typingDot, getStyle(dot1)]} />
        <Animated.View style={[styles.typingDot, getStyle(dot2)]} />
        <Animated.View style={[styles.typingDot, getStyle(dot3)]} />
      </View>
      <Text style={styles.typingText}>AI is thinking...</Text>
    </View>
  );
}

// Build a personalised system prompt from the logged-in user's profile.
// Nothing sensitive is included — just sport/name/city/skill that the
// user themselves entered in the app.
async function buildSystemPrompt(): Promise<string> {
  const lines: string[] = [
    "You are the AI Sports Assistant inside PlayPal, a sports matchmaking app.",
    "Your job is to help users with sports tips, match creation, finding players, venue booking guidance, training advice, and explaining app features.",
    "Always keep replies short, friendly, and helpful. Plain text only — no markdown headers, no bullet symbols, no asterisks.",
    "If the user asks about something unrelated to sports or the app, politely redirect them back to sports or PlayPal features.",
    "Never invent player data, match data, or venue data. Never say anything that sounds like a system log.",
  ];

  try {
    const profile = await getCurrentUserProfile();
    if (profile) {
      const parts: string[] = ["The user's profile:"];
      if (profile.full_name) parts.push(`Name: ${profile.full_name}`);
      if (profile.city) parts.push(`City: ${profile.city}`);
      if (profile.favorite_sport) parts.push(`Favourite sport: ${profile.favorite_sport}`);
      if (profile.skill_level) parts.push(`Skill level: ${profile.skill_level}`);
      if (profile.role && profile.role !== "user") parts.push(`Role: ${profile.role}`);
      if (parts.length > 1) {
        lines.push(parts.join(". ") + ".");
        lines.push("Use this context to give personalised advice, but never claim facts you don't know.");
      }
    }
  } catch {
    // profile unavailable — continue with generic prompt
  }

  return lines.join(" ");
}

export default function AiChatScreen() {
  const router = useRouter();
  const listRef = useRef<FlatList<AiChatMessage>>(null);
  const [messages, setMessages] = useState<AiChatMessage[]>([welcomeMessage]);
  const [input, setInput] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [status, setStatus] = useState<AiStatus | null>(null);
  const [statusError, setStatusError] = useState("");
  const [systemPrompt, setSystemPrompt] = useState("");

  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const isWide = width >= 700;

  useEffect(() => {
    const loadStatusAndHistory = async () => {
      try {
        const nextStatus = await getAiStatus();
        setStatus(nextStatus);
        setStatusError("");
      } catch (error: any) {
        setStatus(null);
        setStatusError(error?.message || "Backend not connected");
      }

      // Build personalised system prompt
      try {
        const prompt = await buildSystemPrompt();
        setSystemPrompt(prompt);
      } catch {
        // keep empty — edge function will use its own defaults
      }

      // Load user-specific chat history
      try {
        const user = await getCurrentUser();
        const userId = user?.id || "guest";
        const storedHistory = await AsyncStorage.getItem(`ai_chat_history_${userId}`);
        if (storedHistory) {
          const parsed = JSON.parse(storedHistory);
          if (Array.isArray(parsed) && parsed.length > 0) {
            setMessages(parsed);
          }
        }
      } catch (error) {
        console.error("Failed to load chat history:", error);
      }
    };

    loadStatusAndHistory();
  }, []);

  const saveChatHistory = async (newMessages: AiChatMessage[]) => {
    try {
      const user = await getCurrentUser();
      const userId = user?.id || "guest";
      await AsyncStorage.setItem(`ai_chat_history_${userId}`, JSON.stringify(newMessages));
    } catch (error) {
      console.error("Failed to save chat history:", error);
    }
  };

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
    await saveChatHistory(nextMessages);

    try {
      const { reply, provider, model } = await sendAiChat(
        nextMessages.filter((message) => message.id !== "welcome"),
        systemPrompt || undefined
      );
      setStatus({ connected: true, provider, model });
      const cleanedReply = cleanAssistantText(reply);
      const assistantMessage: AiChatMessage = {
        id: `assistant-${Date.now()}`,
        role: "assistant",
        content: cleanedReply,
      };
      const updatedMessages = [...nextMessages, assistantMessage];
      setMessages(updatedMessages);
      await saveChatHistory(updatedMessages);
    } catch (error: any) {
      setStatusError("AI assistant is unavailable right now. Please try again.");
      const errorMessage: AiChatMessage = {
        id: `assistant-error-${Date.now()}`,
        role: "assistant",
        content: "AI assistant is unavailable right now. Please try again.",
      };
      setMessages((current) => [...current, errorMessage]);
    } finally {
      setIsSending(false);
      setTimeout(() => listRef.current?.scrollToEnd({ animated: true }), 100);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior="padding"
    >
      <View style={[styles.shell, isWide && styles.wideShell]}>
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
          keyboardShouldPersistTaps="handled"
          onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: true })}
          onLayout={() => listRef.current?.scrollToEnd({ animated: false })}
          showsVerticalScrollIndicator={false}
          renderItem={({ item }) => {
            const mine = item.role === "user";
            return (
              <View style={[styles.bubble, mine ? styles.userBubble : styles.aiBubble]}>
                <Text style={[styles.messageText, mine && styles.userText]}>{item.content}</Text>
              </View>
            );
          }}
          ListFooterComponent={isSending ? <TypingIndicator /> : null}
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

        <View style={[styles.inputBar, { paddingBottom: 12 + insets.bottom }]}>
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
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#F8FAFC" },
  shell: { flex: 1, width: "100%", alignSelf: "center", backgroundColor: "#F8FAFC" },
  wideShell: { maxWidth: 860, borderLeftWidth: 1, borderRightWidth: 1, borderColor: "#E5E7EB" },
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
  typingRow: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  typingBubble: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E5E7EB",
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginRight: 8,
    gap: 4,
  },
  typingDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: "#16A34A",
  },
  typingText: {
    color: "#64748B",
    fontSize: 13,
    fontWeight: "500",
  },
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
