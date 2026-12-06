import React from 'react';
import { Text, View } from 'react-native';

/** Inline error banner for form-level (submit) failures. Renders nothing when empty. */
export function FormError({ message }: { message?: string | null }) {
  if (!message) return null;
  return (
    <View className="rounded-md border border-light-error/40 bg-light-error-container px-gutter-lg py-gutter-md">
      <Text className="font-body text-body-sm text-light-on-error-container">{message}</Text>
    </View>
  );
}
