import { supabase } from "./supabase.js";

const BUCKET = "proofs";
const MAX_BYTES = 8 * 1024 * 1024;

/**
 * Upload a proof photo into the user's private folder.
 * Returns the photo record to append to the entry's photos array.
 */
export async function uploadProofPhoto(userId, entryDate, stepId, file) {
  if (!file.type.startsWith("image/")) {
    throw new Error("Please choose an image file.");
  }
  if (file.size > MAX_BYTES) {
    throw new Error("Image is too large (max 8 MB).");
  }
  const ext = (file.name.split(".").pop() || "jpg").toLowerCase();
  const path = `${userId}/${entryDate}/${stepId}-${Date.now()}.${ext}`;

  const { error } = await supabase.storage.from(BUCKET).upload(path, file, {
    contentType: file.type,
    upsert: false,
  });
  if (error) throw error;

  return {
    path,
    step_id: stepId,
    taken_at: new Date().toISOString(),
  };
}

/** Resolve signed URLs for a list of photo records (private bucket). */
export async function signPhotoUrls(photos) {
  if (!photos?.length) return [];
  const { data, error } = await supabase.storage
    .from(BUCKET)
    .createSignedUrls(
      photos.map((p) => p.path),
      60 * 60
    );
  if (error) throw error;
  return photos.map((photo, i) => ({
    ...photo,
    url: data[i]?.signedUrl || null,
  }));
}
