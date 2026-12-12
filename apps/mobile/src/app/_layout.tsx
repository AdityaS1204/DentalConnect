import '../global.css';
import {
  InstrumentSans_400Regular,
  InstrumentSans_500Medium,
  InstrumentSans_600SemiBold,
  InstrumentSans_700Bold,
} from '@expo-google-fonts/instrument-sans';
import { Outfit_600SemiBold, Outfit_700Bold } from '@expo-google-fonts/outfit';
import { SplineSansMono_500Medium } from '@expo-google-fonts/spline-sans-mono';
import { useFonts } from 'expo-font';
import { DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { ToastHost } from '@/components/ui';
import { Brand } from '@/constants/theme';
import { SessionProvider, useSession } from '@/lib/auth-context';
import { configureNotifications, usePushRegistration } from '@/lib/notifications';
import { RealtimeProvider, useRealtimeEvent } from '@/lib/realtime';

SplashScreen.preventAutoHideAsync().catch(() => {});
configureNotifications();

/** Holds the splash screen until fonts load and the auth/session load settles. */
function SplashScreenController({ fontsLoaded }: { fontsLoaded: boolean }) {
  const { isLoading } = useSession();
  useEffect(() => {
    if (!isLoading && fontsLoaded) {
      SplashScreen.hideAsync().catch(() => {});
    }
  }, [isLoading, fontsLoaded]);
  return null;
}

/**
 * Re-reads the profile when the team changes this account's status (e.g. a
 * suspension), so the guards below move the user to the right screen at once.
 */
function AccountStatusWatcher() {
  const { refreshProfile } = useSession();
  useRealtimeEvent((e) => {
    if (e.kind === 'account.status') void refreshProfile();
  });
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
  usePushRegistration(authed && verified);

  return (
    <RealtimeProvider userId={authed && verified ? (session?.user.id ?? null) : null}>
      <AccountStatusWatcher />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: Brand.bg },
          animation: 'slide_from_right',
        }}>
        {/* Always available: redirects to the right screen for the auth state. */}
        <Stack.Screen name="index" />

        <Stack.Protected guard={!authed}>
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

        {/* Shared by both roles; pushed over the tabs from the header bell. */}
        <Stack.Protected guard={authed && verified}>
          <Stack.Screen name="notifications" />
        </Stack.Protected>
      </Stack>
    </RealtimeProvider>
  );
}

export default function RootLayout() {
  const [fontsLoaded] = useFonts({
    Outfit_600SemiBold,
    Outfit_700Bold,
    InstrumentSans_400Regular,
    InstrumentSans_500Medium,
    InstrumentSans_600SemiBold,
    InstrumentSans_700Bold,
    SplineSansMono_500Medium,
  });

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SessionProvider>
        <ThemeProvider value={DefaultTheme}>
          <StatusBar style="dark" />
          <SplashScreenController fontsLoaded={fontsLoaded} />
          <RootNavigator />
          <ToastHost />
        </ThemeProvider>
      </SessionProvider>
    </GestureHandlerRootView>
  );
}
