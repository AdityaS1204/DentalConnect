import React from 'react';
import { Text, View } from 'react-native';

export interface StepProgressProps {
  /** Zero-based index of the current step. */
  step: number;
  total: number;
  title?: string;
}

export function StepProgress({ step, total, title }: StepProgressProps) {
  return (
    <View className="gap-gutter-sm">
      <View className="flex-row gap-gutter-xs">
        {Array.from({ length: total }).map((_, i) => (
          <View
            key={i}
            className={`h-1 flex-1 rounded-full ${i <= step ? 'bg-light-primary' : 'bg-light-outline-variant'}`}
          />
        ))}
      </View>
      <Text className="font-label text-label-sm text-light-on-surface-variant">
        Step {step + 1} of {total}
        {title ? ` · ${title}` : ''}
      </Text>
    </View>
  );
}
