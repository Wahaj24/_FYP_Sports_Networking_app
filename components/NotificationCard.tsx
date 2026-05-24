/**
 * NotificationCard — Renders a single in-app notification.
 *
 * Shows icon based on type, title, message, time ago,
 * and read/unread state. Tapping navigates to related content.
 */

import {
  type AppNotification,
  getNotificationIcon,
  formatTimeAgo,
} from "@/services/notifications";
import { Ionicons } from "@expo/vector-icons";
import React from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { useTheme } from "@/constants/theme";

interface NotificationCardProps {
  notification: AppNotification;
  onPress: () => void;
}

export default function NotificationCard({ notification, onPress }: NotificationCardProps) {
  const { theme, isDark } = useTheme();
  const styles = getStyles(theme, isDark);
  const { icon, color, bgColor } = getNotificationIcon(notification.type);
  const isUnread = !notification.is_read;

  return (
    <TouchableOpacity
      style={[styles.card, isUnread && styles.cardUnread]}
      activeOpacity={0.7}
      onPress={onPress}
    >
      {/* Unread dot */}
      {isUnread && <View style={styles.unreadDot} />}

      {/* Icon */}
      <View style={[styles.iconCircle, { backgroundColor: isDark ? 'rgba(22, 163, 74, 0.15)' : bgColor }]}>
        <Ionicons name={icon as any} size={20} color={isDark ? theme.primary : color} />
      </View>

      {/* Content */}
      <View style={styles.content}>
        <Text style={[styles.title, isUnread && styles.titleUnread]} numberOfLines={1}>
          {notification.title}
        </Text>
        <Text style={styles.message} numberOfLines={2}>
          {notification.message}
        </Text>
        <Text style={styles.time}>{formatTimeAgo(notification.created_at)}</Text>
      </View>

      {/* Chevron */}
      {notification.related_id && (
        <Ionicons name="chevron-forward" size={16} color={theme.placeholder} style={{ marginLeft: 4 }} />
      )}
    </TouchableOpacity>
  );
}

const getStyles = (theme: any, isDark: boolean) => StyleSheet.create({
  card: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: theme.card,
    marginHorizontal: 16,
    marginBottom: 8,
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: theme.border,
  },
  cardUnread: {
    backgroundColor: isDark ? 'rgba(22, 163, 74, 0.15)' : "#F0FFF4",
    borderColor: theme.primary,
  },
  unreadDot: {
    position: "absolute",
    top: 14,
    left: 10,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: theme.primary,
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
  title: {
    fontSize: 14,
    fontWeight: "600",
    color: theme.text,
    marginBottom: 2,
  },
  titleUnread: {
    fontWeight: "800",
    color: theme.text,
  },
  message: {
    fontSize: 12,
    color: theme.mutedText,
    lineHeight: 17,
  },
  time: {
    fontSize: 11,
    color: theme.mutedText,
    marginTop: 3,
  },
});
