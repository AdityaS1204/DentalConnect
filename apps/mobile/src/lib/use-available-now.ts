import { getMyPresence, isPresenceActive, setAvailableNow } from '@dc/shared';
import * as Location from 'expo-location';
import { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { toErrorMessage } from './error-message';
import { supabase } from './supabase';

/** While on, re-send the position at most this often (foreground only). */
const REFRESH_MS = 10 * 60 * 1000;

async function currentPosition(): Promise<{ latitude: number; longitude: number }> {
  const { status } = await Location.requestForegroundPermissionsAsync();
  if (status !== 'granted') {
    throw new Error('Allow location permission so clinics near you can find you while you’re available.');
  }
  const { coords } = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
  return { latitude: coords.latitude, longitude: coords.longitude };
}

/**
 * Specialist "Available now" (hybrid service area): while on, clinics within the
 * specialist's travel radius of their CURRENT position also see them. Location
 * is only read while the app is open (no background tracking); the server
 * expires it after 4 h.
 */
export function useAvailableNow() {
  const [active, setActive] = useState(false);
  const [expiresAt, setExpiresAt] = useState<Date | null>(null);
  // Nothing to load without a configured client.
  const [isLoading, setIsLoading] = useState(() => supabase != null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const apply = useCallback((row: { available: boolean; expires_at: string | null } | null) => {
    const on = isPresenceActive(row);
    setActive(on);
    setExpiresAt(on && row?.expires_at ? new Date(row.expires_at) : null);
  }, []);

  // Initial state.
  useEffect(() => {
    let alive = true;
    if (!supabase) return;
    getMyPresence(supabase)
      .then((row) => alive && apply(row))
      .catch((e) => alive && setError(toErrorMessage(e, 'Could not load your availability.')))
      .finally(() => alive && setIsLoading(false));
    return () => {
      alive = false;
    };
  }, [apply]);

  // While on: refresh position (and expiry) when the app returns to the foreground and periodically.
  useEffect(() => {
    if (!active || !supabase) return;
    const client = supabase;
    const refresh = () => {
      currentPosition()
        .then((pos) => setAvailableNow(client, pos))
        .then(apply)
        .catch((e) => console.warn('[available-now] refresh failed', e));
    };
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') refresh();
    });
    const timer = setInterval(refresh, REFRESH_MS);
    return () => {
      sub.remove();
      clearInterval(timer);
    };
  }, [active, apply]);

  const toggle = useCallback(
    async (next: boolean) => {
      if (!supabase) {
        setError('Supabase is not configured.');
        return;
      }
      setBusy(true);
      setError(null);
      try {
        const row = next ? await setAvailableNow(supabase, await currentPosition()) : await setAvailableNow(supabase, null);
        apply(row);
      } catch (e) {
        setError(toErrorMessage(e, 'Could not update your availability. Try again.'));
      } finally {
        setBusy(false);
      }
    },
    [apply],
  );

  return { active, expiresAt, isLoading, busy, error, toggle };
}
