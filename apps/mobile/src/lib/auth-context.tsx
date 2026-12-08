import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import {
  getSessionProfile,
  signIn as signInData,
  signOut as signOutData,
  type LoginInput,
  type ProfileRow,
  type Session,
} from '@dc/shared';
import { unregisterDevice } from './notifications/push';
import { isSupabaseConfigured, supabase } from './supabase';

interface SessionContextValue {
  session: Session | null;
  profile: ProfileRow | null;
  /** True until the initial session + profile load settles. */
  isLoading: boolean;
  /** False when Supabase env vars are missing (pre-provisioning). */
  isConfigured: boolean;
  signIn: (input: LoginInput) => Promise<void>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const SessionContext = createContext<SessionContextValue | undefined>(undefined);

export function SessionProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<ProfileRow | null>(null);
  // Start "loaded" when Supabase isn't configured — there is no session to wait for.
  const [isLoading, setIsLoading] = useState(() => supabase != null);

  // Monotonic token so a slow/earlier load (e.g. the SIGNED_IN event that fires
  // mid sign-up, before the profiles row exists) can't overwrite a newer one.
  const loadSeq = useRef(0);
  const loadProfile = useCallback(async () => {
    if (!supabase) {
      setProfile(null);
      return;
    }
    const seq = ++loadSeq.current;
    try {
      const next = await getSessionProfile(supabase);
      if (seq === loadSeq.current) setProfile(next);
    } catch (error) {
      console.warn('[auth] failed to load profile', error);
      if (seq === loadSeq.current) setProfile(null);
    }
  }, []);

  useEffect(() => {
    if (!supabase) {
      return;
    }
    let active = true;

    supabase.auth.getSession().then(async ({ data }) => {
      if (!active) return;
      setSession(data.session);
      if (data.session) await loadProfile();
      setIsLoading(false);
    });

    const { data: sub } = supabase.auth.onAuthStateChange(async (_event, nextSession) => {
      setSession(nextSession);
      if (nextSession) {
        await loadProfile();
      } else {
        setProfile(null);
      }
    });

    return () => {
      active = false;
      sub.subscription.unsubscribe();
    };
  }, [loadProfile]);

  const signIn = useCallback(async (input: LoginInput) => {
    if (!supabase) throw new Error('Supabase is not configured.');
    await signInData(supabase, input);
    // session + profile update via onAuthStateChange above.
  }, []);

  const signOut = useCallback(async () => {
    if (!supabase) return;
    // Stop pushes to this device while the session can still authorise it.
    await unregisterDevice(supabase).catch((e) => console.warn('[notifications] unregister failed', e));
    await signOutData(supabase);
  }, []);

  const value: SessionContextValue = {
    session,
    profile,
    isLoading,
    isConfigured: isSupabaseConfigured,
    signIn,
    signOut,
    refreshProfile: loadProfile,
  };

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): SessionContextValue {
  const ctx = useContext(SessionContext);
  if (!ctx) {
    throw new Error('useSession must be used within a <SessionProvider>');
  }
  return ctx;
}
