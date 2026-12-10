import { HospitalIcon } from '@solar-icons/react-native/bold/hospital';
import React from 'react';
import { Text, View } from 'react-native';
import { NotificationBell } from '@/components/notifications';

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
      <NotificationBell />
    </View>
  );
}
