import { Redirect } from 'expo-router';
import React from 'react';
import { useSession } from '@/lib/auth-context';
import { homeHrefFor } from '@/lib/home-route';

/**
 * Unguarded entry route. `/` is where the app opens and where Stack.Protected
 * falls back when a guard flips (sign-up, sign-in, sign-out, verification), so
 * it must always resolve — it redirects to the screen allowed for the current
 * auth state. The splash screen stays up while the session is loading.
 */
export default function Index() {
  const { session, profile, isLoading } = useSession();
  if (isLoading) return null;
  return <Redirect href={homeHrefFor(!!session, profile)} />;
}
