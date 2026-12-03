import '../global.css';
import { DarkTheme, ThemeProvider } from 'expo-router';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect } from 'react';
import { Brand } from '@/constants/theme';
import { SessionProvider, useSession } from '@/lib/auth-context';

SplashScreen.preventAutoHideAsync().catch(() => {});

/** Holds the splash screen until the initial auth/session load settles. */
function SplashScreenController() {
  const { isLoading } = useSession();
  useEffect(() => {
    if (!isLoading) {
      SplashScreen.hideAsync().catch(() => {});
    }
  }, [isLoading]);
  return null;
}

/**
 * Role- and verification-aware navigator. Unverified users can only reach the
 * pending screen; verified users reach their role dashboard. Enforced here in
 * the UI; server-side RLS enforcement of the same rules lands in later
 * increments.
 */
function RootNavigator() {
  const { session, profile } = useSession();
  const authed = !!session;
  const verified = profile?.status === 'verified';
  const role = profile?.role;

  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: Brand.bg },
        animation: 'slide_from_right',
      }}>
      <Stack.Protected guard={!authed}>
        <Stack.Screen name="index" />
        <Stack.Screen name="(auth)" />
      </Stack.Protected>

      <Stack.Protected guard={authed && !verified}>
        <Stack.Screen name="(pending)" />
      </Stack.Protected>

      <Stack.Protected guard={authed && verified && role === 'clinic'}>
        <Stack.Screen name="(clinic)" />
      </Stack.Protected>

      <Stack.Protected guard={authed && verified && role === 'consultant'}>
        <Stack.Screen name="(consultant)" />
      </Stack.Protected>
    </Stack>
  );
}

export default function RootLayout() {
  return (
    <SessionProvider>
      <ThemeProvider value={DarkTheme}>
        <StatusBar style="light" />
        <SplashScreenController />
        <RootNavigator />
      </ThemeProvider>
    </SessionProvider>
  );
}
