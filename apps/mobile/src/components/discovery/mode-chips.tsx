import React from 'react';
import { Text, View } from 'react-native';

/** Stored consultation modes → Stitch chip labels (Online first, primary-soft; On-site neutral). */
const MODES = [
  { value: 'Online case consultation', label: 'Online', className: 'bg-light-primary-soft', text: 'text-light-on-primary-soft' },
  { value: 'On-site clinic visit', label: 'On-site', className: 'bg-light-surface-container-low', text: 'text-light-on-surface-variant' },
] as const;

export function ModeChips({ modes }: { modes: readonly string[] }) {
  const shown = MODES.filter((m) => modes.includes(m.value));
  if (!shown.length) return null;
  return (
    <View className="flex-row items-center gap-gutter-sm">
      {shown.map((m) => (
        <View key={m.value} className={`rounded-full px-2.5 py-1 ${m.className}`}>
          <Text className={`font-label text-label-sm ${m.text}`}>{m.label}</Text>
        </View>
      ))}
    </View>
  );
}

export function offersOnSite(modes: readonly string[]): boolean {
  return modes.includes('On-site clinic visit');
}
