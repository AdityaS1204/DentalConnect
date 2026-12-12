import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, Text, type LayoutChangeEvent, type PressableProps } from 'react-native';
import Animated, {
  FadeIn,
  useAnimatedProps,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';
import { errorHaptic, successHaptic, tapHaptic } from '@/lib/haptics';
import { Duration, Ease, SPINNER_DELAY_MS, Spring } from '@/lib/motion';

export type ButtonVariant = 'primary' | 'clinic' | 'consultant' | 'ghost' | 'outline' | 'danger';
export type ButtonSize = 'lg' | 'md' | 'sm';

// [surface, label, spinner / check colour]. Stitch uses one green primary for CTAs across roles.
const VARIANT: Record<ButtonVariant, readonly [string, string, string]> = {
  primary: ['bg-light-primary', 'text-light-on-primary', '#FFFFFF'],
  clinic: ['bg-light-primary', 'text-light-on-primary', '#FFFFFF'],
  consultant: ['bg-light-primary', 'text-light-on-primary', '#FFFFFF'],
  ghost: ['bg-light-surface-container-lowest border border-light-outline-variant', 'text-light-on-surface', '#181D19'],
  outline: ['bg-light-surface-container-lowest border border-light-outline-variant', 'text-light-primary', '#006A3B'],
  danger: ['bg-light-error-container', 'text-light-on-error-container', '#93000A'],
};

const HEIGHT: Record<ButtonSize, number> = { lg: 52, md: 48, sm: 40 };
const SUCCESS_HOLD_MS = 900;
const CHECK_LENGTH = 24;

const AnimatedPath = Animated.createAnimatedComponent(Path);

type Phase = 'idle' | 'pending' | 'spinner' | 'success';

export interface ButtonProps extends Omit<PressableProps, 'children' | 'onPress' | 'style'> {
  label: string;
  variant?: ButtonVariant;
  size?: ButtonSize;
  /** Controlled busy state, for work the caller tracks itself. */
  loading?: boolean;
  /** Leading icon. */
  icon?: React.ReactNode;
  /**
   * Return a promise to let the button track the work: no spinner if it settles
   * within 300ms, a check when it succeeds, a shake when it rejects or resolves `false`.
   */
  onPress?: () => unknown;
  /** Layout classes for the outer touch area, e.g. `flex-1` in a row. */
  className?: string;
}

/**
 * Pill button. Presses scale down with a light haptic; while busy it narrows into
 * a circle around the spinner, and blocks repeat presses.
 */
export function Button({
  label,
  variant = 'primary',
  size = 'lg',
  loading = false,
  icon,
  disabled,
  onPress,
  className,
  accessibilityLabel,
  ...props
}: ButtonProps) {
  const reduceMotion = useReducedMotion();
  const [bg, fg, ink] = VARIANT[variant];
  const h = HEIGHT[size];
  const [phase, setPhase] = useState<Phase>('idle');
  const [loadingLong, setLoadingLong] = useState(false);
  const alive = useRef(true);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);

  useEffect(() => {
    alive.current = true;
    const list = timers.current;
    return () => {
      alive.current = false;
      list.forEach(clearTimeout);
    };
  }, []);

  // A caller-driven `loading` also waits 300ms before showing the spinner.
  useEffect(() => {
    if (!loading) return;
    const t = setTimeout(() => setLoadingLong(true), SPINNER_DELAY_MS);
    return () => {
      clearTimeout(t);
      setLoadingLong(false);
    };
  }, [loading]);

  const showSpinner = phase === 'spinner' || (loading && loadingLong);
  const busy = loading || phase !== 'idle';
  const isDisabled = !!disabled || busy;

  const fullW = useSharedValue(0);
  const collapse = useSharedValue(0);
  const scale = useSharedValue(1);
  const shakeX = useSharedValue(0);
  const check = useSharedValue(0);

  useEffect(() => {
    const target = showSpinner ? 1 : 0;
    collapse.set(reduceMotion ? target : withTiming(target, { duration: Duration.morph, easing: Ease.inOut }));
  }, [showSpinner, reduceMotion, collapse]);

  const later = (fn: () => void, ms: number) => {
    timers.current.push(
      setTimeout(() => {
        if (alive.current) fn();
      }, ms),
    );
  };

  const fail = () => {
    errorHaptic();
    setPhase('idle');
    if (!reduceMotion) {
      shakeX.set(
        withSequence(
          withTiming(-6, { duration: 50 }),
          withRepeat(withTiming(6, { duration: 100 }), 2, true),
          withTiming(0, { duration: 50 }),
        ),
      );
    }
  };

  const succeed = () => {
    successHaptic();
    setPhase('success');
    check.set(0);
    check.set(reduceMotion ? 1 : withTiming(1, { duration: 180, easing: Ease.out }));
    later(() => setPhase('idle'), SUCCESS_HOLD_MS);
  };

  const handlePress = () => {
    if (isDisabled || !onPress) return;
    tapHaptic();
    const result = onPress();
    if (!(result instanceof Promise)) return;
    setPhase('pending');
    let settled = false;
    later(() => {
      if (!settled) setPhase('spinner');
    }, SPINNER_DELAY_MS);
    result.then(
      (value) => {
        settled = true;
        if (!alive.current) return;
        if (value === false) fail();
        else succeed();
      },
      () => {
        settled = true;
        if (alive.current) fail();
      },
    );
  };

  const onLayout = (e: LayoutChangeEvent) => fullW.set(e.nativeEvent.layout.width);

  const surfaceStyle = useAnimatedStyle(() => {
    const w = fullW.get();
    const c = collapse.get();
    return {
      width: w > 0 ? w - (w - h) * c : '100%',
      transform: [{ scale: scale.get() }, { translateX: shakeX.get() }],
    };
  });

  const checkProps = useAnimatedProps(() => ({ strokeDashoffset: CHECK_LENGTH * (1 - check.get()) }));

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: isDisabled, busy }}
      disabled={isDisabled}
      onLayout={onLayout}
      onPressIn={() => scale.set(withSpring(0.97, Spring.press))}
      onPressOut={() => scale.set(withSpring(1, Spring.press))}
      onPress={handlePress}
      style={{ height: h }}
      className={`items-center justify-center ${className ?? ''}`}
      {...props}>
      <Animated.View
        style={[{ height: h, borderRadius: h / 2 }, surfaceStyle]}
        className={`flex-row items-center justify-center gap-gutter-sm overflow-hidden ${bg} ${
          disabled && !busy ? 'opacity-50' : ''
        }`}>
        {showSpinner ? (
          <ActivityIndicator color={ink} />
        ) : phase === 'success' ? (
          <Svg width={22} height={22} viewBox="0 0 24 24" testID="button-success">
            <AnimatedPath
              d="M5 12.5l4.5 4.5L19 7.5"
              stroke={ink}
              strokeWidth={2.5}
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="none"
              strokeDasharray={CHECK_LENGTH}
              animatedProps={checkProps}
            />
          </Svg>
        ) : (
          <Animated.View
            entering={reduceMotion ? undefined : FadeIn.duration(Duration.fadeIn)}
            className="flex-row items-center gap-gutter-xs px-gutter-lg">
            {icon}
            <Text numberOfLines={1} className={`font-label text-label-lg ${fg}`}>
              {label}
            </Text>
          </Animated.View>
        )}
      </Animated.View>
    </Pressable>
  );
}
