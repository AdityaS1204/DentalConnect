import React, { useEffect, useSyncExternalStore } from 'react';
import { AccessibilityInfo, AppState, Platform, Pressable, Text, View } from 'react-native';
import Animated, { FadeInUp, FadeOutUp } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Duration, Ease } from '@/lib/motion';

type Toast = {
  id: number;
  message: string;
  actionLabel?: string;
  onAction?: () => void;
};

/** How long a toast stays up, and how long an action can still be undone. Tests shorten it. */
export const toastTiming = { durationMs: 5000 };

let current: Toast | null = null;
let hideTimer: ReturnType<typeof setTimeout> | null = null;
let nextId = 1;
const listeners = new Set<() => void>();

const emit = () => listeners.forEach((l) => l());
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

function setToast(t: Toast | null) {
  if (hideTimer) clearTimeout(hideTimer);
  hideTimer = null;
  current = t;
  if (t) {
    const id = t.id;
    hideTimer = setTimeout(() => {
      if (current?.id === id) setToast(null);
    }, toastTiming.durationMs);
    if (Platform.OS === 'ios') AccessibilityInfo.announceForAccessibility(t.message);
  }
  emit();
}

/** Show a short message, optionally with one action. Replaces any toast already showing. */
export function showToast(message: string, action?: { label: string; onPress: () => void }) {
  setToast({
    id: nextId++,
    message,
    actionLabel: action?.label,
    onAction: action?.onPress,
  });
}

/** The message on screen right now, if any (for tests and debugging). */
export function currentToastMessage(): string | null {
  return current?.message ?? null;
}

export function hideToast() {
  setToast(null);
}

// The one action waiting out its undo window. Only one at a time: starting another
// commits the previous one straight away.
let pending: {
  id: number;
  commit: () => Promise<void>;
  timer: ReturnType<typeof setTimeout>;
} | null = null;

/**
 * Commit the action waiting out its undo window now. Await it before starting
 * related work, so the server sees the two in the order the user did them.
 */
export function flushPendingUndo(): Promise<void> {
  if (!pending) return Promise.resolve();
  const p = pending;
  pending = null;
  clearTimeout(p.timer);
  return p.commit();
}

const flushPending = () => void flushPendingUndo();

/**
 * Act now in the UI, commit later: shows "<message> · Undo" and only runs `commit`
 * once the toast's time is up (or the app goes to the background). Undo cancels the
 * commit and calls `onUndo` so the screen can restore what it showed.
 */
export function runWithUndo({
  message,
  commit,
  onUndo,
  onError,
}: {
  message: string;
  commit: () => Promise<unknown>;
  onUndo?: () => void;
  onError?: (e: unknown) => void;
}) {
  flushPending();
  const id = nextId;
  const run = () => commit().then(
    () => {},
    (e) => onError?.(e),
  );
  pending = {
    id,
    commit: run,
    timer: setTimeout(() => {
      if (pending?.id === id) flushPending();
    }, toastTiming.durationMs),
  };
  showToast(message, {
    label: 'Undo',
    onPress: () => {
      if (pending?.id !== id) return;
      clearTimeout(pending.timer);
      pending = null;
      onUndo?.();
    },
  });
}

/** Renders the current toast near the top, clear of the footer actions. Mount once, in the root layout. */
export function ToastHost() {
  const toast = useSyncExternalStore(subscribe, () => current);
  const insets = useSafeAreaInsets();

  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      if (s !== 'active') flushPending();
    });
    return () => sub.remove();
  }, []);

  if (!toast) return null;
  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', left: 0, right: 0, top: insets.top + 8 }}>
      <Animated.View
        key={toast.id}
        entering={FadeInUp.duration(Duration.toastIn).easing(Ease.out)}
        exiting={FadeOutUp.duration(Duration.toastOut).easing(Ease.in)}
        accessibilityLiveRegion="polite"
        accessibilityRole="alert"
        className="mx-page-margin flex-row items-center gap-gutter-md rounded-lg bg-light-on-surface py-gutter-xs pl-gutter-lg pr-gutter-xs shadow-lg">
        <Text className="flex-1 py-gutter-sm font-body text-body-md text-white">{toast.message}</Text>
        {toast.actionLabel ? (
          <Pressable
            onPress={() => {
              toast.onAction?.();
              setToast(null);
            }}
            accessibilityRole="button"
            className="min-h-11 min-w-11 items-center justify-center rounded-md px-gutter-md active:bg-white/10">
            <Text className="font-label text-label-lg text-[#7EDB9E]">{toast.actionLabel}</Text>
          </Pressable>
        ) : null}
      </Animated.View>
    </View>
  );
}
