import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

// Fire-and-forget: a missing haptic engine (web, simulator) must never surface as an error.
const safe = (p: () => Promise<void>) => {
  if (Platform.OS === 'web') return;
  p().catch(() => {});
};

/** Light tap for a button press. */
export const tapHaptic = () => safe(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light));
/** A choice changed (picker option, chip). */
export const selectHaptic = () => safe(() => Haptics.selectionAsync());
export const successHaptic = () => safe(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success));
export const errorHaptic = () => safe(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error));
/** Before something that cannot be undone. */
export const warningHaptic = () => safe(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning));
