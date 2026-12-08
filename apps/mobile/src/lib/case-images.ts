import { CASE_IMAGE_MAX_BYTES } from '@dc/shared';
import * as ImagePicker from 'expo-image-picker';
import { describeFunctionError } from './uploads';
import { supabase } from './supabase';

/** A clinical photo / X-ray picked on the device, not yet uploaded. */
export interface CaseImage {
  uri: string;
  mimeType: 'image/jpeg' | 'image/png';
  size?: number;
}

export type CaseImageKind = 'photo' | 'xray';

export interface CaseAttachment {
  kind: CaseImageKind;
  key: string;
  /** Short-lived signed URL (re-fetched each time the case is opened). */
  url: string;
}

/** Normalises the picker's MIME type; null for formats R2 uploads don't accept. */
export function caseImageMime(asset: { mimeType?: string | null; uri: string }): CaseImage['mimeType'] | null {
  const type = (asset.mimeType ?? '').toLowerCase();
  if (type === 'image/jpeg' || type === 'image/jpg') return 'image/jpeg';
  if (type === 'image/png') return 'image/png';
  if (!type) {
    if (/\.jpe?g$/i.test(asset.uri)) return 'image/jpeg';
    if (/\.png$/i.test(asset.uri)) return 'image/png';
  }
  return null;
}

/**
 * Opens the library for up to `limit` images. Returns the usable images and a
 * message for any that were skipped (wrong format / too large).
 */
export async function pickCaseImages(limit: number): Promise<{ images: CaseImage[]; skipped: string | null }> {
  if (limit <= 0) return { images: [], skipped: null };
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsMultipleSelection: true,
    selectionLimit: limit,
    quality: 0.7,
    // iOS: hand back JPEG instead of HEIC.
    preferredAssetRepresentationMode: ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
  });
  if (result.canceled) return { images: [], skipped: null };

  const images: CaseImage[] = [];
  let badType = 0;
  let tooBig = 0;
  for (const asset of result.assets.slice(0, limit)) {
    const mimeType = caseImageMime(asset);
    if (!mimeType) badType++;
    else if (asset.fileSize != null && asset.fileSize > CASE_IMAGE_MAX_BYTES) tooBig++;
    else images.push({ uri: asset.uri, mimeType, size: asset.fileSize ?? undefined });
  }
  const notes = [
    badType ? `${badType} not JPG/PNG` : null,
    tooBig ? `${tooBig} larger than 6 MB` : null,
  ].filter(Boolean);
  return { images, skipped: notes.length ? `Skipped ${notes.join(', ')}.` : null };
}

/** Uploads one case image to the private R2 bucket; returns its object key. */
export async function uploadCaseImage(image: CaseImage): Promise<string> {
  if (!supabase) throw new Error('Supabase is not configured.');
  const { data, error } = await supabase.functions.invoke<{ uploadUrl: string; key: string }>('r2-presign', {
    body: { purpose: 'case', contentType: image.mimeType },
  });
  if (error) throw await describeFunctionError(error);
  if (!data?.uploadUrl) throw new Error('Could not get an upload URL.');

  // Same read path as verification documents (RN fetch -> Blob), proven against R2.
  const file = await (await fetch(image.uri)).blob();
  const res = await fetch(data.uploadUrl, {
    method: 'PUT',
    headers: { 'Content-Type': image.mimeType },
    body: file,
  });
  if (!res.ok) throw new Error(`Image upload failed (HTTP ${res.status}).`);
  return data.key;
}

/** Uploads images one by one (keeps memory low), reporting progress. */
export async function uploadCaseImages(
  images: CaseImage[],
  onProgress?: (done: number, total: number) => void,
): Promise<string[]> {
  const keys: string[] = [];
  for (const img of images) {
    onProgress?.(keys.length, images.length);
    keys.push(await uploadCaseImage(img));
  }
  onProgress?.(keys.length, images.length);
  return keys;
}

/** Signed view links for a consultation's photos / X-rays (empty if no access). */
export async function fetchCaseAttachments(requestId: string): Promise<CaseAttachment[]> {
  if (!supabase) return [];
  const { data, error } = await supabase.functions.invoke<{ attachments: CaseAttachment[] }>('r2-presign', {
    body: { action: 'view', requestId },
  });
  if (error) throw await describeFunctionError(error, 'Could not load attachments');
  return data?.attachments ?? [];
}
