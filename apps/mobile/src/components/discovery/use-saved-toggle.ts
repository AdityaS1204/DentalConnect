import { saveConsultant, unsaveConsultant } from '@dc/shared';
import { useCallback, useState } from 'react';
import { toErrorMessage } from '@/lib/error-message';
import { supabase } from '@/lib/supabase';

/** Optimistic bookmark toggle for one specialist; rolls back on failure. */
export function useSavedToggle(consultantId: string, initial: boolean) {
  const [saved, setSaved] = useState(initial);
  const [error, setError] = useState<string | null>(null);

  const toggle = useCallback(async () => {
    if (!supabase) return;
    const next = !saved;
    setSaved(next);
    setError(null);
    try {
      if (next) await saveConsultant(supabase, consultantId);
      else await unsaveConsultant(supabase, consultantId);
    } catch (e) {
      setSaved(!next);
      setError(toErrorMessage(e, 'Could not update saved specialists.'));
    }
  }, [consultantId, saved]);

  return { saved, error, toggle };
}
