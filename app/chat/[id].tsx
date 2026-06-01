import ReportModal from "@/components/ReportModal";
import BottomSheet from "@/components/ui/BottomSheet";
import { useTheme, Colors } from "@/constants/theme";
import { getCurrentUser } from "@/services/auth";
import {
  clearChatForUser,
  deleteMessage,
  getChatClearState,
  getDirectMessages,
  getMessagesAfterClearedAt,
  getOtherConversationParticipant,
  getOrCreateDirectRoom,
  getUserById,
  markConversationRead,
  markMessageDelivered,
  sendDirectMessage,
  type BackendMessage,
} from "@/services/chat";
import { blockUser, isUserBlocked, reportMessage, reportUser } from "@/services/safety";
import { supabase } from "@/utils/supabase";
import { Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActionSheetIOS,
  Alert,
  BackHandler,
  FlatList,
  Image,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  useWindowDimensions,
  Animated,
  AccessibilityInfo,
} from "react-native";
import { lightImpact } from "@/utils/haptics";
import { useToast } from "@/hooks/useToast";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";

type ReportContext =
  | { type: "user"; id: string }
  | { type: "message"; id: string; userId: string };

const DELETED_MESSAGE_TEXT = "This message was deleted";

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

export default function DirectChatScreen() {
  const router = useRouter();
  const { id, name, avatar } = useLocalSearchParams<{ id: string; name?: string; avatar?: string }>();
  const recipientId = useMemo(() => (typeof id === "string" ? id : ""), [id]);
  const { theme, isDark } = useTheme();
  const styles = getStyles(theme, isDark);
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const isWide = width >= 700;

  const { showToast, showErrorToast } = useToast();
  const [reduceMotion, setReduceMotion] = useState(false);

  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled?.()
      .then((enabled) => setReduceMotion(enabled))
      .catch(() => {});
  }, []);

  const [recipientName, setRecipientName] = useState(name || "Player");
  const [recipientAvatar, setRecipientAvatar] = useState(typeof avatar === "string" ? avatar : "");
  const [profileUserId, setProfileUserId] = useState("");
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState<BackendMessage[]>([]);
  const [conversationId, setConversationId] = useState("");
  const [myUserId, setMyUserId] = useState("");
  const [errorText, setErrorText] = useState("");
  const [isBlocked, setIsBlocked] = useState(false);
  const [messagesDisabled, setMessagesDisabled] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [isClearing, setIsClearing] = useState(false);
  const [deletingMessageId, setDeletingMessageId] = useState("");
  const [reportModalVisible, setReportModalVisible] = useState(false);
  const [reportContext, setReportContext] = useState<ReportContext | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const listRef = useRef<FlatList<BackendMessage>>(null);

  const closeMenu = useCallback(() => {
    setMenuOpen(false);
  }, []);

  const loadChatState = useCallback(async () => {
    if (!recipientId) {
      return;
    }

    try {
      const user = await getCurrentUser();
      if (!user?.id) {
        throw new Error("You must be logged in");
      }

      if (user.id === recipientId) {
        throw new Error("You cannot chat with yourself.");
      }

      setMyUserId(user.id);

      const [{ data: recipient }, roomResult, { data: blocked }, { data: settings }] = await Promise.all([
        getUserById(recipientId),
        getOrCreateDirectRoom(recipientId),
        isUserBlocked(recipientId),
        supabase.from("user_settings").select("allow_messages").eq("user_id", recipientId).maybeSingle(),
      ]);

      if (recipient?.full_name) {
        setRecipientName(recipient.full_name);
      }
      setRecipientAvatar(recipient?.avatar_url ?? (typeof avatar === "string" ? avatar : ""));

      if (roomResult.error || !roomResult.data) {
        throw roomResult.error ?? new Error("Conversation not found");
      }

      const otherUserId = getOtherConversationParticipant(roomResult.data, user.id);
      setProfileUserId(otherUserId ?? "");
      setConversationId(roomResult.data.id);
      setIsBlocked(Boolean(blocked));
      setMessagesDisabled(settings?.allow_messages === false);

      const clearStateResult = await getChatClearState(roomResult.data.id, user.id);
      if (clearStateResult.error) {
        throw clearStateResult.error;
      }

      const messagesResult = clearStateResult.data?.cleared_at
        ? await getMessagesAfterClearedAt(roomResult.data.id, clearStateResult.data.cleared_at)
        : await getDirectMessages(recipientId);

      if (messagesResult.error) {
        throw messagesResult.error;
      }

      const nextMessages = (messagesResult.data as BackendMessage[] | null) ?? [];
      setMessages(nextMessages);
      setErrorText("");

      const unreadFromOther = nextMessages.filter(
        (message) => message.receiver_id === user.id && !message.is_read
      );

      if (unreadFromOther.length > 0) {
        await markConversationRead(roomResult.data.id, user.id);
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : "Could not load messages.";
      setErrorText(message);
      if (__DEV__) {
        console.error("[DirectChat] load error:", error);
      }
    }
  }, [avatar, recipientId]);

  useEffect(() => {
    void loadChatState();
  }, [loadChatState]);

  useEffect(() => {
    if (!conversationId || !myUserId || !recipientId) {
      return;
    }

    const channel = supabase
      .channel(`direct-chat:${conversationId}:${myUserId}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "messages",
          filter: `conversation_id=eq.${conversationId}`,
        },
        (payload) => {
          const message = payload.new as BackendMessage;

          if (message.receiver_id === myUserId) {
            void markMessageDelivered(message.id);
            void supabase
              .from("messages")
              .update({
                is_read: true,
                read_at: new Date().toISOString(),
                is_delivered: true,
                delivered_at: new Date().toISOString(),
              })
              .eq("id", message.id);
          }

          setMessages((current) => {
            const withoutTemp = current.filter(
              (existing) =>
                !(
                  existing.id.startsWith("temp-") &&
                  existing.sender_id === message.sender_id &&
                  existing.message === message.message
                )
            );

            if (withoutTemp.some((existing) => existing.id === message.id)) {
              return withoutTemp;
            }

            return [...withoutTemp, { ...message, is_read: message.receiver_id === myUserId ? true : message.is_read }];
          });
        }
      )
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "messages",
          filter: `conversation_id=eq.${conversationId}`,
        },
        (payload) => {
          const updated = payload.new as BackendMessage;
          setMessages((current) =>
            current.map((message) => (message.id === updated.id ? { ...message, ...updated } : message))
          );
        }
      )
      // TODO: Ensure chat_clears table exists in database. The subscription won't crash if it's missing, but it won't receive events either.
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "chat_clears",
          filter: `chat_id=eq.${conversationId}`,
        },
        async () => {
          const clearState = await getChatClearState(conversationId, myUserId);
          if (clearState.data?.cleared_at) {
            const result = await getMessagesAfterClearedAt(conversationId, clearState.data.cleared_at);
            if (!result.error) {
              setMessages((result.data as BackendMessage[] | null) ?? []);
            }
          }
        }
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [conversationId, myUserId, recipientId]);

  useEffect(() => {
    return () => {
      setMenuOpen(false);
    };
  }, []);

  useEffect(() => {
    if (Platform.OS !== "android") {
      return;
    }

    const subscription = BackHandler.addEventListener("hardwareBackPress", () => {
      if (menuOpen) {
        closeMenu();
        return true;
      }
      return false;
    });

    return () => {
      subscription.remove();
    };
  }, [closeMenu, menuOpen]);

  const scrollToBottom = () => {
    requestAnimationFrame(() => {
      listRef.current?.scrollToEnd({ animated: true });
    });
  };

  const sendMessage = async () => {
    if (!input.trim() || !recipientId || isSending || isBlocked || messagesDisabled) {
      return;
    }

    const messageText = input.trim();
    lightImpact(); // Safe Send Button Feedback haptic trigger
    const optimisticId = `temp-${Date.now()}`;
    setInput("");
    setIsSending(true);
    setErrorText("");

    const optimisticMessage: BackendMessage = {
      id: optimisticId,
      conversation_id: conversationId || [myUserId, recipientId].sort().join(":"),
      sender_id: myUserId,
      receiver_id: recipientId,
      message: messageText,
      is_read: false,
      is_delivered: false,
      delivered_at: null,
      read_at: null,
      created_at: new Date().toISOString(),
      is_deleted: false,
      deleted_at: null,
    };

    setMessages((current) => [...current, optimisticMessage]);
    scrollToBottom();

    try {
      const { data, error } = await sendDirectMessage(recipientId, messageText);
      if (error) {
        throw error;
      }

      if (data) {
        const savedMessage = data as BackendMessage;
        setConversationId(savedMessage.conversation_id);
        setMessages((current) =>
          current.map((message) => (message.id === optimisticId ? savedMessage : message))
        );
      }
    } catch (error) {
      setMessages((current) => current.filter((message) => message.id !== optimisticId));
      setInput(messageText);
      showErrorToast(error, "Message not sent. Please try again.");
    } finally {
      setIsSending(false);
    }
  };

  const confirmDeleteMessage = (message: BackendMessage) => {
    Alert.alert(
      "Delete message?",
      "This message will be replaced with a deleted notice.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete Message",
          style: "destructive",
          onPress: async () => {
            setDeletingMessageId(message.id);
            const result = await deleteMessage(message.id);
            setDeletingMessageId("");

            if (result.error) {
              showErrorToast(result.error, "Delete failed.");
              return;
            }

            if (result.data) {
              setMessages((current) =>
                current.map((existing) =>
                  existing.id === result.data?.id ? { ...existing, ...result.data } : existing
                )
              );
            }
          },
        },
      ]
    );
  };

  const handleMessageLongPress = (message: BackendMessage) => {
    const isMine = message.sender_id === myUserId;

    const openReport = () => {
      setReportContext({ type: "message", id: message.id, userId: message.sender_id });
      setReportModalVisible(true);
    };

    if (Platform.OS === "ios") {
      const options = isMine
        ? ["Delete Message", "Report Message", "Cancel"]
        : ["Report Message", "Cancel"];

      ActionSheetIOS.showActionSheetWithOptions(
        {
          options,
          destructiveButtonIndex: isMine ? 0 : undefined,
          cancelButtonIndex: options.length - 1,
        },
        (buttonIndex: number) => {
          if (isMine && buttonIndex === 0) {
            confirmDeleteMessage(message);
            return;
          }

          if ((isMine && buttonIndex === 1) || (!isMine && buttonIndex === 0)) {
            openReport();
          }
        }
      );
      return;
    }

    const options = isMine
      ? [
          { text: "Delete Message", style: "destructive" as const, onPress: () => confirmDeleteMessage(message) },
          { text: "Report Message", onPress: openReport },
          { text: "Cancel", style: "cancel" as const },
        ]
      : [
          { text: "Report Message", onPress: openReport },
          { text: "Cancel", style: "cancel" as const },
        ];

    Alert.alert("Message Options", "", options);
  };

  const handleBlockUser = () => {
    Alert.alert(
      "Block User?",
      "You will no longer be able to message each other.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Block User",
          style: "destructive",
          onPress: async () => {
            const { error } = await blockUser(recipientId);
            if (error) {
              showErrorToast(error, "Block failed.");
              return;
            }

            setIsBlocked(true);
            showToast({ type: "info", message: "This user has been blocked." });
          },
        },
      ]
    );
  };

  const handleClearChat = () => {
    if (!conversationId || !myUserId) {
      return;
    }

    closeMenu();

    Alert.alert(
      "Clear chat?",
      "This will hide the current chat history for you. The other user will still keep their messages.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: isClearing ? "Clearing..." : "Clear Chat",
          style: "destructive",
          onPress: async () => {
            setIsClearing(true);
            const result = await clearChatForUser(conversationId, myUserId);
            setIsClearing(false);

            if (result.error) {
              showErrorToast(result.error, "Unable to clear chat. Please try again.");
              return;
            }

            setMessages([]);
            setErrorText("");
            showToast({ type: "success", message: "Chat cleared" });
            void loadChatState();
          },
        },
      ]
    );
  };

  const handleDeleteConversation = () => {
    if (!conversationId || !myUserId) {
      return;
    }

    closeMenu();

    Alert.alert(
      "Delete conversation?",
      "This will hide the chat from your inbox. New messages will make it appear again.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: async () => {
            setIsClearing(true);
            const result = await clearChatForUser(conversationId, myUserId);
            setIsClearing(false);

            if (result.error) {
              showErrorToast(result.error, "Unable to delete conversation. Please try again.");
              return;
            }

            showToast({ type: "success", message: "Conversation deleted" });
            setMessages([]);
            router.back();
          },
        },
      ]
    );
  };

  const openHeaderMenu = () => {
    setMenuOpen(true);
  };

  const handleOpenProfile = useCallback(async () => {
    if (!profileUserId) {
      showToast({ type: "info", message: "Profile unavailable" });
      return;
    }

    const { data, error } = await getUserById(profileUserId);
    if (error || !data) {
      showToast({ type: "error", message: "Profile unavailable" });
      return;
    }

    router.push(`/player/${profileUserId}` as any);
  }, [profileUserId, router, showToast]);

  const handleReportSubmit = async (reason: any, description: string) => {
    if (!reportContext) {
      return;
    }

    const result =
      reportContext.type === "user"
        ? await reportUser(reportContext.id, reason, description)
        : await reportMessage(reportContext.id, reportContext.userId, reason, description);

    if (result.error) {
      showErrorToast(result.error, "Report failed.");
      return;
    }

    setReportModalVisible(false);
    setReportContext(null);
    showToast({ type: "success", message: "Thank you for helping keep the platform safe." });
  };

  const renderMessageText = (message: BackendMessage) =>
    message.is_deleted ? DELETED_MESSAGE_TEXT : message.message;

  const canSend = !isBlocked && !messagesDisabled;
  const canOpenProfile = Boolean(profileUserId);
  const keyboardVerticalOffset = Platform.OS === "ios" ? insets.top + 12 : 0;

  return (
    <SafeAreaView style={styles.container} edges={["top", "left", "right"]}>
      <KeyboardAvoidingView
        style={styles.container}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        keyboardVerticalOffset={keyboardVerticalOffset}
      >
        <View style={[styles.shell, isWide && styles.wideShell]}>
          <View style={styles.header}>
            <TouchableOpacity onPress={() => (menuOpen ? closeMenu() : router.back())}>
              <Ionicons name="arrow-back" size={24} color={theme.text} />
            </TouchableOpacity>
            <TouchableOpacity
              activeOpacity={0.7}
              onPress={handleOpenProfile}
              style={[styles.headerProfileButton, !canOpenProfile && styles.headerProfileButtonDisabled]}
            >
              {recipientAvatar ? (
                <Image source={{ uri: recipientAvatar }} style={styles.headerAvatar} />
              ) : (
                <View style={styles.headerAvatarFallback}>
                  <Ionicons name="person" size={16} color={theme.primary} />
                </View>
              )}
              <Text style={styles.headerName} numberOfLines={1}>
                {recipientName}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={openHeaderMenu} style={styles.headerMenuButton}>
              <Ionicons name="ellipsis-horizontal" size={22} color={theme.text} />
            </TouchableOpacity>
          </View>

          <FlatList
            ref={listRef}
            data={messages}
            keyExtractor={(item) => item.id}
            contentContainerStyle={[
              styles.messagesContent,
              { paddingBottom: 12 },
            ]}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            onContentSizeChange={scrollToBottom}
            onLayout={scrollToBottom}
            renderItem={({ item }) => {
              const mine = item.sender_id === myUserId;
              const isTemp = item.id.startsWith("temp-");
              const isDeleting = deletingMessageId === item.id;

              return (
                <AnimatedMessageBubble reduceMotion={reduceMotion}>
                  <TouchableOpacity
                    activeOpacity={0.85}
                    onLongPress={() => handleMessageLongPress(item)}
                    disabled={isTemp || isDeleting}
                    style={[
                      styles.messageBubble,
                      isWide && styles.messageBubbleWide,
                      mine ? styles.myMessage : styles.otherMessage,
                      item.is_deleted && styles.deletedBubble,
                    ]}
                  >
                    <Text
                      style={[
                        styles.messageText,
                        mine && styles.myMessageText,
                        item.is_deleted && styles.deletedMessageText,
                      ]}
                    >
                      {isDeleting ? "Deleting..." : renderMessageText(item)}
                    </Text>

                    {mine ? (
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
                    ) : null}
                  </TouchableOpacity>
                </AnimatedMessageBubble>
              );
            }}
            ListEmptyComponent={
              <View style={styles.emptyState}>
                <Text style={styles.emptyText}>
                  No messages yet. Start the conversation.
                </Text>
              </View>
            }
          />

          {errorText ? <Text style={styles.errorText}>{errorText}</Text> : null}

          {canSend ? (
            <View
              style={[
                styles.inputBar,
                { paddingBottom: Math.max(insets.bottom, 8) + 8 },
              ]}
            >
              <TextInput
                placeholder="Type a message"
                placeholderTextColor={theme.placeholder}
                style={[styles.input, { color: theme.text }]}
                value={input}
                onChangeText={setInput}
                multiline
                textAlignVertical="top"
                maxLength={1500}
              />
              <TouchableOpacity
                style={[styles.sendButton, isSending && styles.sendButtonDisabled]}
                disabled={isSending}
                onPress={sendMessage}
              >
                <Ionicons name="send" size={18} color="#FFFFFF" />
              </TouchableOpacity>
            </View>
          ) : (
            <View
              style={[
                styles.blockedBar,
                { paddingBottom: Math.max(insets.bottom, 8) + 8 },
              ]}
            >
              <Text style={styles.blockedText}>
                {isBlocked
                  ? "You cannot send messages to this user."
                  : "This user does not accept direct messages."}
              </Text>
            </View>
          )}
        </View>

        <ReportModal
          visible={reportModalVisible}
          onClose={() => {
            setReportModalVisible(false);
            setReportContext(null);
          }}
          onSubmit={handleReportSubmit}
        />
        <BottomSheet visible={menuOpen} onClose={closeMenu} height={320}>
          <View style={styles.menuSheet}>
            <Text style={styles.menuTitle}>Chat Options</Text>
            <TouchableOpacity style={styles.menuAction} onPress={handleClearChat} disabled={isClearing}>
              <Text style={styles.menuActionText}>{isClearing ? "Clearing..." : "Clear Chat"}</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.menuAction} onPress={handleDeleteConversation} disabled={isClearing}>
              <Text style={styles.menuActionText}>Delete Conversation</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.menuAction}
              onPress={() => {
                closeMenu();
                setReportContext({ type: "user", id: recipientId });
                setReportModalVisible(true);
              }}
            >
              <Text style={styles.menuActionText}>Report User</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.menuAction}
              onPress={() => {
                closeMenu();
                handleBlockUser();
              }}
            >
              <Text style={[styles.menuActionText, styles.menuActionDanger]}>Block User</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[styles.menuAction, styles.menuActionCancel]} onPress={closeMenu}>
              <Text style={styles.menuActionText}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </BottomSheet>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const getStyles = (theme: typeof Colors.light, isDark: boolean) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: theme.background,
    },
    shell: {
      flex: 1,
      width: "100%",
      alignSelf: "center",
      backgroundColor: theme.background,
    },
    wideShell: {
      maxWidth: 860,
      borderLeftWidth: 1,
      borderRightWidth: 1,
      borderColor: theme.border,
    },
    header: {
      flexDirection: "row",
      alignItems: "center",
      paddingHorizontal: 16,
      paddingVertical: 14,
      backgroundColor: theme.card,
      borderBottomWidth: 1,
      borderBottomColor: theme.border,
    },
    headerProfileButton: {
      flex: 1,
      flexDirection: "row",
      alignItems: "center",
      marginLeft: 12,
      minWidth: 0,
    },
    headerProfileButtonDisabled: {
      opacity: 0.72,
    },
    headerAvatar: {
      width: 36,
      height: 36,
      borderRadius: 18,
      marginRight: 10,
      backgroundColor: theme.border,
    },
    headerAvatarFallback: {
      width: 36,
      height: 36,
      borderRadius: 18,
      marginRight: 10,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: theme.softGreen,
      borderWidth: 1,
      borderColor: theme.border,
    },
    headerName: {
      flex: 1,
      fontSize: 17,
      fontWeight: "700",
      color: theme.text,
    },
    headerMenuButton: {
      padding: 6,
      marginLeft: 8,
    },
    menuSheet: {
      gap: 10,
      paddingBottom: 12,
    },
    menuTitle: {
      fontSize: 18,
      fontWeight: "800",
      color: theme.text,
      marginBottom: 4,
    },
    menuAction: {
      minHeight: 48,
      borderRadius: 14,
      paddingHorizontal: 14,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: theme.background,
      borderWidth: 1,
      borderColor: theme.border,
    },
    menuActionText: {
      fontSize: 15,
      fontWeight: "700",
      color: theme.text,
    },
    menuActionDanger: {
      color: theme.danger,
    },
    menuActionCancel: {
      backgroundColor: theme.card,
    },
    messagesContent: {
      paddingHorizontal: 16,
      paddingTop: 16,
      flexGrow: 1,
    },
    emptyState: {
      flex: 1,
      minHeight: 120,
      alignItems: "center",
      justifyContent: "center",
    },
    emptyText: {
      color: theme.mutedText,
      fontSize: 13,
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
    deletedBubble: {
      opacity: 0.9,
    },
    messageText: {
      fontSize: 15,
      color: theme.text,
    },
    myMessageText: {
      color: isDark ? theme.background : "#FFFFFF",
    },
    deletedMessageText: {
      fontStyle: "italic",
    },
    statusContainer: {
      flexDirection: "row",
      justifyContent: "flex-end",
      marginTop: 2,
      alignItems: "center",
      gap: 4,
    },
    sendingText: {
      color: "#D1FAE5",
      fontSize: 10,
      fontWeight: "700",
    },
    inputBar: {
      flexDirection: "row",
      alignItems: "flex-end",
      paddingHorizontal: 12,
      paddingTop: 10,
      backgroundColor: theme.card,
      borderTopWidth: 1,
      borderTopColor: theme.border,
    },
    input: {
      flex: 1,
      minHeight: 42,
      maxHeight: 130,
      backgroundColor: theme.background,
      borderRadius: 20,
      paddingHorizontal: 14,
      paddingTop: 10,
      paddingBottom: 10,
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
      marginBottom: 2,
    },
    sendButtonDisabled: {
      opacity: 0.5,
    },
    blockedBar: {
      paddingHorizontal: 16,
      paddingTop: 14,
      backgroundColor: theme.card,
      alignItems: "center",
      justifyContent: "center",
      borderTopWidth: 1,
      borderTopColor: theme.border,
    },
    blockedText: {
      color: theme.mutedText,
      fontSize: 14,
      fontWeight: "600",
      textAlign: "center",
    },
    errorText: {
      backgroundColor: isDark ? "rgba(239, 68, 68, 0.1)" : "#FEF2F2",
      color: theme.danger,
      paddingHorizontal: 12,
      paddingVertical: 8,
      fontSize: 12,
    },
  });
