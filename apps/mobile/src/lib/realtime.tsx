/**
 * Live updates for the signed-in user over Supabase Realtime.
 *
 * The database broadcasts a tiny "consultation changed" ping on the private
 * topic `user:<uid>` (see migration 20261213120000_live_reactions). Screens
 * re-fetch through the normal RPCs when they hear one, so access rules stay
 * in the database and no case data travels over the socket.
 *
 * Reconnect strategy:
 *  - App goes to the background: leave the channel and close the socket. The
 *    OS would kill it anyway, and this frees a connection slot.
 *  - App comes back: refresh the session if it expired while away, rejoin,
 *    then emit `resync` so every mounted screen re-fetches whatever it missed
 *    (broadcasts are not replayed).
 *  - CHANNEL_ERROR / TIMED_OUT: drop the channel and retry with backoff
 *    (1s, 2s, 5s, 10s, then every 30s); `resync` once it's back.
 *  - Token refreshes reach Realtime automatically (supabase-js).
 *  - Screens still poll slowly as a safety net (useLiveValue).
 */
import type { RealtimeChannel } from '@supabase/supabase-js';
import React, { createContext, useCallback, useContext, useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import { supabase } from './supabase';

export type RealtimeEvent = {
  /** The consultation that changed; null for `resync`. */
  consultationId: string | null;
  /** Server event kind (e.g. `reaction.interested`), or `resync` after a reconnect. */
  kind: string;
};

type Listener = (e: RealtimeEvent) => void;

export const RECONNECT_BACKOFF_MS = [1_000, 2_000, 5_000, 10_000, 30_000];

const RealtimeContext = createContext<{ subscribe: (l: Listener) => () => void } | null>(null);

export function RealtimeProvider({ userId, children }: { userId: string | null; children: React.ReactNode }) {
  const listeners = useRef(new Set<Listener>());

  const emit = useCallback((e: RealtimeEvent) => {
    for (const l of listeners.current) {
      try {
        l(e);
      } catch (err) {
        console.warn('[realtime] listener failed', err);
      }
    }
  }, []);

  const subscribe = useCallback((l: Listener) => {
    listeners.current.add(l);
    return () => {
      listeners.current.delete(l);
    };
  }, []);

  useEffect(() => {
    if (!userId || !supabase) return;
    const client = supabase;
    let channel: RealtimeChannel | null = null;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;
    let attempt = 0;
    let stopped = false;
    // A SUBSCRIBED after the first one means we were away: re-fetch everything.
    let needsResync = false;

    const teardown = () => {
      if (retryTimer) clearTimeout(retryTimer);
      retryTimer = null;
      if (channel) {
        const old = channel;
        channel = null;
        void client.removeChannel(old);
      }
    };

    const scheduleRetry = () => {
      teardown();
      const delay = RECONNECT_BACKOFF_MS[Math.min(attempt, RECONNECT_BACKOFF_MS.length - 1)];
      attempt += 1;
      needsResync = true;
      retryTimer = setTimeout(connect, delay);
    };

    function connect() {
      if (stopped || channel) return;
      const ch = client
        .channel(`user:${userId}`, { config: { private: true } })
        .on('broadcast', { event: 'changed' }, (msg) => {
          const p = (msg?.payload ?? {}) as { consultation_id?: string | null; kind?: string };
          emit({ consultationId: p.consultation_id ?? null, kind: p.kind ?? 'changed' });
        });
      channel = ch;
      ch.subscribe((status, err) => {
        if (ch !== channel) return; // a channel we already dropped
        if (status === 'SUBSCRIBED') {
          attempt = 0;
          if (needsResync) emit({ consultationId: null, kind: 'resync' });
          needsResync = false;
        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          console.warn(`[realtime] ${status}`, err ?? '');
          scheduleRetry();
        }
      });
    }

    const resume = async () => {
      if (stopped) return;
      attempt = 0;
      needsResync = true;
      try {
        // Refreshes an access token that expired while we were backgrounded,
        // and hands it to Realtime before we rejoin a private channel.
        const { data } = await client.auth.getSession();
        if (data.session) await client.realtime.setAuth(data.session.access_token);
      } catch (e) {
        console.warn('[realtime] session refresh failed', e);
      }
      connect();
    };

    connect();
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        void resume();
      } else if (state === 'background') {
        teardown();
        client.realtime.disconnect();
      }
    });

    return () => {
      stopped = true;
      sub.remove();
      teardown();
    };
  }, [userId, emit]);

  return <RealtimeContext.Provider value={{ subscribe }}>{children}</RealtimeContext.Provider>;
}

/** Calls `onEvent` with every live event (pings and `resync`). No-op without a provider. */
export function useRealtimeEvent(onEvent: (e: RealtimeEvent) => void): void {
  const ctx = useContext(RealtimeContext);
  const cb = useRef(onEvent);
  useEffect(() => {
    cb.current = onEvent;
  });

  useEffect(() => {
    if (!ctx) return;
    return ctx.subscribe((e) => cb.current(e));
  }, [ctx]);
}

/**
 * Calls `onChange` when something relevant changes: any ping when no
 * `consultationId` is given (lists), or only pings for that consultation
 * (detail screens). Always called on `resync`. No-op without a provider.
 */
export function useRealtimeRefresh(onChange: () => void, consultationId?: string | null): void {
  useRealtimeEvent((e) => {
    if (e.kind === 'resync' || !consultationId || e.consultationId === consultationId) onChange();
  });
}
