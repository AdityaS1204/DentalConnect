import { EyeIcon } from '@solar-icons/react-native/linear/eye';
import { EyeClosedIcon } from '@solar-icons/react-native/linear/eye-closed';
import React, { useState } from 'react';
import { Pressable, Text, TextInput, View, type TextInputProps } from 'react-native';

export interface TextFieldProps extends TextInputProps {
  label: string;
  error?: string;
  required?: boolean;
}

/**
 * Labelled text input with focus + error states (Material 3, light). Controlled:
 * pass value / onChangeText (wire to react-hook-form's Controller for validation).
 * When `secureTextEntry` is set, a show/hide eye toggle is rendered.
 */
export function TextField({
  label,
  error,
  required,
  onFocus,
  onBlur,
  multiline,
  secureTextEntry,
  ...props
}: TextFieldProps) {
  const [focused, setFocused] = useState(false);
  const [reveal, setReveal] = useState(false);
  const isPassword = !!secureTextEntry;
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
      <View className="justify-center">
        <TextInput
          placeholderTextColor="#6F7A70"
          multiline={multiline}
          secureTextEntry={isPassword && !reveal}
          className={`rounded-md border ${borderClass} bg-light-surface-container-lowest px-gutter-lg py-gutter-md font-body text-body-md text-light-on-surface ${
            isPassword ? 'pr-11' : ''
          } ${multiline ? 'min-h-[72px]' : ''}`}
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
        {isPassword ? (
          <Pressable
            onPress={() => setReveal((r) => !r)}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={reveal ? 'Hide password' : 'Show password'}
            className="absolute right-3 h-full justify-center">
            {reveal ? (
              <EyeClosedIcon size={20} color="#3F4941" />
            ) : (
              <EyeIcon size={20} color="#3F4941" />
            )}
          </Pressable>
        ) : null}
      </View>
      {error ? <Text className="font-body text-body-sm text-light-error">{error}</Text> : null}
    </View>
  );
}
