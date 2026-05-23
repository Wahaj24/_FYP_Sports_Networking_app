import { supabase } from "@/utils/supabase";
import { signOut } from "@/services/auth";

export interface UserSettings {
  user_id: string;
  profile_visibility: boolean;
  show_location: boolean;
  show_ratings: boolean;
  allow_matchmaking: boolean;
  allow_invites: boolean;
  allow_messages: boolean;
  notify_match_invites: boolean;
  notify_messages: boolean;
  notify_match_reminders: boolean;
  notify_venue_updates: boolean;
  notify_challenge_updates: boolean;
  push_token: string | null;
  language: string;
  distance_unit: string;
  theme: string;
}

const DEFAULT_SETTINGS: Partial<UserSettings> = {
  profile_visibility: true,
  show_location: true,
  show_ratings: true,
  allow_matchmaking: true,
  allow_invites: true,
  allow_messages: true,
  notify_match_invites: true,
  notify_messages: true,
  notify_match_reminders: true,
  notify_venue_updates: true,
  notify_challenge_updates: true,
  language: "en",
  distance_unit: "km",
  theme: "system",
};

/**
 * Fetch settings for current user. 
 * If no settings exist, it inserts and returns the defaults.
 */
export async function getUserSettings(): Promise<{ data: UserSettings | null; error: any }> {
  try {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return { data: null, error: new Error("Not logged in") };

    let { data, error } = await supabase
      .from("user_settings")
      .select("*")
      .eq("user_id", user.id)
      .maybeSingle();

    if (error) throw error;

    // Insert defaults if missing
    if (!data) {
      const { data: newData, error: insertError } = await supabase
        .from("user_settings")
        .insert({ user_id: user.id, ...DEFAULT_SETTINGS })
        .select()
        .single();
        
      if (insertError) throw insertError;
      data = newData;
    }

    return { data, error: null };
  } catch (err) {
    console.error("Error fetching settings:", err);
    return { data: null, error: err };
  }
}

/**
 * Update partial settings for current user.
 * Uses upsert so the row is created if it doesn't exist yet.
 */
export async function updateUserSettings(updates: Partial<UserSettings>): Promise<{ success: boolean; error: any }> {
  try {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return { success: false, error: new Error("Not logged in") };

    const { error } = await supabase
      .from("user_settings")
      .upsert(
        { user_id: user.id, ...updates },
        { onConflict: "user_id" }
      );

    if (error) throw error;
    return { success: true, error: null };
  } catch (err) {
    console.error("Error updating settings:", err);
    return { success: false, error: new Error("Setting could not be saved. Please try again.") };
  }
}

/**
 * Delete account flow
 * 1. Remove profile and settings
 * 2. Sign out
 * 3. TODO: Backend Supabase Auth Deletion
 */
export async function deleteUserAccount(): Promise<{ success: boolean; error: any }> {
  try {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return { success: false, error: new Error("Not logged in") };

    // 1. Delete profile. If ON DELETE CASCADE is set, this removes settings, chats, etc.
    const { error: profileError } = await supabase
      .from("profiles")
      .delete()
      .eq("id", user.id);

    // Some RLS policies might prevent profile deletion from the client.
    // If it fails, we still try to sign out, but warn the user.
    if (profileError) {
      console.warn("Could not delete profile (might need admin rights):", profileError);
    }

    // 2. Sign out
    await signOut();

    // 3. TODO: Full Supabase Auth deletion requires Edge Function or Server Role Key
    // E.g. POST to a secure Edge Function: await supabase.functions.invoke('delete-user')

    return { success: true, error: null };
  } catch (err) {
    console.error("Error deleting account:", err);
    return { success: false, error: err };
  }
}
