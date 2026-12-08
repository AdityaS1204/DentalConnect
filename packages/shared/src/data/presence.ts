import type { DentalConnectClient } from '../client';
import type { ConsultantPresenceRow } from '../types/database';

/** True when the specialist is "Available now" and the server-set expiry hasn't passed. */
export function isPresenceActive(
  presence: Pick<ConsultantPresenceRow, 'available' | 'expires_at'> | null,
  now: Date = new Date(),
): boolean {
  if (!presence?.available || !presence.expires_at) return false;
  return new Date(presence.expires_at).getTime() > now.getTime();
}

export async function getMyPresence(client: DentalConnectClient): Promise<ConsultantPresenceRow | null> {
  const {
    data: { user },
  } = await client.auth.getUser();
  if (!user) return null;
  const { data, error } = await client
    .from('consultant_presence')
    .select('*')
    .eq('consultant_id', user.id)
    .maybeSingle();
  if (error) throw error;
  return data;
}

/**
 * Turns "Available now" on at the given position (server sets a 4 h expiry and
 * re-checks the caller is a verified specialist), or off when `position` is null.
 * Calling it again while on refreshes the position and the expiry.
 */
export async function setAvailableNow(
  client: DentalConnectClient,
  position: { latitude: number; longitude: number } | null,
): Promise<ConsultantPresenceRow> {
  const { data, error } = await client.rpc(
    'set_my_presence',
    position
      ? { p_available: true, p_latitude: position.latitude, p_longitude: position.longitude }
      : { p_available: false },
  );
  if (error) throw error;
  return data as ConsultantPresenceRow;
}
