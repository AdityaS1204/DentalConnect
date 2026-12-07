import type { DentalConnectClient } from '../client';
import type { ClinicEditablePatch, ConsultantEditablePatch } from '../schemas/profile';
import type { ClinicProfileRow, ConsultantProfileRow, ProfileRow } from '../types/database';

/** Public-read Supabase Storage bucket for profile photos (see migration 20261209120000). */
export const AVATARS_BUCKET = 'avatars';
export const AVATAR_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
const MIN_AVATAR_BYTES = 256;
/** Max profile photo size: 6 MB. Must match the `avatars` bucket file_size_limit (migration 20261209130000). */
export const AVATAR_MAX_BYTES = 6 * 1024 * 1024;

const NOT_SAVED = 'Your changes were not saved: no profile found for this account.';

async function requireUserId(client: DentalConnectClient): Promise<string> {
  const {
    data: { user },
  } = await client.auth.getUser();
  if (!user) throw new Error('Not signed in');
  return user.id;
}

function assertUpdated(result: { data: unknown[] | null; error: unknown }): void {
  if (result.error) throw result.error;
  if (!result.data || result.data.length === 0) throw new Error(NOT_SAVED);
}

export async function getMyConsultantProfile(
  client: DentalConnectClient,
): Promise<ConsultantProfileRow | null> {
  const {
    data: { user },
  } = await client.auth.getUser();
  if (!user) return null;
  const { data, error } = await client
    .from('consultant_profiles')
    .select('*')
    .eq('profile_id', user.id)
    .maybeSingle();
  if (error) throw error;
  return data;
}

export async function getMyClinicProfile(client: DentalConnectClient): Promise<ClinicProfileRow | null> {
  const {
    data: { user },
  } = await client.auth.getUser();
  if (!user) return null;
  const { data, error } = await client
    .from('clinic_profiles')
    .select('*')
    .eq('profile_id', user.id)
    .maybeSingle();
  if (error) throw error;
  return data;
}

export async function updateMyProfile(
  client: DentalConnectClient,
  patch: Partial<Pick<ProfileRow, 'full_name' | 'avatar_url'>>,
): Promise<void> {
  const userId = await requireUserId(client);
  assertUpdated(await client.from('profiles').update(patch).eq('id', userId).select('id'));
}

export async function updateMyConsultantProfile(
  client: DentalConnectClient,
  patch: ConsultantEditablePatch,
): Promise<void> {
  const userId = await requireUserId(client);
  assertUpdated(
    await client.from('consultant_profiles').update(patch).eq('profile_id', userId).select('profile_id'),
  );
}

export async function updateMyClinicProfile(
  client: DentalConnectClient,
  patch: ClinicEditablePatch,
): Promise<void> {
  const userId = await requireUserId(client);
  assertUpdated(
    await client.from('clinic_profiles').update(patch).eq('profile_id', userId).select('profile_id'),
  );
}

/**
 * Uploads the user's profile photo to `avatars/<uid>/avatar` (overwriting the
 * previous one) and stores its public URL on `profiles.avatar_url`. The URL
 * carries a version query so image caches pick up the new photo.
 */
export async function uploadMyAvatar(
  client: DentalConnectClient,
  file: { body: ArrayBuffer; contentType: string },
  now: () => number = Date.now,
): Promise<string> {
  if (!(AVATAR_MIME_TYPES as readonly string[]).includes(file.contentType)) {
    throw new Error('Choose a JPG, PNG or WebP image.');
  }
  // No real photo is this small; a tiny body means the file read failed upstream
  // (this once stored a 14-byte "image" that rendered as a blank circle).
  if (file.body.byteLength < MIN_AVATAR_BYTES) {
    throw new Error('The selected photo could not be read. Try another image.');
  }
  if (file.body.byteLength > AVATAR_MAX_BYTES) {
    throw new Error('This photo is larger than 6 MB. Choose a smaller image.');
  }
  const userId = await requireUserId(client);
  const path = `${userId}/avatar`;
  const bucket = client.storage.from(AVATARS_BUCKET);

  const { error } = await bucket.upload(path, file.body, { contentType: file.contentType, upsert: true });
  if (error) throw error;

  const url = `${bucket.getPublicUrl(path).data.publicUrl}?v=${now()}`;
  await updateMyProfile(client, { avatar_url: url });
  return url;
}
