import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { pickAndUploadAvatar } from '@/lib/avatar';
import { useSession } from '@/lib/auth-context';
import { toErrorMessage } from '@/lib/error-message';
import { supabase } from '@/lib/supabase';

/** Reloads a value every time the screen gains focus (e.g. after editing a section). */
export function useFocusedValue<T>(load: () => Promise<T>) {
  const [value, setValue] = useState<T | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  useFocusEffect(
    useCallback(() => {
      let active = true;
      load()
        .then((v) => {
          if (active) {
            setValue(v);
            setError(null);
          }
        })
        .catch((e) => {
          if (active) setError(toErrorMessage(e, 'Could not load your profile.'));
        })
        .finally(() => {
          if (active) setIsLoading(false);
        });
      return () => {
        active = false;
      };
      // Callers pass inline closures over module-level clients; reload on focus only.
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []),
  );

  return { value, isLoading, error };
}

/** Wraps a save action with saving / error state; returns true on success. */
export function useSaveAction() {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = useCallback(async (action: () => Promise<void>) => {
    setSaving(true);
    setError(null);
    try {
      await action();
      return true;
    } catch (e) {
      setError(toErrorMessage(e, 'Could not save your changes. Try again.'));
      return false;
    } finally {
      setSaving(false);
    }
  }, []);

  return { saving, error, run };
}

/** Pick → upload → refresh the session profile so every avatar updates. */
export function useChangePhoto() {
  const { refreshProfile } = useSession();
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const changePhoto = useCallback(async () => {
    if (!supabase) {
      setError('Supabase is not configured.');
      return;
    }
    setError(null);
    setUploading(true);
    try {
      const url = await pickAndUploadAvatar(supabase);
      if (url) await refreshProfile();
    } catch (e) {
      setError(toErrorMessage(e, 'Could not update your photo. Try again.'));
    } finally {
      setUploading(false);
    }
  }, [refreshProfile]);

  return { changePhoto, uploading, error };
}
