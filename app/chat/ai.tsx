// app/chat/ai.tsx - AI Chatbot Screen with Multi-Session Recent Chats List
import { getAiStatus, sendAiChat, type AiChatMessage, type AiStatus } from "@/services/ai";
import { getCurrentUser } from "@/services/auth";
import { getCurrentUserProfile } from "@/services/matchmaking";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { lightImpact } from "@/utils/haptics";
import {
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
  Keyboard,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTheme, Colors } from "@/constants/theme";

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
    "Hi, I am your Sports Assistant. Ask me about training, tactics, match preparation, venues, or improving your game.",
};

interface AiChatSession {
  id: string;
  title: string;
  lastMessage: string;
  updatedAt: string;
}

function cleanAssistantText(text: string) {
  return text
    .replace(/^#{1,6}\s*/gm, "")
    .replace(/\*\*(.*?)\*\*/g, "$1")
    .replace(/^\*\s/gm, "• ")
    .trim();
}

function formatSessionTime(isoString: string) {
  const d = new Date(isoString);
  if (isNaN(d.getTime())) return "";
  const now = new Date();
  const isToday = d.toDateString() === now.toDateString();
  if (isToday) {
    return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  }
  return d.toLocaleDateString([], { month: "short", day: "numeric" });
}

function TypingIndicator() {
  const { theme, isDark } = useTheme();
  const styles = getStyles(theme, isDark);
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

async function buildSystemPrompt(): Promise<string> {
  const lines: string[] = [
    "You are the PlayPal Sports Assistant.",
    "Your job is to help users with sports tips, match creation, finding players, venue booking guidance, training advice, and explaining app features.",
    "Always keep replies short, friendly, and helpful. Plain text only — no markdown headers, no bullet symbols, no asterisks.",
    "If the user asks about something unrelated to sports or the app, politely redirect them back to sports or platform features.",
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
    // profile unavailable — generic fallback
  }

  return lines.join(" ");
}

export default function AiChatScreen() {
  const router = useRouter();
  const { theme, isDark } = useTheme();
  const styles = getStyles(theme, isDark);
  const listRef = useRef<FlatList<AiChatMessage>>(null);

  // States
  const [sessions, setSessions] = useState<AiChatSession[]>([]);
  const [currentSessionId, setCurrentSessionId] = useState<string | null>(null);
  const [messages, setMessages] = useState<AiChatMessage[]>([welcomeMessage]);
  const [input, setInput] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [status, setStatus] = useState<AiStatus | null>(null);
  const [statusError, setStatusError] = useState("");
  const [systemPrompt, setSystemPrompt] = useState("");
  const [keyboardVisible, setKeyboardVisible] = useState(false);

  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const isWide = width >= 700;

  // Keyboard and dynamic scrolling listeners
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

  // Initial load
  useEffect(() => {
    const loadInitialStatus = async () => {
      try {
        const nextStatus = await getAiStatus();
        setStatus(nextStatus);
        setStatusError("");
      } catch (error: any) {
        setStatus(null);
        setStatusError(error?.message || "Backend not connected");
      }

      try {
        const prompt = await buildSystemPrompt();
        setSystemPrompt(prompt);
      } catch {
        // generic default will apply
      }
    };

    loadInitialStatus();
  }, []);

  // Reload chat list sessions when returning to main screen
  const loadSessions = async () => {
    try {
      const user = await getCurrentUser();
      const userId = user?.id || "guest";
      const storedSessions = await AsyncStorage.getItem(`ai_chat_sessions_${userId}`);
      if (storedSessions) {
        setSessions(JSON.parse(storedSessions));
      } else {
        setSessions([]);
      }
    } catch (error) {
      if (__DEV__) {
        console.error("Failed to load chat sessions:", error);
      }
    }
  };

  useEffect(() => {
    if (currentSessionId === null) {
      loadSessions();
    }
  }, [currentSessionId]);

  // Open Chat Session
  const openSession = async (sessionId: string) => {
    setCurrentSessionId(sessionId);
    try {
      const user = await getCurrentUser();
      const userId = user?.id || "guest";
      const stored = await AsyncStorage.getItem(`ai_chat_messages_${userId}_${sessionId}`);
      if (stored) {
        setMessages(JSON.parse(stored));
      } else {
        setMessages([welcomeMessage]);
      }
      setTimeout(() => listRef.current?.scrollToEnd({ animated: false }), 80);
    } catch (err) {
      if (__DEV__) {
        console.error("Failed to load messages for session:", err);
      }
      setMessages([welcomeMessage]);
    }
  };

  // Start New Chat Session
  const startNewChat = async () => {
    const newSessionId = `session-${Date.now()}`;
    setCurrentSessionId(newSessionId);
    setMessages([welcomeMessage]);
    setInput("");
    setTimeout(() => listRef.current?.scrollToEnd({ animated: false }), 80);
  };

  // Submit Message Action
  const submitMessage = async (text?: string) => {
    const content = (text ?? input).trim();
    if (!content || isSending) return;

    lightImpact();

    const userMessage: AiChatMessage = {
      id: `user-${Date.now()}`,
      role: "user",
      content,
    };

    const nextMessages = [...messages, userMessage];
    setMessages(nextMessages);
    setInput("");
    setIsSending(true);
    setTimeout(() => listRef.current?.scrollToEnd({ animated: true }), 100);

    const user = await getCurrentUser();
    const userId = user?.id || "guest";
    const sessionId = currentSessionId || `session-${Date.now()}`;
    if (!currentSessionId) {
      setCurrentSessionId(sessionId);
    }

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

      // Save messages in AsyncStorage
      await AsyncStorage.setItem(`ai_chat_messages_${userId}_${sessionId}`, JSON.stringify(updatedMessages));

      // Update sessions list metadata
      const storedSessions = await AsyncStorage.getItem(`ai_chat_sessions_${userId}`);
      let currentSessions: AiChatSession[] = storedSessions ? JSON.parse(storedSessions) : [];

      const sessionIndex = currentSessions.findIndex((s) => s.id === sessionId);
      const isNewSession = sessionIndex === -1;
      
      const sessionTitle = isNewSession ? (content.length > 30 ? content.slice(0, 30) + "..." : content) : (currentSessions[sessionIndex].title || content);

      const updatedSession: AiChatSession = {
        id: sessionId,
        title: sessionTitle,
        lastMessage: cleanedReply.length > 50 ? cleanedReply.slice(0, 50) + "..." : cleanedReply,
        updatedAt: new Date().toISOString(),
      };

      if (isNewSession) {
        currentSessions = [updatedSession, ...currentSessions];
      } else {
        currentSessions.splice(sessionIndex, 1);
        currentSessions = [updatedSession, ...currentSessions];
      }

      setSessions(currentSessions);
      await AsyncStorage.setItem(`ai_chat_sessions_${userId}`, JSON.stringify(currentSessions));
    } catch (err: any) {
      if (__DEV__) {
        console.error("AI chat error:", err);
      }
      setStatusError("AI assistant is unavailable right now. Please try again.");
      const errorMessage: AiChatMessage = {
        id: `assistant-error-${Date.now()}`,
        role: "assistant",
        content: "AI assistant is unavailable right now. Please try again.",
      };
      const finalMessages = [...nextMessages, errorMessage];
      setMessages(finalMessages);

      await AsyncStorage.setItem(`ai_chat_messages_${userId}_${sessionId}`, JSON.stringify(finalMessages));
    } finally {
      setIsSending(false);
      setTimeout(() => listRef.current?.scrollToEnd({ animated: true }), 100);
    }
  };

  // ────────────────────────────
  // View 1: Recent Chats List View
  // ────────────────────────────
  if (currentSessionId === null) {
    return (
      <View style={styles.container}>
        <View style={styles.header}>
          <TouchableOpacity onPress={() => router.back()} style={styles.iconButton}>
            <Ionicons name="arrow-back" size={20} color={theme.text} />
          </TouchableOpacity>
          <View style={styles.headerTitleWrap}>
            <Text style={styles.title}>Sports Assistant</Text>
            <Text style={styles.subtitle}>AI Training & Tactics Assistant</Text>
          </View>
          <View style={styles.aiBadge}>
            <Ionicons name="sparkles" size={18} color={isDark ? theme.background : "#FFFFFF"} />
          </View>
        </View>

        <View style={[styles.shell, isWide && styles.wideShell, { padding: 16, flex: 1 }]}>
          <TouchableOpacity style={styles.startNewBtn} onPress={startNewChat}>
            <Ionicons name="sparkles" size={18} color="#FFFFFF" style={{ marginRight: 6 }} />
            <Text style={styles.startNewBtnText}>Start New Chat</Text>
          </TouchableOpacity>

          <Text style={styles.sectionLabel}>Recent Chats</Text>

          {sessions.length === 0 ? (
            <View style={styles.emptyRecentContainer}>
              <Ionicons name="chatbubbles-outline" size={42} color={theme.placeholder} style={{ marginBottom: 12 }} />
              <Text style={styles.emptyRecentText}>
                No recent chats yet. Start a conversation with the AI assistant.
              </Text>
            </View>
          ) : (
            <FlatList
              data={sessions}
              keyExtractor={(item) => item.id}
              contentContainerStyle={{ paddingBottom: 40 }}
              showsVerticalScrollIndicator={false}
              renderItem={({ item }) => (
                <TouchableOpacity
                  style={styles.sessionCard}
                  onPress={() => openSession(item.id)}
                  activeOpacity={0.75}
                >
                  <View style={styles.sessionIconWrap}>
                    <Ionicons name="chatbubble-ellipses-outline" size={20} color={theme.primary} />
                  </View>
                  <View style={{ flex: 1, marginRight: 8 }}>
                    <View style={styles.sessionHeaderRow}>
                      <Text style={styles.sessionTitleText} numberOfLines={1}>
                        {item.title}
                      </Text>
                      <Text style={styles.sessionTimeText}>
                        {formatSessionTime(item.updatedAt)}
                      </Text>
                    </View>
                    <Text style={styles.sessionPreviewText} numberOfLines={1}>
                      {item.lastMessage}
                    </Text>
                  </View>
                  <Ionicons name="chevron-forward" size={16} color={theme.mutedText} />
                </TouchableOpacity>
              )}
            />
          )}
        </View>
      </View>
    );
  }

  // ────────────────────────────
  // View 2: Active Chat Conversation View
  // ────────────────────────────
  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
      keyboardVerticalOffset={Platform.OS === "ios" ? 90 : 0}
    >
      <View style={[styles.shell, isWide && styles.wideShell]}>
        <View style={styles.header}>
          <TouchableOpacity onPress={() => setCurrentSessionId(null)} style={styles.iconButton}>
            <Ionicons name="arrow-back" size={20} color={theme.text} />
          </TouchableOpacity>
          <View style={styles.headerTitleWrap}>
            <Text style={styles.title} numberOfLines={1}>
              {messages.length > 1 && messages[1].role === "user" ? messages[1].content : "Sports Assistant"}
            </Text>
            {statusError ? (
              <Text style={[styles.subtitle, { color: theme.danger }]}>Unavailable</Text>
            ) : status?.connected ? (
              <Text style={[styles.subtitle, { color: theme.success }]}>Online</Text>
            ) : (
              <Text style={styles.subtitle}>Connecting...</Text>
            )}
          </View>
          <View style={styles.aiBadge}>
            <Ionicons name="sparkles" size={18} color={isDark ? theme.background : "#FFFFFF"} />
          </View>
        </View>

        <FlatList
          ref={listRef}
          style={{ flex: 1 }}
          data={messages}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.messages}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: true })}
          onLayout={() => listRef.current?.scrollToEnd({ animated: false })}
          renderItem={({ item }) => {
            const isUser = item.role === "user";
            return (
              <View style={[styles.bubble, isUser ? styles.userBubble : styles.aiBubble]}>
                <Text style={[styles.messageText, isUser ? styles.userText : null]}>
                  {item.content}
                </Text>
              </View>
            );
          }}
          ListFooterComponent={isSending ? <TypingIndicator /> : null}
        />

        <View style={styles.promptArea}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingRight: 20 }}>
            {starterPrompts.map((prompt) => (
              <TouchableOpacity key={prompt} style={styles.promptChip} onPress={() => submitMessage(prompt)}>
                <Text style={styles.promptText}>{prompt}</Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        </View>

        <View style={[styles.inputBar, { paddingBottom: keyboardVisible ? 12 : (12 + insets.bottom) }]}>
          <TextInput
            value={input}
            onChangeText={setInput}
            placeholder="Ask about training, tactics, or match prep"
            placeholderTextColor={theme.placeholder}
            style={styles.input}
            multiline
          />
          <TouchableOpacity
            style={[styles.sendButton, (!input.trim() || isSending) && styles.sendButtonDisabled]}
            disabled={!input.trim() || isSending}
            onPress={() => submitMessage()}
          >
            <Ionicons name="send" size={18} color={isDark ? theme.background : "#FFFFFF"} />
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
    backgroundColor: theme.card,
    borderBottomWidth: 1,
    borderBottomColor: theme.border,
    padding: 14,
  },
  iconButton: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: theme.chip,
  },
  headerTitleWrap: { flex: 1, marginLeft: 12 },
  title: { fontSize: 18, fontWeight: "800", color: theme.text },
  subtitle: { marginTop: 2, fontSize: 12, color: theme.mutedText },
  aiBadge: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: theme.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  messages: { padding: 16, paddingBottom: 40 },
  bubble: {
    maxWidth: "82%",
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 11,
    marginBottom: 10,
  },
  userBubble: { alignSelf: "flex-end", backgroundColor: theme.primary },
  aiBubble: {
    alignSelf: "flex-start",
    backgroundColor: theme.card,
    borderWidth: 1,
    borderColor: theme.border,
  },
  messageText: { color: theme.text, fontSize: 15, lineHeight: 21 },
  userText: { color: isDark ? theme.background : "#FFFFFF" },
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
    backgroundColor: theme.card,
    borderWidth: 1,
    borderColor: theme.border,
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
    backgroundColor: theme.primary,
  },
  typingText: {
    color: theme.mutedText,
    fontSize: 13,
    fontWeight: "500",
  },
  promptArea: {
    paddingVertical: 8,
    paddingLeft: 12,
    backgroundColor: theme.card,
    borderTopWidth: 1,
    borderTopColor: theme.border,
  },
  promptChip: {
    backgroundColor: theme.chip,
    borderWidth: 1,
    borderColor: theme.border,
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginRight: 8,
  },
  promptText: { color: theme.primary, fontSize: 12, fontWeight: "700" },
  inputBar: {
    backgroundColor: theme.card,
    flexDirection: "row",
    alignItems: "flex-end",
    padding: 12,
    borderTopWidth: 1,
    borderTopColor: theme.border,
  },
  input: {
    flex: 1,
    maxHeight: 110,
    backgroundColor: theme.input,
    borderColor: theme.border,
    borderWidth: 1,
    borderRadius: 18,
    paddingHorizontal: 14,
    paddingVertical: 10,
    marginRight: 10,
    color: theme.text,
  },
  sendButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: theme.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  sendButtonDisabled: { opacity: 0.5 },

  // Recent Chats List View Styles
  startNewBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: theme.primary,
    borderRadius: 14,
    paddingVertical: 14,
    marginBottom: 20,
    gap: 6,
  },
  startNewBtnText: {
    color: "#FFFFFF",
    fontSize: 15,
    fontWeight: "800",
  },
  sectionLabel: {
    marginBottom: 12,
    color: theme.mutedText,
    fontSize: 12,
    fontWeight: "700",
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  emptyRecentContainer: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 80,
    paddingHorizontal: 20,
  },
  emptyRecentText: {
    color: theme.mutedText,
    fontSize: 13,
    textAlign: "center",
    lineHeight: 18,
  },
  sessionCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: theme.card,
    borderRadius: 16,
    padding: 14,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: theme.border,
  },
  sessionIconWrap: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: theme.softGreen,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 12,
  },
  sessionHeaderRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 4,
  },
  sessionTitleText: {
    fontSize: 14,
    fontWeight: "700",
    color: theme.text,
    flex: 1,
    marginRight: 8,
  },
  sessionTimeText: {
    fontSize: 11,
    color: theme.mutedText,
  },
  sessionPreviewText: {
    fontSize: 12,
    color: theme.mutedText,
  },
});
