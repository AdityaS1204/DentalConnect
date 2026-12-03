// Installs a web-like `localStorage` global backed by SQLite, so the Supabase
// auth session persists across app launches on native. Must run before the
// client is created. (No-op on web, where real localStorage is used.)
import 'expo-sqlite/localStorage/install';

import { AppState } from 'react-native';
import {
  createDentalConnectClient,
  type DentalConnectClient,
  type SupportedStorage,
} from '@dc/shared';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

export const isSupabaseConfigured = Boolean(url && key);

// The expo-sqlite shim above installs `localStorage` on the global object.
const sessionStorage = (globalThis as { localStorage?: SupportedStorage }).localStorage;

/**
 * The app-wide Supabase client, or `null` when env vars are missing (e.g. before
 * the project is provisioned). Consumers must handle the null case so the app
 * still renders pre-configuration rather than crashing at import time.
 */
export const supabase: DentalConnectClient | null = isSupabaseConfigured
  ? createDentalConnectClient({ url: url!, key: key!, storage: sessionStorage })
  : null;

if (!isSupabaseConfigured) {
  console.warn(
    '[supabase] EXPO_PUBLIC_SUPABASE_URL / EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY not set — ' +
      'auth is disabled until you add them to apps/mobile/.env.local',
  );
}

// Keep the session token fresh while the app is in the foreground; pause when
// backgrounded. (Recommended by the Supabase + Expo guide.)
if (supabase) {
  AppState.addEventListener('change', (state) => {
    if (state === 'active') {
      void supabase.auth.startAutoRefresh();
    } else {
      void supabase.auth.stopAutoRefresh();
    }
  });
}
