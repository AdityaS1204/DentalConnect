/**
 * Device side of the notification system: how notifications are shown, Android
 * channels, permission, and linking this device's Expo push token to the
 * signed-in user. Server-side sending lives in the notify-dispatch Edge
 * Function. Local (on-device) notifications will be scheduled from here too.
 */
import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { registerPushToken, unregisterPushToken, type DentalConnectClient } from '@dc/shared';

/** Must match CHANNEL_ID in supabase/functions/notify-dispatch/handler.ts. */
export const CONSULTATIONS_CHANNEL = 'consultations';

const supported = Platform.OS === 'ios' || Platform.OS === 'android';

/**
 * Remote push was removed from Expo Go in SDK 53 (on Android the push APIs
 * throw). `appOwnership` is deprecated but, unlike `executionEnvironment`,
 * tells Expo Go apart from development builds, so push keeps working there.
 */
const isExpoGo = Constants.appOwnership === 'expo';

/** Whether this runtime can register for remote push (not web, not Expo Go). */
export const pushSupported = supported && !isExpoGo;

/** Show banners for notifications that arrive while the app is open. */
export function configureNotifications(): void {
  if (!supported) return;
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
}

/** Android 13+ only shows the permission prompt once a channel exists. */
async function ensureChannels(): Promise<void> {
  if (Platform.OS !== 'android') return;
  await Notifications.setNotificationChannelAsync(CONSULTATIONS_CHANNEL, {
    name: 'Consultations',
    description: 'New requests and updates on your consultations',
    // Re-exported via `export *`, which eslint-plugin-import can't follow.
    // eslint-disable-next-line import/namespace
    importance: Notifications.AndroidImportance.HIGH,
    lightColor: '#006A3B',
  });
}

export function easProjectId(): string | null {
  return Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId ?? null;
}

/** Asks for permission if needed; returns the Expo push token, or null if unavailable/denied. */
export async function getExpoPushToken(): Promise<string | null> {
  if (!pushSupported) return null;
  await ensureChannels();

  const current = await Notifications.getPermissionsAsync();
  let granted = current.granted;
  if (!granted && current.canAskAgain) {
    granted = (await Notifications.requestPermissionsAsync()).granted;
  }
  if (!granted) return null;

  const projectId = easProjectId();
  if (!projectId) {
    console.warn('[notifications] no EAS projectId (run `eas init`); push disabled');
    return null;
  }
  const { data } = await Notifications.getExpoPushTokenAsync({ projectId });
  return data;
}

let registeredToken: string | null = null;

/** Links this device to the signed-in user. Safe to call repeatedly. */
export async function registerDevice(client: DentalConnectClient): Promise<string | null> {
  const token = await getExpoPushToken();
  if (!token) return null;
  await registerPushToken(client, token, Platform.OS as 'ios' | 'android');
  registeredToken = token;
  return token;
}

/** Stops pushes to this device. Call while still signed in (before sign-out). */
export async function unregisterDevice(client: DentalConnectClient): Promise<void> {
  const token = registeredToken;
  if (!token) return;
  registeredToken = null;
  await unregisterPushToken(client, token);
}

/** Sets the number on the app icon (where the launcher supports it). Never throws. */
export async function setAppBadge(count: number): Promise<void> {
  if (!supported) return;
  try {
    await Notifications.setBadgeCountAsync(Math.max(0, count));
  } catch (e) {
    console.warn('[notifications] badge failed', e);
  }
}
