import { uploadMyAvatar, type DentalConnectClient } from '@dc/shared';
import * as ImagePicker from 'expo-image-picker';
import { base64ToArrayBuffer } from './base64';

/**
 * Lets the user pick (and square-crop) a profile photo, then uploads it to the
 * `avatars` bucket and saves it on their profile. Resolves to the new public
 * URL, or null if the user cancelled.
 *
 * The picker returns the image as base64, which we decode to an ArrayBuffer
 * (Supabase's documented React Native path). Reading the file URI with
 * `fetch(uri).arrayBuffer()` silently produced a 14-byte body in Expo Go.
 */
export async function pickAndUploadAvatar(client: DentalConnectClient): Promise<string | null> {
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsEditing: true,
    aspect: [1, 1],
    quality: 0.7,
    base64: true,
  });
  if (result.canceled || !result.assets?.length) return null;

  const asset = result.assets[0]!;
  if (!asset.base64) throw new Error('Could not read the selected photo. Try another image.');

  const body = base64ToArrayBuffer(asset.base64);
  return uploadMyAvatar(client, { body, contentType: asset.mimeType ?? 'image/jpeg' });
}
