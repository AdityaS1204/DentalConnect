import { groupHoursForDisplay, type ConsultantAvailability } from '@dc/shared';
import React from 'react';
import { Text, View } from 'react-native';
import { formatDayOff } from './day-off-sheet';

const MAX_DAYS_OFF = 5;

/** Clinic-facing weekly hours + upcoming days off; renders nothing when none are set. */
export function AvailabilitySection({ availability }: { availability: ConsultantAvailability | null }) {
  if (!availability || (availability.hours.length === 0 && availability.time_off.length === 0)) return null;
  const rows = groupHoursForDisplay(availability.hours);
  const away = availability.time_off.slice(0, MAX_DAYS_OFF).map(formatDayOff);
  return (
    <View className="gap-gutter-sm rounded-lg border border-light-outline-variant/60 bg-light-surface-container-lowest p-gutter-lg">
      <Text className="font-headline text-title-md text-light-on-surface">Availability</Text>
      {rows.map((r) => (
        <View key={r.days + r.range} className="flex-row items-center justify-between gap-gutter-md">
          <Text className="font-title text-title-sm text-light-on-surface">{r.days}</Text>
          <Text className="font-mono text-mono-sm text-light-on-surface-variant">{r.range}</Text>
        </View>
      ))}
      {away.length ? (
        <Text className="font-body text-body-sm text-warning">{`Away: ${away.join(', ')}`}</Text>
      ) : null}
    </View>
  );
}
