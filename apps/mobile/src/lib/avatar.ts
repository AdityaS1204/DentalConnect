import { uploadMyAvatar, type DentalConnectClient } from '@dc/shared';
import * as ImagePicker from 'expo-image-picker';

/**
 * Lets the user pick (and square-crop) a profile photo, then uploads it to the
 * `avatars` bucket and saves it on their profile. Resolves to the new public
 * URL, or null if the user cancelled. The system photo picker needs no
 * runtime permission prompt.
 */
export async function pickAndUploadAvatar(client: DentalConnectClient): Promise<string | null> {
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsEditing: true,
    aspect: [1, 1],
    quality: 0.7,
  });
  if (result.canceled || !result.assets?.length) return null;

  const asset = result.assets[0]!;
  // RN fetch reads local file:// / content:// URIs; Supabase Storage wants an ArrayBuffer in RN.
  const body = await (await fetch(asset.uri)).arrayBuffer();
  return uploadMyAvatar(client, { body, contentType: asset.mimeType ?? 'image/jpeg' });
}
