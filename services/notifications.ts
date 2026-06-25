/**
 * services/notifications.ts — In-App Notifications Service
 *
 * Handles creating, fetching, marking read, and real-time subscription
 * for in-app notifications across all app features.
 *
 * SUPABASE SETUP REQUIRED:
 * ─────────────────────────
 * 1. Run migration: 20260515_notifications.sql
 *    Creates the `notifications` table.
 *
 * 2. Enable Realtime on notifications table:
 *    Dashboard → Database → Replication → toggle notifications ON
 *
 * 3. RLS policies (in migration):
 *    - SELECT: user can read only their own (user_id = auth.uid())
 *    - UPDATE: user can update only their own (user_id = auth.uid())
 *    - INSERT: authenticated users can insert (for server-side triggers or
 *              service-layer inserts)
 *    - DELETE: not allowed (notifications are permanent)
 */

import { supabase } from "@/utils/supabase";
import { isUserBlocked } from "@/services/safety";

// ─── Types ───────────────────────────────────────────────────────────────────

export type NotificationType =
  | "match_invite"
  | "invite_accepted"
  | "invite_rejected"
  | "match_joined"
  | "chat_message"
  | "venue_booking"
  | "booking_cancelled"
  | "match_reminder"
  | "match_completed"
  | "rating_pending";

export interface AppNotification {
  id: string;
  user_id: string;
  type: NotificationType;
  title: string;
  message: string;
  related_id: string | null;
  is_read: boolean;
  created_at: string;
}

export interface CreateNotificationPayload {
  userId: string;
  type: NotificationType;
  title: string;
  message: string;
  relatedId?: string | null;
}

// ─── Create Notification ─────────────────────────────────────────────────────

/**
 * Create a notification for a specific user.
 * Called from other services when events occur.
 */
export async function createNotification(payload: CreateNotificationPayload): Promise<{
  success: boolean;
  error: string | null;
}> {
  try {
    // Check if the sender (current user) and receiver (payload.userId) have a blocked relationship
    const { data: { user } } = await supabase.auth.getUser();
    if (user && user.id !== payload.userId) {
      const { data: blocked } = await isUserBlocked(payload.userId);
      if (blocked) {
        // Silently drop the notification without failing the calling process
        return { success: true, error: null };
      }
    }

    // Check user notification preferences
    const { data: settings } = await supabase
      .from("user_settings")
      .select("notify_messages, notify_match_invites, notify_match_updates")
      .eq("user_id", payload.userId)
      .maybeSingle();

    if (settings) {
      if (payload.type === "chat_message" && settings.notify_messages === false) {
        return { success: true, error: null };
      }
      if (payload.type === "match_invite" && settings.notify_match_invites === false) {
        return { success: true, error: null };
      }
      const matchUpdateTypes: NotificationType[] = [
        "match_joined", "invite_accepted", "invite_rejected", 
        "match_reminder", "match_completed", "venue_booking", 
        "booking_cancelled", "rating_pending"
      ];
      if (matchUpdateTypes.includes(payload.type) && settings.notify_match_updates === false) {
        return { success: true, error: null };
      }
    }

    if (__DEV__) {
      console.log("[NOTIFICATION_DEBUG] Inserting notification:", JSON.stringify({
        user_id: payload.userId,
        type: payload.type,
        title: payload.title,
        body: payload.message,
        related_match_id: payload.relatedId ?? null,
      }));
    }

    const { error } = await supabase.from("notifications").insert({
      user_id: payload.userId,
      type: payload.type,
      title: payload.title,
      body: payload.message,
      related_match_id: payload.relatedId ?? null,
      is_read: false,
    });

    if (error) {
      if (__DEV__) {
        console.error("[NOTIFICATION_DEBUG] Insert failed:", JSON.stringify(error));
      }
      return { success: false, error: error.message };
    }
    return { success: true, error: null };
  } catch (err: any) {
    console.error("[notifications] Create error:", err);
    return { success: false, error: err?.message || "Failed to create notification" };
  }
}

// ─── Get User Notifications ──────────────────────────────────────────────────

/**
 * Fetch all notifications for the current user, ordered by newest first.
 */
export async function getUserNotifications(): Promise<{
  notifications: AppNotification[];
  error: string | null;
}> {
  try {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return { notifications: [], error: "Not authenticated" };

    const { data, error } = await supabase
      .from("notifications")
      .select("*")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(100);

    if (error) return { notifications: [], error: error.message };

    const mapped = (data ?? []).map((row: any) => ({
      id: row.id,
      user_id: row.user_id,
      type: row.type,
      title: row.title,
      message: row.body,
      related_id: row.related_match_id,
      is_read: row.is_read,
      created_at: row.created_at,
    }));

    return { notifications: mapped as AppNotification[], error: null };
  } catch (err: any) {
    return { notifications: [], error: err?.message || "Failed to load notifications" };
  }
}

// ─── Mark As Read ────────────────────────────────────────────────────────────

/**
 * Mark a single notification as read.
 */
