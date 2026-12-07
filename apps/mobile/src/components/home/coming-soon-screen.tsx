import { ClockCircleIcon } from '@solar-icons/react-native/bold/clock-circle';
import React from 'react';
import { Text, View } from 'react-native';
import { ScreenContainer } from '@/components/ui';
import { AppHeader } from './app-header';

export interface ComingSoonScreenProps {
  roleLabel: string;
  title: string;
  description: string;
}

/** Placeholder for tabs whose Stitch screens are built in later phases. */
export function ComingSoonScreen({ roleLabel, title, description }: ComingSoonScreenProps) {
  return (
    <ScreenContainer edges={['top']}>
      <AppHeader roleLabel={roleLabel} />
      <View className="flex-1 items-center justify-center gap-gutter-md px-page-margin">
        <View className="h-16 w-16 items-center justify-center rounded-full bg-light-primary-soft">
          <ClockCircleIcon size={32} color="#006A3B" />
        </View>
        <Text className="text-center font-headline text-headline-md text-light-on-surface">{title}</Text>
        <Text className="text-center font-body text-body-md text-light-on-surface-variant">
          {description}
        </Text>
        <View className="rounded-full bg-light-surface-container-high px-3 py-1">
          <Text className="font-label text-label-sm text-light-on-surface-variant">Coming soon</Text>
        </View>
      </View>
    </ScreenContainer>
  );
}
