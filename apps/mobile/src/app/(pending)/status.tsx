import { ClockCircleIcon } from '@solar-icons/react-native/bold/clock-circle';
import React from 'react';
import { Text, View } from 'react-native';
import { Button, ScreenContainer } from '@/components/ui';
import { useSession } from '@/lib/auth-context';

const COPY: Record<string, { title: string; body: string }> = {
  incomplete: {
    title: 'Verification pending',
    body: 'Your account is created. Our team will review your details and verify your account before you can connect with the network.',
  },
  pending: {
    title: 'Under review',
    body: 'Your application is being reviewed by our team. You’ll be notified once your account is verified.',
  },
  rejected: {
    title: 'Application not approved',
    body: 'Your application was not approved. Please contact support for the next steps.',
  },
};

export default function PendingStatusScreen() {
  const { profile, signOut } = useSession();
  const copy = COPY[profile?.status ?? 'incomplete'] ?? COPY.incomplete;

  return (
    <ScreenContainer>
      <View className="flex-1 items-center justify-center gap-5 px-8">
        <View className="h-20 w-20 items-center justify-center rounded-full bg-brand-warning/15">
          <ClockCircleIcon size={40} color="#f59e0b" />
        </View>
        <Text className="text-center text-2xl font-extrabold text-brand-text">{copy.title}</Text>
        <Text className="text-center text-[15px] leading-6 text-brand-muted">{copy.body}</Text>
        {profile ? (
          <Text className="text-xs text-brand-muted">
            Signed in as {profile.full_name} ({profile.role})
          </Text>
        ) : null}
      </View>
      <View className="px-5 pb-4">
        <Button label="Sign out" variant="ghost" onPress={signOut} />
      </View>
    </ScreenContainer>
  );
}
