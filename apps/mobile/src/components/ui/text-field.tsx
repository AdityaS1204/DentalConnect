import React, { useState } from 'react';
import { Text, TextInput, View, type TextInputProps } from 'react-native';

export interface TextFieldProps extends TextInputProps {
  label: string;
  error?: string;
  required?: boolean;
}

/**
 * Labelled text input with focus + error states. Controlled: pass value /
 * onChangeText (wire to react-hook-form's Controller for validation).
 */
export function TextField({
  label,
  error,
  required,
  onFocus,
  onBlur,
  ...props
}: TextFieldProps) {
  const [focused, setFocused] = useState(false);
  const borderClass = error
    ? 'border-brand-danger'
    : focused
      ? 'border-brand-primary'
      : 'border-brand-border';

  return (
    <View className="gap-1.5">
      <Text className="text-[13px] font-semibold text-brand-muted">
        {label}
        {required ? <Text className="text-brand-danger"> *</Text> : null}
      </Text>
      <TextInput
        placeholderTextColor="#64748b"
        className={`rounded-xl border ${borderClass} bg-brand-surface px-4 py-3 text-[15px] text-brand-text`}
        onFocus={(e) => {
          setFocused(true);
          onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocused(false);
          onBlur?.(e);
        }}
        {...props}
      />
      {error ? <Text className="text-xs text-brand-danger">{error}</Text> : null}
    </View>
  );
}
