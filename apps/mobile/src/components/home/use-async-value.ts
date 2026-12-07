import { useEffect, useState } from 'react';

/**
 * Loads a value once on mount. Failures are logged and leave `value` null so
 * dashboards fall back to generic copy instead of crashing.
 */
export function useAsyncValue<T>(load: () => Promise<T>): { value: T | null; isLoading: boolean } {
  const [value, setValue] = useState<T | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let active = true;
    load()
      .then((v) => {
        if (active) setValue(v);
      })
      .catch((error) => console.warn('[home] failed to load', error))
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
    // Load once on mount; callers pass an inline closure.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return { value, isLoading };
}
