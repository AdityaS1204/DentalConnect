import React from 'react';
import { ActivityIndicator, Pressable, Text, type PressableProps } from 'react-native';

export type ButtonVariant = 'primary' | 'clinic' | 'consultant' | 'ghost';

// Stitch uses a single green primary for CTAs across roles; ghost is an
// outlined surface button.
const BG: Record<ButtonVariant, string> = {
  primary: 'bg-light-primary',
  clinic: 'bg-light-primary',
  consultant: 'bg-light-primary',
  ghost: 'bg-light-surface-container-lowest border border-light-outline-variant',
};

const FG: Record<ButtonVariant, string> = {
  primary: 'text-light-on-primary',
  clinic: 'text-light-on-primary',
  consultant: 'text-light-on-primary',
  ghost: 'text-light-on-surface',
};

const SPINNER: Record<ButtonVariant, string> = {
  primary: '#FFFFFF',
  clinic: '#FFFFFF',
  consultant: '#FFFFFF',
  ghost: '#181D19',
};

export interface ButtonProps extends Omit<PressableProps, 'children'> {
  label: string;
  variant?: ButtonVariant;
  loading?: boolean;
}

export function Button({
  label,
  variant = 'primary',
  loading = false,
  disabled,
  ...props
}: ButtonProps) {
  const isDisabled = disabled || loading;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!isDisabled, busy: loading }}
      disabled={isDisabled}
      className={`h-[52px] flex-row items-center justify-center gap-gutter-sm rounded-full px-gutter-xl ${BG[variant]} ${
        isDisabled ? 'opacity-50' : 'active:opacity-90'
      }`}
      {...props}>
      {loading ? (
        <ActivityIndicator color={SPINNER[variant]} />
      ) : (
        <Text className={`font-label text-label-lg ${FG[variant]}`}>{label}</Text>
      )}
    </Pressable>
  );
}
