import { VerifiedCheckIcon } from '@solar-icons/react-native/bold/verified-check';
import { Logout2Icon } from '@solar-icons/react-native/linear/logout-2';
import React from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { ScreenContainer } from '@/components/ui';
import { useSession } from '@/lib/auth-context';
import { AppHeader } from './app-header';

export interface ProfileScreenProps {
  roleLabel: string;
}

/**
 * Minimal account tab: identity + verification state + sign out. The full
 * Stitch "Profile & Verification" screen replaces the body in a later phase.
 */
export function ProfileScreen({ roleLabel }: ProfileScreenProps) {
  const { profile, signOut } = useSession();

  return (
    <ScreenContainer edges={['top']}>
      <AppHeader roleLabel={roleLabel} />
      <ScrollView className="flex-1 px-page-margin" contentContainerClassName="gap-section py-section">
        <View className="gap-gutter-md rounded-lg border border-light-outline-variant/60 bg-light-surface-container-lowest p-gutter-lg">
          <View className="flex-row items-center gap-1.5">
            <Text className="font-headline text-headline-md text-light-on-surface">
              {profile?.full_name ?? '—'}
            </Text>
            {profile?.status === 'verified' && <VerifiedCheckIcon size={20} color="#006A3B" />}
          </View>
          <Row label="Role" value={roleLabel} />
          <Row label="Mobile" value={profile?.mobile ?? '—'} />
          <View className="flex-row items-center justify-between">
            <Text className="font-body text-body-md text-light-on-surface-variant">Status</Text>
            <View className="rounded-full bg-success-container px-2 py-0.5">
              <Text className="font-label text-label-sm capitalize text-on-success-container">
                {profile?.status ?? 'unknown'}
              </Text>
            </View>
          </View>
        </View>

        <Pressable
          onPress={() => void signOut()}
          accessibilityRole="button"
          className="flex-row items-center justify-center gap-gutter-sm rounded-full border border-light-outline-variant bg-light-surface-container-lowest py-gutter-md">
          <Logout2Icon size={20} color="#BA1A1A" />
          <Text className="font-label text-label-lg text-light-error">Sign out</Text>
        </Pressable>
      </ScrollView>
    </ScreenContainer>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <View className="flex-row items-center justify-between">
      <Text className="font-body text-body-md text-light-on-surface-variant">{label}</Text>
      <Text className="font-body-medium text-body-md text-light-on-surface">{value}</Text>
    </View>
  );
}
