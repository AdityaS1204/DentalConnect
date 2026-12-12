import { Easing } from 'react-native-reanimated';

/**
 * Shared motion tokens (ux-principles: snappy timing, slow in / slow out, fast closing).
 * Small feedback 100–150ms, most UI 150–300ms, exits roughly half of entries.
 */
export const Duration = {
  press: 120,
  fadeIn: 160,
  sheetOpen: 280,
  sheetClose: 200,
  toastIn: 220,
  toastOut: 140,
  morph: 200,
} as const;

export const Ease = {
  /** Things entering. */
  out: Easing.bezier(0.16, 1, 0.3, 1),
  /** Things leaving. */
  in: Easing.bezier(0.7, 0, 0.84, 0),
  /** Large surfaces leaving (sheets): a gentler accelerate, so the last frames don't jump. */
  exit: Easing.bezier(0.4, 0, 1, 1),
  /** Things moving from one spot on screen to another. */
  inOut: Easing.bezier(0.65, 0, 0.35, 1),
} as const;

export const Spring = {
  /** Press-in / press-out on buttons and cards. */
  press: { damping: 20, stiffness: 400, mass: 0.6 },
  /** Settling back into place with a small overshoot (damping ratio ~0.8). */
  settle: { damping: 18, stiffness: 260, mass: 0.8 },
} as const;

/** Show a spinner only if loading lasts this long, then keep it up at least `spinnerMinMs`. */
export const SPINNER_DELAY_MS = 300;
export const SPINNER_MIN_MS = 500;
