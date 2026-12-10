import { getUnreadNotificationCount } from '@dc/shared';
import { useEffect } from 'react';
import { useLiveValue } from '@/components/consultations/use-live-value';
import { setAppBadge } from '@/lib/notifications';
import { supabase } from '@/lib/supabase';

/**
 * Unread notification count for the bell. Reloads on focus, on any live ping
 * (a new notification, or "read" on another device) and slowly as a fallback.
 * Keeps the app-icon badge in step.
 */
export function useUnreadCount(): number {
  const { value } = useLiveValue(
    () => (supabase ? getUnreadNotificationCount(supabase) : Promise.resolve(0)),
    {
      pollMs: 120_000,
      realtime: true,
      errorMessage: 'Could not load notifications.',
    },
  );
  const count = value ?? 0;
  useEffect(() => {
    if (value != null) void setAppBadge(value);
  }, [value]);
  return count;
}
