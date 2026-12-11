import { EXPIRY_OPTIONS } from '@dc/shared';
import React from 'react';
import { Pressable, Text, View } from 'react-native';

/** "Keep request open for" chips (PRD §6.2 request expiry). Open requests only. */
export function ExpiryField({ value, onChange }: { value: number; onChange: (hours: number) => void }) {
  return (
    <View className="gap-gutter-xs">
      <Text className="font-label text-label-md text-light-on-surface">Keep Request Open For</Text>
      <View accessibilityRole="radiogroup" className="flex-row flex-wrap gap-gutter-sm">
        {EXPIRY_OPTIONS.map((o) => {
          const on = o.hours === value;
          return (
            <Pressable
              key={o.hours}
              onPress={() => onChange(o.hours)}
              accessibilityRole="radio"
              accessibilityState={{ selected: on }}
              className={`rounded-full border px-gutter-lg py-gutter-sm ${
                on ? 'border-light-primary bg-light-primary-soft' : 'border-light-outline-variant'
              }`}>
              <Text
                className={`font-label text-label-md ${on ? 'text-light-on-primary-soft' : 'text-light-on-surface-variant'}`}>
                {o.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
      <Text className="font-body text-body-sm text-light-on-surface-variant">
        Closes after this, or at your preferred time if that comes first.
      </Text>
    </View>
  );
}
