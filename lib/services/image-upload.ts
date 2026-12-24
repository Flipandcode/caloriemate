/**
 * Food image upload service — CLIENT SIDE.
 * Uploads to Supabase Storage bucket food-images under {userId}/{date}/{uuid}.{ext}
 */

import { createClient } from "@/lib/supabase/client";

const BUCKET = "food-images";
const MAX_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB
const ALLOWED_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;

export type AllowedMimeType = (typeof ALLOWED_TYPES)[number];

export interface UploadResult {
  path: string;
  signedUrl: string;
}

function ext(mimeType: string): string {
  if (mimeType === "image/png")  return "png";
  if (mimeType === "image/webp") return "webp";
  return "jpg";
}

export async function uploadFoodImage(
  file: File,
  userId: string,
  date: string,
): Promise<UploadResult> {
  if (!ALLOWED_TYPES.includes(file.type as AllowedMimeType)) {
    throw new Error("Only JPEG, PNG and WebP images are allowed.");
  }
  if (file.size > MAX_SIZE_BYTES) {
    throw new Error("Image must be 10 MB or smaller.");
  }

  const uuid = crypto.randomUUID();
  const path = `${userId}/${date}/${uuid}.${ext(file.type)}`;

  const supabase = createClient();
  const { error } = await supabase.storage
    .from(BUCKET)
    .upload(path, file, { contentType: file.type, upsert: false });

  if (error) throw new Error(`Upload failed: ${error.message}`);

  const { data: signedData } = await supabase.storage
    .from(BUCKET)
    .createSignedUrl(path, 3600); // 1 hour

  return { path, signedUrl: signedData?.signedUrl ?? "" };
}

export async function deleteFoodImage(path: string): Promise<void> {
  const supabase = createClient();
  await supabase.storage.from(BUCKET).remove([path]);
}

/** Convert a File to base64 string (without data: prefix). */
export async function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result as string;
      resolve(result.split(",")[1] ?? "");
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}
