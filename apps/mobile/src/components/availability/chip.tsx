import React from 'react';
import { Pressable, Text } from 'react-native';
import { selectHaptic } from '@/lib/haptics';

/** Selectable pill used by the availability sheets (44pt touch height). */
export function Chip({
  label,
  selected,
  disabled,
  accessibilityLabel,
  onPress,
}: {
  label: string;
  selected?: boolean;
  disabled?: boolean;
  accessibilityLabel?: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ selected: !!selected, disabled: !!disabled }}
      disabled={disabled}
      hitSlop={4}
      onPress={() => {
        selectHaptic();
        onPress();
      }}
      className={`min-h-[40px] items-center justify-center rounded-full border px-gutter-md ${
        selected
          ? 'border-light-primary bg-light-primary'
          : disabled
            ? 'border-light-outline-variant/40 bg-light-surface-container-low'
            : 'border-light-outline-variant bg-light-surface-container-lowest'
      }`}>
      <Text
        className={`font-label text-label-md ${
          selected ? 'text-light-on-primary' : disabled ? 'text-light-outline' : 'text-light-on-surface'
        }`}>
        {label}
      </Text>
    </Pressable>
  );
}
