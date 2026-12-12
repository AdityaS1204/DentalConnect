import React, { useCallback, useContext, useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, Text, View, type LayoutChangeEvent } from 'react-native';
import { GestureDetector, GestureHandlerRootView, usePanGesture } from 'react-native-gesture-handler';
import Animated, {
  interpolate,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';
import { Duration, Ease, Spring } from '@/lib/motion';

const OFFSCREEN = 2000;
/** Close past this share of the sheet's height, or on a flick faster than this (pt/s). */
const CLOSE_DISTANCE = 0.25;
const CLOSE_VELOCITY = 400;
const SCRIM_OPACITY = 0.4;
/** Breathing room below the last row, on top of the system navigation bar. */
const BOTTOM_GAP = 16;

export interface SheetProps {
  visible: boolean;
  /** Asked to close: backdrop tap, Android back, or a swipe / flick down on the handle. */
  onClose: () => void;
  title?: string;
  /** Lift the sheet above the keyboard (iOS) when it holds text inputs. */
  keyboardAware?: boolean;
  children: React.ReactNode;
  /** Extra classes for the sheet surface, e.g. a max height. */
  className?: string;
  testID?: string;
}

/**
 * Bottom sheet: slides up from the bottom while the dim backdrop fades in, closes
 * faster than it opens, and can be swiped or flicked down by its handle. Motion
 * collapses to an instant swap when the system asks for reduced motion.
 */
export function Sheet({ visible, onClose, title, keyboardAware, children, className, testID }: SheetProps) {
  const reduceMotion = useReducedMotion();
  // Android draws edge to edge: the navigation bar sits over the bottom of the sheet.
  const bottomInset = useContext(SafeAreaInsetsContext)?.bottom ?? 0;
  // Stays mounted after `visible` turns false until the exit animation has run.
  const [mounted, setMounted] = useState(visible);
  const [prevVisible, setPrevVisible] = useState(visible);
  if (visible !== prevVisible) {
    setPrevVisible(visible);
    // Under reduced motion there is no exit to wait for.
    if (visible || reduceMotion) setMounted(visible);
  }
  const height = useSharedValue(0);
  const ty = useSharedValue(OFFSCREEN);
  // 1 while a swipe-down is already carrying the sheet off screen.
  const dismissing = useSharedValue(0);
  const shown = useRef(false);

  const animateIn = useCallback(() => {
    const h = height.get();
    if (shown.current || h === 0) return;
    shown.current = true;
    dismissing.set(0);
    if (reduceMotion) {
      ty.set(0);
      return;
    }
    // Start just below the sheet's own edge so the entry feels the same for any height.
    if (ty.get() > h) ty.set(h);
    ty.set(withTiming(0, { duration: Duration.sheetOpen, easing: Ease.out }));
  }, [dismissing, height, reduceMotion, ty]);

  // Unmount once closed. Guarded: a late call must not hide a sheet that was reopened.
  const visibleRef = useRef(visible);
  useEffect(() => {
    visibleRef.current = visible;
  });
  const finishClose = useCallback(() => {
    if (!visibleRef.current) setMounted(false);
  }, []);

  useEffect(() => {
    if (visible) {
      animateIn();
      return;
    }
    shown.current = false;
    // A swipe already started the exit from the finger's speed: don't restart it.
    if (dismissing.get() !== 1) {
      const target = height.get() || OFFSCREEN;
      ty.set(
        reduceMotion
          ? target
          : withTiming(target, { duration: Duration.sheetClose, easing: Ease.exit }, (finished) => {
              'worklet';
              if (finished) scheduleOnRN(finishClose);
            }),
      );
    }
    // Safety net: never leave an invisible sheet (and its backdrop) over the screen.
    const t = setTimeout(finishClose, reduceMotion ? 0 : Duration.sheetClose + 250);
    return () => clearTimeout(t);
  }, [visible, animateIn, dismissing, finishClose, height, reduceMotion, ty]);

  const onLayout = (e: LayoutChangeEvent) => {
    height.set(e.nativeEvent.layout.height);
    if (visible) animateIn();
  };

  const pan = usePanGesture({
    activeOffsetY: [-8, 8],
    onUpdate: (e) => {
      'worklet';
      // Downward follows the finger 1:1; upward meets growing resistance.
      ty.set(e.translationY >= 0 ? e.translationY : -12 * (1 - 1 / (-e.translationY / 60 + 1)));
    },
    onDeactivate: (e) => {
      'worklet';
      const h = height.get();
      if (e.translationY > h * CLOSE_DISTANCE || e.velocityY > CLOSE_VELOCITY) {
        // Carry on from the release: decelerate over the distance left, quicker for a flick.
        const left = Math.max(h - ty.get(), 0);
        const speed = Math.max(e.velocityY, 600); // pt/s
        const duration = Math.min(Math.max((left / speed) * 1000 * 1.6, 120), Duration.sheetClose);
        dismissing.set(1);
        ty.set(
          withTiming(h, { duration, easing: Ease.out }, (finished) => {
            'worklet';
            if (finished) scheduleOnRN(finishClose);
          }),
        );
        scheduleOnRN(onClose);
      } else {
        ty.set(withSpring(0, Spring.settle));
      }
    },
  });

  const sheetStyle = useAnimatedStyle(() => ({ transform: [{ translateY: ty.get() }] }));
  const scrimStyle = useAnimatedStyle(() => ({
    opacity: interpolate(ty.get(), [0, Math.max(height.get(), 1)], [SCRIM_OPACITY, 0], 'clamp'),
  }));

  if (!mounted) return null;

  const body = (
    <Animated.View
      testID={testID}
      onLayout={onLayout}
      style={[{ paddingBottom: bottomInset + BOTTOM_GAP }, sheetStyle]}
      className={`rounded-t-xl border-t border-light-outline-variant bg-light-surface-container-lowest px-gutter-lg ${className ?? ''}`}>
      <GestureDetector gesture={pan}>
        <View className="items-center gap-gutter-md pb-gutter-md pt-gutter-sm" accessibilityHint="Swipe down to close">
          <View className="h-1 w-9 rounded-full bg-light-outline-variant" />
          {title ? (
            <Text className="text-center font-headline text-title-lg text-light-on-surface">{title}</Text>
          ) : null}
        </View>
      </GestureDetector>
      {children}
    </Animated.View>
  );

  return (
    <Modal
      visible
      transparent
      animationType="none"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={onClose}>
      <GestureHandlerRootView style={{ flex: 1 }}>
        <Animated.View
          pointerEvents="none"
          style={[{ position: 'absolute', inset: 0, backgroundColor: '#000' }, scrimStyle]}
        />
        <Pressable className="flex-1" onPress={onClose} accessibilityLabel="Close" accessibilityRole="button" />
        {keyboardAware ? (
          <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined}>{body}</KeyboardAvoidingView>
        ) : (
          body
        )}
      </GestureHandlerRootView>
    </Modal>
  );
}
