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

interface NotificationCardProps {
  notification: AppNotification;
  onPress: () => void;
}

export default function NotificationCard({ notification, onPress }: NotificationCardProps) {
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
      <View style={[styles.iconCircle, { backgroundColor: bgColor }]}>
        <Ionicons name={icon as any} size={20} color={color} />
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
        <Ionicons name="chevron-forward" size={16} color="#CBD5E1" style={{ marginLeft: 4 }} />
      )}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    marginHorizontal: 16,
    marginBottom: 8,
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: "#E5E7EB",
  },
  cardUnread: {
    backgroundColor: "#F0FFF4",
    borderColor: "#BBF7D0",
  },
  unreadDot: {
    position: "absolute",
    top: 14,
    left: 10,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: "#16A34A",
  },
  iconCircle: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 12,
  },
  content: {
    flex: 1,
  },
  title: {
    fontSize: 14,
    fontWeight: "600",
    color: "#334155",
    marginBottom: 2,
  },
  titleUnread: {
    fontWeight: "800",
    color: "#0F172A",
  },
  message: {
    fontSize: 12,
    color: "#64748B",
    lineHeight: 17,
  },
  time: {
    fontSize: 11,
    color: "#94A3B8",
    marginTop: 3,
  },
});
