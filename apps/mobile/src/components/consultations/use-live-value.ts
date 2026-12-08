import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { toErrorMessage } from '@/lib/error-message';
import { useRealtimeRefresh } from '@/lib/realtime';

const REALTIME_DEBOUNCE_MS = 250;

/**
 * Loads a value when the screen gains focus, again when the app returns to the
 * foreground, and (optionally) every `pollMs` while focused, so request feeds
 * stay live. `reload()` is for pull-to-refresh and after actions.
 *
 * `realtime`: `true` reloads on any live ping for this user (lists); a
 * consultation id reloads only on pings about it (detail screens). Both also
 * reload after a reconnect. With realtime on, `pollMs` is just a safety net.
 */
export function useLiveValue<T>(
  load: () => Promise<T>,
  opts: { pollMs?: number; errorMessage?: string; realtime?: true | string } = {},
) {
  const [value, setValue] = useState<T | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const loadRef = useRef(load);
  const focused = useRef(false);
  const generation = useRef(0);

  useEffect(() => {
    loadRef.current = load;
  });

  const run = useCallback(
    async (manual = false) => {
      const gen = ++generation.current;
      if (manual) setRefreshing(true);
      try {
        const v = await loadRef.current();
        if (gen === generation.current) {
          setValue(v);
          setError(null);
        }
      } catch (e) {
        if (gen === generation.current) setError(toErrorMessage(e, opts.errorMessage ?? 'Could not load.'));
      } finally {
        if (gen === generation.current) {
          setIsLoading(false);
          setRefreshing(false);
        }
      }
    },
    [opts.errorMessage],
  );

  useFocusEffect(
    useCallback(() => {
      focused.current = true;
      void run();
      const timer = opts.pollMs ? setInterval(() => void run(), opts.pollMs) : null;
      return () => {
        focused.current = false;
        if (timer) clearInterval(timer);
      };
    }, [run, opts.pollMs]),
  );

  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active' && focused.current) void run();
    });
    return () => sub.remove();
  }, [run]);

  // Realtime pings: reload while focused (focus itself reloads otherwise).
  // Bursts (e.g. a selection notifying several parties) collapse into one load.
  const burst = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (burst.current) clearTimeout(burst.current);
  }, []);
  useRealtimeRefresh(
    () => {
      if (opts.realtime === undefined || !focused.current) return;
      if (burst.current) clearTimeout(burst.current);
      burst.current = setTimeout(() => void run(), REALTIME_DEBOUNCE_MS);
    },
    typeof opts.realtime === 'string' ? opts.realtime : null,
  );

  return { value, isLoading, refreshing, error, reload: () => run(true) };
}
