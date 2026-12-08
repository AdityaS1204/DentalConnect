import { useEffect, useState } from 'react';
import { toErrorMessage } from '@/lib/error-message';

/**
 * Loads a value once on mount. Failures are logged and leave `value` null so
 * dashboards fall back to generic copy instead of crashing; `error` carries a
 * readable message for screens that want to show it.
 */
export function useAsyncValue<T>(load: () => Promise<T>): {
  value: T | null;
  isLoading: boolean;
  error: string | null;
} {
  const [value, setValue] = useState<T | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    load()
      .then((v) => {
        if (active) setValue(v);
      })
      .catch((e) => {
        console.warn('[home] failed to load', e);
        if (active) setError(toErrorMessage(e, 'Could not load.'));
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
    // Load once on mount; callers pass an inline closure.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return { value, isLoading, error };
}
