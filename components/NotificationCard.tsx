import {
  type AppNotification,
  getNotificationIcon,
  formatTimeAgo,
} from "@/services/notifications";
import { Ionicons } from "@expo/vector-icons";
import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { useTheme } from "@/constants/theme";
import CardWrapper from "./ui/CardWrapper";

interface NotificationCardProps {
  notification: AppNotification;
  onPress: () => void;
}

export default function NotificationCard({ notification, onPress }: NotificationCardProps) {
  const { theme, typography, isDark } = useTheme();
  const { icon, color, bgColor } = getNotificationIcon(notification.type);
  const isUnread = !notification.is_read;

  return (
    <CardWrapper
      onPress={onPress}
      style={[
        styles.card,
        isUnread ? {
          backgroundColor: isDark ? 'rgba(22, 163, 74, 0.05)' : "#F0FFF4",
          borderColor: theme.primary,
        } : undefined,
      ] as any}
    >
      {/* Unread dot */}
      {isUnread && <View style={[styles.unreadDot, { backgroundColor: theme.primary }]} />}

      {/* Icon backdrop */}
      <View style={[styles.iconCircle, { backgroundColor: isDark ? 'rgba(22, 163, 74, 0.15)' : bgColor }]}>
        <Ionicons name={icon as any} size={20} color={isDark ? theme.primary : color} />
      </View>

      {/* Content */}
      <View style={styles.content}>
        <Text style={[typography.bodyMD, { color: theme.text, fontWeight: isUnread ? "800" : "600" }]} numberOfLines={1}>
          {notification.title}
        </Text>
        <Text style={[typography.caption, { color: theme.mutedText, marginTop: 2, lineHeight: 16 }]} numberOfLines={2}>
          {notification.message}
        </Text>
        <Text style={[typography.caption, { color: theme.mutedText, fontSize: 10, marginTop: 4 }]}>
          {formatTimeAgo(notification.created_at)}
        </Text>
      </View>

      {/* Chevron */}
      {notification.related_id && (
        <Ionicons name="chevron-forward" size={16} color={theme.placeholder} style={{ marginLeft: 4 }} />
      )}
    </CardWrapper>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: "row",
    alignItems: "center",
    marginHorizontal: 16,
    marginBottom: 8,
    padding: 12,
    position: 'relative',
  },
  unreadDot: {
    position: "absolute",
    top: 14,
    left: 10,
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  iconCircle: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 12,
    marginLeft: 6,
  },
  content: {
    flex: 1,
  },
});
