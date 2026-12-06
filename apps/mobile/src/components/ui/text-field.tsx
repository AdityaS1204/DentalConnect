import React, { useState } from 'react';
import { Text, TextInput, View, type TextInputProps } from 'react-native';

export interface TextFieldProps extends TextInputProps {
  label: string;
  error?: string;
  required?: boolean;
}

/**
 * Labelled text input with focus + error states (Material 3, light). Controlled:
 * pass value / onChangeText (wire to react-hook-form's Controller for validation).
 */
export function TextField({
  label,
  error,
  required,
  onFocus,
  onBlur,
  multiline,
  ...props
}: TextFieldProps) {
  const [focused, setFocused] = useState(false);
  const borderClass = error
    ? 'border-light-error'
    : focused
      ? 'border-light-primary'
      : 'border-light-outline-variant';

  return (
    <View className="gap-gutter-xs">
      <Text className="font-label text-label-md text-light-on-surface">
        {label}
        {required ? <Text className="text-light-error"> *</Text> : null}
      </Text>
      <TextInput
        placeholderTextColor="#6F7A70"
        multiline={multiline}
        className={`rounded-md border ${borderClass} bg-light-surface-container-lowest px-gutter-lg py-gutter-md font-body text-body-md text-light-on-surface ${
          multiline ? 'min-h-[72px]' : ''
        }`}
        style={multiline ? { textAlignVertical: 'top' } : undefined}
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
      {error ? <Text className="font-body text-body-sm text-light-error">{error}</Text> : null}
    </View>
  );
}
