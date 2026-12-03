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

export default function RootLayout() {
  return (
    <SessionProvider>
      <ThemeProvider value={DarkTheme}>
        <StatusBar style="light" />
        <SplashScreenController />
        <Stack
          screenOptions={{
            headerShown: false,
            contentStyle: { backgroundColor: Brand.bg },
            animation: 'slide_from_right',
          }}>
          <Stack.Screen name="index" />
          <Stack.Screen name="auth/clinic" />
          <Stack.Screen name="auth/consultant" />
        </Stack>
      </ThemeProvider>
    </SessionProvider>
  );
}
