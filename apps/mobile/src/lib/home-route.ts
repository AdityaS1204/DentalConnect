import type { ProfileRow } from '@dc/shared';

export type HomeHref = '/welcome' | '/status' | '/clinic-dashboard' | '/consultant-dashboard';

/**
 * Where `/` should send the user for their auth state. Mirrors the
 * Stack.Protected guards in the root layout, so `/` always resolves to a
 * screen that is currently allowed.
 */
export function homeHrefFor(
  authed: boolean,
  profile: Pick<ProfileRow, 'role' | 'status'> | null,
): HomeHref {
  if (!authed) return '/welcome';
  if (profile?.status !== 'verified') return '/status';
  return profile.role === 'clinic' ? '/clinic-dashboard' : '/consultant-dashboard';
}
