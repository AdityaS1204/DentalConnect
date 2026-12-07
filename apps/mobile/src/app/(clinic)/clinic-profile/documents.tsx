import { getMyClinicProfile } from '@dc/shared';
import React from 'react';
import { useAsyncValue } from '@/components/home';
import { DocumentsView } from '@/components/profile/documents-view';
import { useSession } from '@/lib/auth-context';
import { supabase } from '@/lib/supabase';

export default function ClinicDocumentsScreen() {
  const { profile } = useSession();
  const { value, isLoading } = useAsyncValue(() =>
    supabase ? getMyClinicProfile(supabase) : Promise.resolve(null),
  );
  return (
    <DocumentsView
      status={profile?.status ?? 'incomplete'}
      isLoading={isLoading}
      idLabel="Clinic registration ID"
      idValue={value?.registration_id}
      documents={[{ label: 'Clinic registration certificate', uploaded: !!value?.certificate_key }]}
    />
  );
}
