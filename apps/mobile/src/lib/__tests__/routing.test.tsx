import { beforeEach, describe, expect, it } from '@jest/globals';
import { act } from '@testing-library/react-native';
import { Redirect, Stack, router } from 'expo-router';
import { renderRouter } from 'expo-router/testing-library';
import React, { useSyncExternalStore } from 'react';
import { Text } from 'react-native';
import { homeHrefFor } from '../home-route';

/**
 * Mirrors the real route tree + root-layout guards (src/app/_layout.tsx) with a
 * controllable auth store, to lock in that `/` always resolves. Regression for
 * "Unmatched Route" after sign-up and on cold start while signed in.
 */
type Profile = { role: 'clinic' | 'consultant'; status: 'incomplete' | 'pending' | 'verified' | 'rejected' };
type State = { authed: boolean; profile: Profile | null };
let state: State = { authed: false, profile: null };
const listeners = new Set<() => void>();
const setState = (s: Partial<State>) => {
  state = { ...state, ...s };
  listeners.forEach((l) => l());
};
const useAuth = () =>
  useSyncExternalStore(
    (l) => (listeners.add(l), () => listeners.delete(l)),
    () => state,
  );

function RootNavigator() {
  const { authed, profile } = useAuth();
  const verified = profile?.status === 'verified';
  const role = profile?.role;
  return (
    <Stack screenOptions={{ headerShown: false }}>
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
    </Stack>
  );
}

function Index() {
  const { authed, profile } = useAuth();
  return <Redirect href={homeHrefFor(authed, profile)} />;
}

const S = (label: string) => {
  const Screen = () => <Text>{label}</Text>;
  Screen.displayName = label;
  return Screen;
};
const Group = () => <Stack screenOptions={{ headerShown: false }} />;

const routes = {
  _layout: RootNavigator,
  index: Index,
  '(auth)/_layout': Group,
  '(auth)/welcome': S('WELCOME'),
  '(auth)/login': S('LOGIN'),
  '(auth)/consultant-register': S('REGISTER'),
  '(pending)/_layout': Group,
  '(pending)/status': S('PENDING'),
  '(clinic)/_layout': Group,
  '(clinic)/clinic-dashboard': S('CLINIC_DASH'),
  '(consultant)/_layout': Group,
  '(consultant)/consultant-dashboard': S('CONSULTANT_DASH'),
};

// renderRouter's result is the RNTL render result extended with getPathname().
let view: Awaited<ReturnType<typeof renderRouter>>;
const mount = async () => {
  view = await renderRouter(routes, { initialUrl: '/' });
};
const visible = () =>
  ['WELCOME', 'LOGIN', 'REGISTER', 'PENDING', 'CLINIC_DASH', 'CONSULTANT_DASH'].find((t) =>
    view.queryByText(t),
  ) ?? `UNMATCHED (path=${view.getPathname()})`;

describe('root routing', () => {
  beforeEach(() => {
    state = { authed: false, profile: null };
  });

  it('signed out: / shows welcome, Get Started reaches login', async () => {
    await mount();
    expect(visible()).toBe('WELCOME');
    await act(async () => router.push('/login'));
    expect(visible()).toBe('LOGIN');
  });

  it('sign-up from the register screen lands on pending (never unmatched)', async () => {
    await mount();
    await act(async () => router.push('/consultant-register'));
    expect(visible()).toBe('REGISTER');

    // SIGNED_IN fires before the profile row exists.
    await act(async () => setState({ authed: true, profile: null }));
    expect(visible()).toBe('PENDING');

    await act(async () => setState({ profile: { role: 'consultant', status: 'incomplete' } }));
    expect(visible()).toBe('PENDING');
  });

  it.each([
    [{ role: 'consultant', status: 'incomplete' } as Profile, 'PENDING'],
    [{ role: 'clinic', status: 'pending' } as Profile, 'PENDING'],
    [{ role: 'clinic', status: 'verified' } as Profile, 'CLINIC_DASH'],
    [{ role: 'consultant', status: 'verified' } as Profile, 'CONSULTANT_DASH'],
  ])('cold start while signed in (%o) resolves to %s', async (profile, expected) => {
    state = { authed: true, profile };
    await mount();
    expect(visible()).toBe(expected);
  });

  it('sign-out from a dashboard returns to welcome', async () => {
    state = { authed: true, profile: { role: 'clinic', status: 'verified' } };
    await mount();
    expect(visible()).toBe('CLINIC_DASH');
    await act(async () => setState({ authed: false, profile: null }));
    expect(visible()).toBe('WELCOME');
  });
});
