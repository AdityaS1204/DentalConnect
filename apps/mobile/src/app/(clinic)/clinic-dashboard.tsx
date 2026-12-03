import React from 'react';
import { Text, View } from 'react-native';
import { Button, ScreenContainer } from '@/components/ui';
import { useSession } from '@/lib/auth-context';

export default function ClinicDashboardScreen() {
  const { profile, signOut } = useSession();
  return (
    <ScreenContainer>
      <View className="flex-1 gap-2 px-6 pt-6">
        <Text className="text-sm font-semibold text-brand-clinic">CLINIC</Text>
        <Text className="text-2xl font-extrabold text-brand-text">
          Welcome{profile ? `, ${profile.full_name}` : ''}
        </Text>
        <Text className="text-[15px] leading-6 text-brand-muted">
          Your clinic is verified. Specialist discovery, consultation requests and live
          requests arrive in the next increments.
        </Text>
      </View>
      <View className="px-5 pb-4">
        <Button label="Sign out" variant="ghost" onPress={signOut} />
      </View>
    </ScreenContainer>
  );
}
