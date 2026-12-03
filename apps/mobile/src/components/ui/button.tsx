import React from 'react';
import { ActivityIndicator, Pressable, Text, type PressableProps } from 'react-native';

export type ButtonVariant = 'primary' | 'clinic' | 'consultant' | 'ghost';

const BG: Record<ButtonVariant, string> = {
  primary: 'bg-brand-primary',
  clinic: 'bg-brand-clinic',
  consultant: 'bg-brand-consultant',
  ghost: 'bg-transparent border border-brand-border',
};

const FG: Record<ButtonVariant, string> = {
  primary: 'text-white',
  clinic: 'text-[#04121f]',
  consultant: 'text-[#04170f]',
  ghost: 'text-brand-text',
};

const SPINNER: Record<ButtonVariant, string> = {
  primary: '#ffffff',
  clinic: '#04121f',
  consultant: '#04170f',
  ghost: '#ffffff',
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
      className={`h-[52px] flex-row items-center justify-center rounded-2xl px-5 ${BG[variant]} ${
        isDisabled ? 'opacity-50' : 'active:opacity-90'
      }`}
      {...props}>
      {loading ? (
        <ActivityIndicator color={SPINNER[variant]} />
      ) : (
        <Text className={`text-[15px] font-bold ${FG[variant]}`}>{label}</Text>
      )}
    </Pressable>
  );
}
