import { MapPointWaveIcon } from '@solar-icons/react-native/linear/map-point-wave';
import React from 'react';
import { ActivityIndicator, Switch, Text, View } from 'react-native';
import { useAvailableNow } from '@/lib/use-available-now';

function formatTime(d: Date): string {
  return d.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });
}

/**
 * "Available now" switch (hybrid service area). Styled like the Stitch Practice
 * Tools cards; highlighted in the soft-primary tint while on.
 */
export function AvailableNowCard() {
  const { active, expiresAt, isLoading, busy, error, toggle } = useAvailableNow();

  const subtitle = active
    ? `Visible to clinics near you until ${expiresAt ? formatTime(expiresAt) : 'later today'}`
    : 'Turn on to be found by clinics near where you are right now';

  return (
    <View
      className={`gap-gutter-sm rounded-lg border p-gutter-lg ${
        active ? 'border-light-primary/20 bg-light-primary-soft' : 'border-light-outline-variant/60 bg-light-surface-container-lowest'
      }`}>
      <View className="flex-row items-center justify-between gap-gutter-md">
        <View className="flex-1 flex-row items-center gap-gutter-md">
          <View
            className={`h-10 w-10 items-center justify-center rounded-md ${
              active ? 'bg-light-primary' : 'bg-light-primary-soft'
            }`}>
            <MapPointWaveIcon size={22} color={active ? '#FFFFFF' : '#006A3B'} />
          </View>
          <View className="flex-1">
            <Text className="font-title text-title-md text-light-on-surface">Available now</Text>
            <Text className="font-body text-body-sm text-light-on-surface-variant">{subtitle}</Text>
          </View>
        </View>
        {isLoading || busy ? (
          <ActivityIndicator color="#006A3B" />
        ) : (
          <Switch
            value={active}
            onValueChange={(v) => void toggle(v)}
            accessibilityLabel="Available now"
            trackColor={{ false: '#BECABE', true: '#006A3B' }}
            thumbColor="#FFFFFF"
          />
        )}
      </View>
      {error ? <Text className="font-body text-body-sm text-light-error">{error}</Text> : null}
    </View>
  );
}
