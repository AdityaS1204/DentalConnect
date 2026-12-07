import React from 'react';
import { Pressable, Text, View } from 'react-native';

export interface ChipGroupProps<T extends string> {
  label?: string;
  options: readonly T[];
  value: readonly T[];
  onChange: (next: T[]) => void;
  error?: string;
}

/** Multi-select chip row (Material 3). Selected chips use the primary-soft fill. */
export function ChipGroup<T extends string>({
  label,
  options,
  value,
  onChange,
  error,
}: ChipGroupProps<T>) {
  const toggle = (opt: T) => {
    onChange(value.includes(opt) ? value.filter((v) => v !== opt) : [...value, opt]);
  };

  return (
    <View className="gap-gutter-sm">
      {label ? (
        <Text className="font-label text-label-md text-light-on-surface">{label}</Text>
      ) : null}
      <View className="flex-row flex-wrap gap-gutter-sm">
        {options.map((opt) => {
          const selected = value.includes(opt);
          return (
            <Pressable
              key={opt}
              accessibilityRole="button"
              accessibilityState={{ selected }}
              onPress={() => toggle(opt)}
              className={`rounded-full border px-gutter-md py-gutter-sm active:opacity-90 ${
                selected
                  ? 'border-light-primary/40 bg-light-primary-soft'
                  : 'border-light-outline-variant bg-light-surface-container-low'
              }`}>
              <Text
                className={`font-label text-label-sm ${
                  selected ? 'text-light-on-primary-soft' : 'text-light-on-surface-variant'
                }`}>
                {opt}
              </Text>
            </Pressable>
          );
        })}
      </View>
      {error ? <Text className="font-body text-body-sm text-light-error">{error}</Text> : null}
    </View>
  );
}
