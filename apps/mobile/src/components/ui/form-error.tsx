import React from 'react';
import { Text, View } from 'react-native';

/** Inline error banner for form-level (submit) failures. Renders nothing when empty. */
export function FormError({ message }: { message?: string | null }) {
  if (!message) return null;
  return (
    <View className="rounded-xl border border-brand-danger/40 bg-brand-danger/10 px-4 py-3">
      <Text className="text-[13px] text-brand-danger">{message}</Text>
    </View>
  );
}
