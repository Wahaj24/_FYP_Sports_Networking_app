import { supabase } from "@/utils/supabase";
import * as FileSystem from 'expo-file-system/legacy';
import { decode } from 'base64-arraybuffer';

export type ProfileImageType = "avatar" | "cover";

function getProfileImagePath(userId: string, type: ProfileImageType) {
  return `${userId}/${type}.jpg`;
}

function isMissingStorageObjectError(error: any) {
  const message = String(error?.message ?? "").toLowerCase();
  const statusCode = String(error?.statusCode ?? error?.status ?? "");
  return (
    statusCode === "404" ||
    message.includes("not found") ||
    message.includes("does not exist") ||
    message.includes("not exist")
  );
}

export async function uploadProfileImage(
  userId: string,
  fileUri: string,
  type: ProfileImageType
) {
  try {
    if (!userId) {
      throw new Error("User is required for image upload.");
    }
    if (!fileUri) {
      throw new Error("Image file is required.");
    }

    const base64 = await FileSystem.readAsStringAsync(fileUri, {
      encoding: "base64",
    });
    const arrayBuffer = decode(base64);
    const fileName = getProfileImagePath(userId, type);

    const { error } = await supabase.storage
      .from("avatars")
      .upload(fileName, arrayBuffer, {
        contentType: "image/jpeg",
        upsert: true,
      });

    if (error) throw error;

    const {
      data: { publicUrl },
    } = supabase.storage.from("avatars").getPublicUrl(fileName);

    return { publicUrl, error: null };
  } catch (err: any) {
    return { publicUrl: null, error: err };
  }
}

export async function deleteProfileImage(userId: string, type: ProfileImageType) {
  try {
    if (!userId) {
      throw new Error("User is required for image removal.");
    }

    const fileName = getProfileImagePath(userId, type);
    const { error } = await supabase.storage.from("avatars").remove([fileName]);

    if (error && !isMissingStorageObjectError(error)) throw error;

    return { error: null };
  } catch (err: any) {
    return { error: err };
  }
}

export async function uploadAvatar(userId: string, fileUri: string) {
  try {
    const { publicUrl, error } = await uploadProfileImage(
      userId,
      fileUri,
      "avatar"
    );
    if (error) throw error;
    if (!publicUrl) throw new Error("Avatar upload failed.");

    const { error: updateError } = await supabase
      .from("profiles")
      .update({ avatar_url: publicUrl })
      .eq("id", userId);

    if (updateError) throw updateError;

    return { publicUrl, error: null };
  } catch (err: any) {
    return { publicUrl: null, error: err };
  }
}