export async function markNotificationAsRead(notificationId: string): Promise<{
  success: boolean;
  error: string | null;
}> {
  try {
    const { error } = await supabase
      .from("notifications")
      .update({ is_read: true })
      .eq("id", notificationId);

    if (error) return { success: false, error: error.message };
    return { success: true, error: null };
  } catch (err: any) {
    return { success: false, error: err?.message || "Failed to mark as read" };
  }
}

// ─── Mark All As Read ────────────────────────────────────────────────────────

/**
 * Mark all of the current user's notifications as read.
 */
export async function markAllNotificationsAsRead(): Promise<{
  success: boolean;
  error: string | null;
}> {
  try {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return { success: false, error: "Not authenticated" };

    const { error } = await supabase
      .from("notifications")
      .update({ is_read: true })
      .eq("user_id", user.id)
      .eq("is_read", false);

    if (error) return { success: false, error: error.message };
    return { success: true, error: null };
  } catch (err: any) {
    return { success: false, error: err?.message || "Failed to mark all as read" };
  }
}

// ─── Get Unread Count ────────────────────────────────────────────────────────

/**
 * Get the count of unread notifications for the current user.
 */
export async function getUnreadNotificationCount(): Promise<number> {
  try {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return 0;

    const { count, error } = await supabase
      .from("notifications")
      .select("id", { count: "exact", head: true })
      .eq("user_id", user.id)
      .eq("is_read", false);

    if (error) return 0;
    return count ?? 0;
  } catch {
    return 0;
  }
}

// ─── Realtime Subscription ───────────────────────────────────────────────────

/**
 * Subscribe to new notifications for a specific user.
 * Returns an unsubscribe function.
 *
 * Requires Realtime to be enabled on the notifications table:
 * Dashboard → Database → Replication → toggle notifications ON
 */
export function subscribeToNotifications(
  userId: string,
  callback: (notification: AppNotification) => void
): () => void {
  const channelName = `notifications-${userId}`;

  // Remove any stale channel to avoid "cannot add callbacks after subscribe()" error
  const existing = supabase.getChannels().find(
    (c) => c.topic === `realtime:${channelName}`
  );
  if (existing) {
    void supabase.removeChannel(existing);
  }

  const channel = supabase
    .channel(channelName)
    .on(
      "postgres_changes" as any,
      {
        event: "INSERT",
        schema: "public",
        table: "notifications",
        filter: `user_id=eq.${userId}`,
      },
      (payload: any) => {
        if (payload.new) {
          const row = payload.new;
          const mappedNotification: AppNotification = {
            id: row.id,
            user_id: row.user_id,
            type: row.type,
            title: row.title,
            message: row.body,
            related_id: row.related_match_id,
            is_read: row.is_read,
            created_at: row.created_at,
          };
          callback(mappedNotification);
        }
      }
    )
    .subscribe();

  return () => {
    supabase.removeChannel(channel);
  };
}

// ─── Notification Helpers ────────────────────────────────────────────────────

/**
 * Get the icon name and color for a notification type.
 */
export function getNotificationIcon(type: NotificationType): {
  icon: string;
  color: string;
  bgColor: string;
} {
  switch (type) {
    case "match_invite":
      return { icon: "mail-outline", color: "#0EA5E9", bgColor: "#E0F2FE" };
    case "invite_accepted":
      return { icon: "checkmark-circle-outline", color: "#16A34A", bgColor: "#DCFCE7" };
    case "invite_rejected":
      return { icon: "close-circle-outline", color: "#DC2626", bgColor: "#FEE2E2" };
    case "match_joined":
      return { icon: "people-outline", color: "#16A34A", bgColor: "#ECFDF5" };
    case "chat_message":
      return { icon: "chatbubble-outline", color: "#6366F1", bgColor: "#EEF2FF" };
    case "venue_booking":
      return { icon: "location-outline", color: "#EC4899", bgColor: "#FCE7F3" };
    case "booking_cancelled":
      return { icon: "close-outline", color: "#DC2626", bgColor: "#FEE2E2" };
    case "match_reminder":
      return { icon: "alarm-outline", color: "#F59E0B", bgColor: "#FEF3C7" };
    case "match_completed":
      return { icon: "trophy-outline", color: "#16A34A", bgColor: "#DCFCE7" };
    case "rating_pending":
      return { icon: "star-outline", color: "#F59E0B", bgColor: "#FFFBEB" };
    default:
      return { icon: "notifications-outline", color: "#64748B", bgColor: "#F1F5F9" };
  }
}

/**
 * Get the navigation target for a notification type.
 */
export function getNotificationRoute(
  type: NotificationType,
  relatedId: string | null
): string | null {
  if (!relatedId) return null;

  switch (type) {
    case "match_invite":
    case "invite_accepted":
    case "invite_rejected":
    case "match_joined":
    case "match_reminder":
      return `/match/${relatedId}`;
    case "match_completed":
      return `/live-match/${relatedId}`;
    case "rating_pending":
      return `/rate-match/${relatedId}`;
    case "venue_booking":
    case "booking_cancelled":
      return "/my-bookings";
    case "chat_message":
      return `/chat/${relatedId}`;
    default:
      return null;
  }
}

/**
 * Format time ago string from ISO date.
 */
export function formatTimeAgo(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(iso).toLocaleDateString();
}
