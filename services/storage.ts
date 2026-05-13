import { supabase } from "@/utils/supabase";
import * as FileSystem from 'expo-file-system';
import { decode } from 'base64-arraybuffer';

export async function uploadAvatar(userId: string, fileUri: string) {
  try {
    const base64 = await FileSystem.readAsStringAsync(fileUri, { encoding: "base64" });
    const arrayBuffer = decode(base64);
    const fileName = `${userId}/${Date.now()}.jpg`;

    const { data, error } = await supabase.storage
      .from('avatars')
      .upload(fileName, arrayBuffer, {
        contentType: 'image/jpeg',
        upsert: true
      });

    if (error) throw error;

    const { data: { publicUrl } } = supabase.storage
      .from('avatars')
      .getPublicUrl(fileName);

    // Update profile with new avatar URL
    await supabase
      .from('profiles')
      .update({ avatar_url: publicUrl })
      .eq('id', userId);

    return { publicUrl, error: null };
  } catch (err: any) {
    return { publicUrl: null, error: err };
  }
}
