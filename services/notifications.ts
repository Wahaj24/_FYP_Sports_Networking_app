import { supabase } from "@/utils/supabase";

export type AppNotification = {
  id: string;
  user_id: string;
  type: string;
  title: string;
  body: string;
  related_match_id: string | null;
  is_read: boolean;
  created_at: string;
};

export async function getMyNotifications() {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { data: [], error: new Error("Not logged in") };

  return supabase
    .from("notifications")
    .select("*")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false })
    .limit(50);
}

export async function markAsRead(id: string) {
  return supabase
    .from("notifications")
    .update({ is_read: true })
    .eq("id", id);
}

export async function markAllAsRead() {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: new Error("Not logged in") };

  return supabase
    .from("notifications")
    .update({ is_read: true })
    .eq("user_id", user.id)
    .eq("is_read", false);
}
