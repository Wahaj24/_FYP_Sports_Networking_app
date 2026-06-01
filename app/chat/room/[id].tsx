import { getCurrentUser } from "@/services/auth";
import { getRoomMessages, sendRoomMessage, type RoomMessage } from "@/services/chat";
import { supabase } from "@/utils/supabase";
import { Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useState, useRef } from "react";
import {
  FlatList,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  Platform,
  KeyboardAvoidingView,
  useWindowDimensions,
  Keyboard,
  Animated,
  AccessibilityInfo,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTheme } from "@/constants/theme";
import { lightImpact } from "@/utils/haptics";
import { useToast } from "@/hooks/useToast";

function AnimatedMessageBubble({ children, reduceMotion }: { children: React.ReactNode; reduceMotion: boolean }) {
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(8)).current;

  useEffect(() => {
    if (reduceMotion) {
      fadeAnim.setValue(1);
      slideAnim.setValue(0);
      return;
    }
    Animated.parallel([
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 220,
        useNativeDriver: true,
      }),
      Animated.timing(slideAnim, {
        toValue: 0,
        duration: 220,
        useNativeDriver: true,
      }),
    ]).start();
  }, [fadeAnim, slideAnim, reduceMotion]);

  return (
    <Animated.View
      style={{
        opacity: fadeAnim,
        transform: [{ translateY: slideAnim }],
      }}
    >
      {children}
    </Animated.View>
  );
}

export default function RoomChatScreen() {
  const router = useRouter();
  const { theme, isDark } = useTheme();
  const styles = getStyles(theme, isDark);
  const { id, name } = useLocalSearchParams<{ id: string; name?: string }>();
  const [messages, setMessages] = useState<RoomMessage[]>([]);
  const [input, setInput] = useState("");
  const [myUserId, setMyUserId] = useState("");
  const [keyboardVisible, setKeyboardVisible] = useState(false);

  const { showErrorToast } = useToast();
  const [reduceMotion, setReduceMotion] = useState(false);

  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled?.()
      .then((enabled) => setReduceMotion(enabled))
      .catch(() => {});
  }, []);

  const listRef = useRef<FlatList<RoomMessage>>(null);
  const insets = useSafeAreaInsets();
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
      if (__DEV__) console.error("Failed to load room messages", err);
      showErrorToast(err, "Failed to load chat. Please try again.");
    }
  }, [id, showErrorToast]);

  useEffect(() => {
    loadMessages();
  }, [loadMessages]);

  useEffect(() => {
    if (!id) return;

    const channel = supabase
      .channel(`room:${id}:${Math.random().toString(36).slice(2, 9)}`)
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
    lightImpact(); // Safe Send Button Feedback haptic trigger
    setInput("");
    try {
      const { error } = await sendRoomMessage(id, content);
      if (error) throw error;
    } catch (err: any) {
      if (__DEV__) console.error("Failed to send message", err);
      showErrorToast(err, "Message not sent. Please try again.");
    }
  };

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
          <Text style={styles.title}>{name || "Team Chat"}</Text>
        </View>

        <FlatList
          ref={listRef}
          style={{ flex: 1 }}
          data={messages}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.messages}
          keyboardShouldPersistTaps="handled"
          onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: true })}
          onLayout={() => listRef.current?.scrollToEnd({ animated: false })}
          showsVerticalScrollIndicator={false}
          renderItem={({ item }) => {
            const mine = item.sender_id === myUserId;
            return (
              <AnimatedMessageBubble reduceMotion={reduceMotion}>
                <View style={[styles.bubble, isWide && styles.bubbleWide, mine ? styles.mine : styles.theirs]}>
                  <Text style={[styles.messageText, mine && styles.mineText]}>{item.content}</Text>
                </View>
              </AnimatedMessageBubble>
            );
          }}
        />

        <View style={[styles.inputBar, { paddingBottom: keyboardVisible ? 12 : (12 + insets.bottom) }]}>
          <TextInput
            placeholder="Type a message"
            placeholderTextColor={theme.placeholder}
            value={input}
            onChangeText={setInput}
            style={styles.input}
            multiline
          />
          <TouchableOpacity style={styles.sendButton} onPress={onSend}>
            <Ionicons name="send" size={18} color={isDark ? theme.background : "#FFFFFF"} />
          </TouchableOpacity>
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

const getStyles = (theme: any, isDark: boolean) => StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.background },
  shell: { flex: 1, width: "100%", alignSelf: "center", backgroundColor: theme.background },
  wideShell: { maxWidth: 860, borderLeftWidth: 1, borderRightWidth: 1, borderColor: theme.border },
  header: {
    backgroundColor: theme.card,
    padding: 16,
    flexDirection: "row",
    alignItems: "center",
    borderBottomWidth: 1,
    borderBottomColor: theme.border,
  },
  title: { marginLeft: 12, fontSize: 18, fontWeight: "800", color: theme.text },
  messages: { padding: 16, paddingBottom: 40 },
  bubble: { maxWidth: "78%", padding: 12, borderRadius: 16, marginBottom: 10 },
  bubbleWide: { maxWidth: "62%" },
  mine: { alignSelf: "flex-end", backgroundColor: theme.primary },
  theirs: { alignSelf: "flex-start", backgroundColor: theme.chip },
  messageText: { color: theme.text, fontSize: 15 },
  mineText: { color: isDark ? theme.background : "#FFFFFF" },
  inputBar: {
    backgroundColor: theme.card,
    flexDirection: "row",
    alignItems: "center",
    padding: 12,
    borderTopWidth: 1,
    borderTopColor: theme.border,
  },
  input: {
    flex: 1,
    backgroundColor: theme.input,
    borderColor: theme.border,
    borderWidth: 1,
    borderRadius: 18,
    paddingHorizontal: 14,
    paddingVertical: 10,
    marginRight: 10,
    fontSize: 15,
    color: theme.text,
  },
  sendButton: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: theme.primary,
    alignItems: "center",
    justifyContent: "center",
  },
});
