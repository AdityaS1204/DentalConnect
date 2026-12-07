import { getMyConsultantProfile } from '@dc/shared';
import React from 'react';
import { useAsyncValue } from '@/components/home';
import { DocumentsView } from '@/components/profile/documents-view';
import { useSession } from '@/lib/auth-context';
import { supabase } from '@/lib/supabase';

export default function ConsultantDocumentsScreen() {
  const { profile } = useSession();
  const { value, isLoading } = useAsyncValue(() =>
    supabase ? getMyConsultantProfile(supabase) : Promise.resolve(null),
  );
  return (
    <DocumentsView
      status={profile?.status ?? 'incomplete'}
      isLoading={isLoading}
      idLabel="Dental Council registration no."
      idValue={value?.dci_registration_no}
      documents={[
        { label: 'DCI registration certificate', uploaded: !!value?.dci_doc_key },
        { label: 'MDS degree certificate', uploaded: !!value?.mds_doc_key },
      ]}
    />
  );
}
