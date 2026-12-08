import type { DentalConnectClient } from '../client';
import type { PushPlatform } from '../types/database';

/** Links this device's Expo push token to the signed-in user (moves it if another user had it). */
export async function registerPushToken(
  client: DentalConnectClient,
  token: string,
  platform: PushPlatform,
): Promise<void> {
  const { error } = await client.rpc('register_push_token', { p_token: token, p_platform: platform });
  if (error) throw error;
}

/** Stops pushes to this device for the signed-in user (call before signing out). */
export async function unregisterPushToken(client: DentalConnectClient, token: string): Promise<void> {
  const { error } = await client.rpc('unregister_push_token', { p_token: token });
  if (error) throw error;
}
