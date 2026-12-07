// SDK 58 moved uploadAsync / FileSystemUploadType to the legacy entry point;
// the new File/Directory API has no equivalent one-shot presigned PUT helper.
import * as FileSystem from 'expo-file-system/legacy';
import { supabase } from './supabase';

export interface PickedDocument {
  uri: string;
  name: string;
  mimeType: string;
  size?: number;
}

/** 5 MB cap, matching the onboarding design. */
export const MAX_DOCUMENT_BYTES = 5 * 1024 * 1024;

interface PresignResponse {
  uploadUrl: string;
  publicUrl: string;
  key: string;
}

/**
 * Uploads a verification document to Cloudflare R2 via the `r2-presign` Edge
 * Function (which mints a short-lived presigned PUT URL) and returns the public
 * URL to persist. supabase-js attaches the user's JWT to the function call.
 */
export async function uploadVerificationDocument(doc: PickedDocument): Promise<string> {
  if (!supabase) throw new Error('Supabase is not configured.');
  if (doc.size != null && doc.size > MAX_DOCUMENT_BYTES) {
    throw new Error('File is larger than 5 MB.');
  }

  const { data, error } = await supabase.functions.invoke<PresignResponse>('r2-presign', {
    body: { fileName: doc.name, contentType: doc.mimeType },
  });
  if (error) throw error;
  if (!data?.uploadUrl) throw new Error('Could not get an upload URL.');

  const result = await FileSystem.uploadAsync(data.uploadUrl, doc.uri, {
    httpMethod: 'PUT',
    uploadType: FileSystem.FileSystemUploadType.BINARY_CONTENT,
    headers: { 'Content-Type': doc.mimeType },
  });
  if (result.status < 200 || result.status >= 300) {
    throw new Error(`Upload failed (HTTP ${result.status}).`);
  }
  return data.publicUrl;
}
