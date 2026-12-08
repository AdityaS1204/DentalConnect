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
  key: string;
}

/**
 * supabase-js reports any non-2xx Edge Function reply as a generic "Edge
 * Function returned a non-2xx status code"; the function's real response is on
 * `error.context`. Pull out its status and `{ error }` body so the actual reason
 * (bad session, file type, missing secret, ...) reaches the user and the logs.
 */
export async function describeFunctionError(
  error: Error,
  what = 'Could not get an upload URL',
): Promise<Error> {
  const res = (error as { context?: unknown }).context;
  if (!(res instanceof Response)) return error;
  let reason = '';
  try {
    const body = (await res.clone().json()) as { error?: string; message?: string };
    reason = body.error ?? body.message ?? '';
  } catch {
    reason = await res.text().catch(() => '');
  }
  console.warn('[uploads] r2-presign failed', res.status, reason);
  return new Error(`${what} (HTTP ${res.status})${reason ? `: ${reason}` : ''}`);
}

/**
 * Uploads a verification document to Cloudflare R2 via the `r2-presign` Edge
 * Function (which mints a short-lived presigned PUT URL) and returns the private
 * object key to persist. supabase-js attaches the user's JWT to the function call.
 */
export async function uploadVerificationDocument(doc: PickedDocument): Promise<string> {
  if (!supabase) throw new Error('Supabase is not configured.');
  if (doc.size != null && doc.size > MAX_DOCUMENT_BYTES) {
    throw new Error('File is larger than 5 MB.');
  }

  const { data, error } = await supabase.functions.invoke<PresignResponse>('r2-presign', {
    body: { fileName: doc.name, contentType: doc.mimeType },
  });
  if (error) throw await describeFunctionError(error);
  if (!data?.uploadUrl) throw new Error('Could not get an upload URL.');

  // Read the picked file with React Native's fetch, not expo-file-system: in
  // Expo Go the DocumentPicker copy lives in the host app's shared cache, which
  // Expo Go's scoped FilePermissionService marks unreadable ("isn't readable").
  // RN's BlobModule reads local URIs via the ContentResolver instead.
  let file: Blob;
  try {
    file = await (await fetch(doc.uri)).blob();
  } catch (e) {
    throw new Error(
      `Could not read the selected file: ${e instanceof Error ? e.message : String(e)}`,
    );
  }

  const res = await fetch(data.uploadUrl, {
    method: 'PUT',
    headers: { 'Content-Type': doc.mimeType },
    body: file,
  });
  if (!res.ok) {
    throw new Error(`Upload failed (HTTP ${res.status}).`);
  }
  return data.key;
}
