import { submitClinicCertificate, submitConsultantDocuments } from '@dc/shared';
import { ClockCircleIcon } from '@solar-icons/react-native/bold/clock-circle';
import React, { useState } from 'react';
import { toErrorMessage } from '@/lib/error-message';
import { ScrollView, Text, View } from 'react-native';
import { Button, DocumentUploadField, FormError, ScreenContainer } from '@/components/ui';
import { useSession } from '@/lib/auth-context';
import { supabase } from '@/lib/supabase';

const COPY: Record<string, { title: string; body: string }> = {
  pending: {
    title: 'Under review',
    body: 'Your application is being reviewed by our team. You’ll be notified once your account is verified.',
  },
  rejected: {
    title: 'Application not approved',
    body: 'Your application was not approved. Please contact support for the next steps.',
  },
};

const INCOMPLETE_COPY: Record<string, { title: string; body: string }> = {
  clinic: {
    title: 'One last step',
    body: 'Upload your clinic registration certificate so our team can verify your account.',
  },
  consultant: {
    title: 'Verify your credentials',
    body: 'Upload your DCI registration and MDS degree so our team can verify your profile.',
  },
};

export default function PendingStatusScreen() {
  const { profile, signOut, refreshProfile } = useSession();
  const status = profile?.status ?? 'incomplete';
  const role = profile?.role ?? 'clinic';

  const copy =
    status === 'incomplete'
      ? (INCOMPLETE_COPY[role] ?? INCOMPLETE_COPY.clinic)
      : (COPY[status] ?? COPY.pending);

  const showClinicUpload = role === 'clinic' && status === 'incomplete';
  const showConsultantUpload = role === 'consultant' && status === 'incomplete';

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dciKey, setDciKey] = useState<string | null>(null);
  const [mdsKey, setMdsKey] = useState<string | null>(null);

  const runSubmit = async (action: () => Promise<void>) => {
    if (!supabase) {
      setError('Supabase is not configured.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await action();
      await refreshProfile();
    } catch (e) {
      setError(toErrorMessage(e, 'Could not submit for review. Try again.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleClinicUploaded = (objectKey: string) =>
    runSubmit(() => submitClinicCertificate(supabase!, objectKey));

  const submitConsultant = () => {
    if (!dciKey || !mdsKey) return;
    void runSubmit(() => submitConsultantDocuments(supabase!, { dciDocKey: dciKey, mdsDocKey: mdsKey }));
  };

  return (
    <ScreenContainer>
      <ScrollView
        className="flex-1 px-page-margin"
        contentContainerClassName="flex-grow justify-center gap-section py-section">
        <View className="items-center gap-gutter-lg">
          <View className="h-20 w-20 items-center justify-center rounded-full bg-warning-container">
            <ClockCircleIcon size={40} color="#92400E" />
          </View>
          <Text className="text-center font-display text-headline-lg text-light-on-surface">
            {copy.title}
          </Text>
          <Text className="text-center font-body text-body-md text-light-on-surface-variant">
            {copy.body}
          </Text>
          {profile ? (
            <Text className="font-body text-body-sm text-light-on-surface-variant">
              Signed in as {profile.full_name} ({profile.role})
            </Text>
          ) : null}
        </View>

        {showClinicUpload ? (
          <View className="gap-gutter-md">
            <FormError message={error} />
            {submitting ? (
              <Text className="text-center font-body text-body-sm text-light-on-surface-variant">
                Submitting for review…
              </Text>
            ) : (
              <DocumentUploadField
                label="Upload clinic registration certificate"
                onUploaded={(objectKey) => void handleClinicUploaded(objectKey)}
              />
            )}
          </View>
        ) : null}

        {showConsultantUpload ? (
          <View className="gap-gutter-md">
            <FormError message={error} />
            <DocumentUploadField
              label="Upload DCI registration"
              onUploaded={(objectKey) => setDciKey(objectKey)}
            />
            <DocumentUploadField
              label="Upload MDS degree certificate"
              onUploaded={(objectKey) => setMdsKey(objectKey)}
            />
            <Button
              label="Submit for verification"
              variant="consultant"
              disabled={!dciKey || !mdsKey}
              loading={submitting}
              onPress={submitConsultant}
            />
          </View>
        ) : null}
      </ScrollView>

      <View className="px-page-margin pb-gutter-lg">
        <Button label="Sign out" variant="ghost" onPress={signOut} />
      </View>
    </ScreenContainer>
  );
}
