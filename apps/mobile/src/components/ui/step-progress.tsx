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
    <View className="gap-2">
      <View className="flex-row gap-1.5">
        {Array.from({ length: total }).map((_, i) => (
          <View
            key={i}
            className={`h-1 flex-1 rounded-full ${i <= step ? 'bg-brand-primary' : 'bg-brand-border'}`}
          />
        ))}
      </View>
      <Text className="text-xs font-semibold text-brand-muted">
        Step {step + 1} of {total}
        {title ? ` · ${title}` : ''}
      </Text>
    </View>
  );
}
