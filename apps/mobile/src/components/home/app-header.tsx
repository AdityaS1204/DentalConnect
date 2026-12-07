import { BellIcon } from '@solar-icons/react-native/linear/bell';
import { HospitalIcon } from '@solar-icons/react-native/bold/hospital';
import React from 'react';
import { Text, View } from 'react-native';

export interface AppHeaderProps {
  /** Workspace role label shown under the wordmark, e.g. "Clinic". */
  roleLabel: string;
}

/** Stitch "Top App Header": brand tile + wordmark + role, notifications on the right. */
export function AppHeader({ roleLabel }: AppHeaderProps) {
  return (
    <View className="flex-row items-center justify-between border-b border-light-outline-variant/40 bg-light-surface px-page-margin pb-gutter-md pt-gutter-lg">
      <View className="flex-row items-center gap-gutter-sm">
        <View className="h-9 w-9 items-center justify-center rounded-md bg-light-primary">
          <HospitalIcon size={20} color="#FFFFFF" />
        </View>
        <View>
          <Text className="font-headline text-title-md text-light-on-surface">Dental Connect</Text>
          <Text className="mt-0.5 font-label text-label-sm text-light-primary">{roleLabel}</Text>
        </View>
      </View>
      {/* Notifications arrive in a later phase; the bell is shown (no unread dot) to match the design. */}
      <View
        accessibilityLabel="Notifications"
        className="h-10 w-10 items-center justify-center rounded-full border border-light-outline-variant/60 bg-light-surface-container-lowest">
        <BellIcon size={20} color="#181D19" />
      </View>
    </View>
  );
}
