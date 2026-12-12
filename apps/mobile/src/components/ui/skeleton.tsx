import React, { createContext, useContext, useEffect, useState } from 'react';
import { ActivityIndicator, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { Ease, SPINNER_DELAY_MS } from '@/lib/motion';

const Pulse = createContext<SharedValue<number> | null>(null);

/** One grey placeholder shape. Every bone in a list pulses together. */
function Bone({ className, style }: { className: string; style?: StyleProp<ViewStyle> }) {
  const pulse = useContext(Pulse);
  const animated = useAnimatedStyle(() => ({ opacity: pulse ? pulse.get() : 1 }));
  return <Animated.View style={[style, animated]} className={`bg-light-surface-container ${className}`} />;
}

/** Waits `delayMs` before rendering its children, so fast loads never flash a placeholder. */
function useAfterDelay(delayMs: number) {
  const [ready, setReady] = useState(delayMs <= 0);
  useEffect(() => {
    if (delayMs <= 0) return;
    const t = setTimeout(() => setReady(true), delayMs);
    return () => clearTimeout(t);
  }, [delayMs]);
  return ready;
}

export type SkeletonVariant = 'card' | 'person' | 'row';

/**
 * Loading placeholder for a list: a few plain outlines of its rows (a tile and two
 * lines, nothing more), pulsing in step. Stays still under reduced motion, and
 * shows nothing for the first 300ms.
 */
export function SkeletonList({ variant, count = 3 }: { variant: SkeletonVariant; count?: number }) {
  const reduceMotion = useReducedMotion();
  const ready = useAfterDelay(SPINNER_DELAY_MS);
  const pulse = useSharedValue(1);

  useEffect(() => {
    if (reduceMotion) return;
    pulse.set(withRepeat(withTiming(0.5, { duration: 900, easing: Ease.inOut }), -1, true));
  }, [pulse, reduceMotion]);

  if (!ready) return null;
  return (
    <Pulse.Provider value={reduceMotion ? null : pulse}>
      <View
        testID="skeleton-list"
        accessibilityLabel="Loading"
        accessibilityRole="progressbar"
        className={variant === 'row' ? '' : 'gap-gutter-md'}>
        {Array.from({ length: count }, (_, i) => (
          <SkeletonRow key={i} variant={variant} />
        ))}
      </View>
    </Pulse.Provider>
  );
}

function SkeletonRow({ variant }: { variant: SkeletonVariant }) {
  if (variant === 'row') {
    // Notification row: round icon + title + body.
    return (
      <View className="flex-row gap-gutter-md px-page-margin py-gutter-md">
        <Bone className="h-10 w-10 rounded-full" />
        <View className="flex-1 gap-gutter-sm pt-1">
          <Bone className="h-3.5 w-1/2 rounded-full" />
          <Bone className="h-3 w-4/5 rounded-full" />
        </View>
      </View>
    );
  }
  const person = variant === 'person';
  return (
    <View className="flex-row items-center gap-gutter-md rounded-lg border border-light-outline-variant/60 bg-light-surface-container-lowest p-gutter-lg">
      <Bone className={person ? 'h-14 w-14 rounded-full' : 'h-11 w-11 rounded-md'} />
      <View className="flex-1 gap-gutter-sm">
        <Bone className="h-4 w-3/5 rounded-full" />
        <Bone className="h-3 w-2/5 rounded-full" />
      </View>
    </View>
  );
}

/** Spinner for a single module or detail screen that appears only if loading outlasts 300ms. */
export function DelayedSpinner({ color = '#006A3B' }: { color?: string }) {
  const ready = useAfterDelay(SPINNER_DELAY_MS);
  return ready ? <ActivityIndicator color={color} accessibilityLabel="Loading" /> : null;
}
