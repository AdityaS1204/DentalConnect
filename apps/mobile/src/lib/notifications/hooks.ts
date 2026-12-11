import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import { useEffect, useRef } from 'react';
import { Platform } from 'react-native';
import { supabase } from '../supabase';
import { pushSupported, registerDevice } from './push';
import { notificationHref } from './routing';

const supported = Platform.OS === 'ios' || Platform.OS === 'android';

/**
 * Registers this device for push while a verified user is signed in, and again
 * if the OS rotates the device token. Failures are logged, never surfaced:
 * the app works fine without push.
 */
export function usePushRegistration(enabled: boolean): void {
  useEffect(() => {
    // Expo Go has no remote push (addPushTokenListener throws on Android): skip it.
    if (!enabled || !pushSupported() || !supabase) return;
    const client = supabase;
    const register = () =>
      registerDevice(client).catch((e) => console.warn('[notifications] register failed', e));
    void register();
    const sub = Notifications.addPushTokenListener(() => void register());
    return () => sub.remove();
  }, [enabled]);
}

/**
 * Opens the screen a tapped notification points at. Covers taps while running
 * and the tap that launched the app. Mount inside the signed-in navigator so
 * the target route exists.
 */
export function useNotificationTaps(): void {
  const response = Notifications.useLastNotificationResponse();
  const handled = useRef<string | null>(null);

  useEffect(() => {
    const request = response?.notification?.request;
    if (!supported || !request) return;
    if (response?.actionIdentifier !== Notifications.DEFAULT_ACTION_IDENTIFIER) return;
    if (handled.current === request.identifier) return;
    handled.current = request.identifier;

    const href = notificationHref(request.content?.data);
    Notifications.clearLastNotificationResponse();
    if (href) router.push(href as never);
  }, [response]);
}

/** Renders nothing; routes notification taps. Mount inside each signed-in shell. */
export function NotificationTapHandler(): null {
  useNotificationTaps();
  return null;
}
