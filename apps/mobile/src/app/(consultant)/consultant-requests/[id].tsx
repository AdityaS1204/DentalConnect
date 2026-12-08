import { completeConsultation, getConsultation, respondToConsultation, type ConsultationView } from '@dc/shared';
import { router, useLocalSearchParams } from 'expo-router';
import React, { useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import {
  AttachmentsSection,
  CaseDescription,
  ConsultationStatusPill,
  LogisticsCard,
  SpecialtyTile,
  useLiveValue,
} from '@/components/consultations';
import { ContextualHeader } from '@/components/profile';
import { FormError, ScreenContainer } from '@/components/ui';
import { toErrorMessage } from '@/lib/error-message';
import { supabase } from '@/lib/supabase';

const back = () => (router.canGoBack() ? router.back() : router.navigate('/consultant-requests'));

/** Stitch "Request Details" (specialist view). */
export default function RequestDetailsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { value, isLoading, refreshing, error, reload } = useLiveValue(
    () => (supabase && id ? getConsultation(supabase, id) : Promise.resolve(null)),
    { errorMessage: 'Could not load this request.' },
  );

  return (
    <ScreenContainer edges={['top', 'bottom']}>
      <ContextualHeader title="Request Details" onBack={back} backLabel="Back to Consultation Requests" />
      {isLoading ? (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator color="#006A3B" />
        </View>
      ) : !value ? (
        <View className="flex-1 items-center justify-center gap-gutter-xs px-page-margin">
          <FormError message={error} />
          <Text className="font-title text-title-md text-light-on-surface">Request no longer available</Text>
          <Text className="text-center font-body text-body-sm text-light-on-surface-variant">
            Another specialist may have accepted it, or the clinic cancelled it.
          </Text>
        </View>
      ) : (
        <Details c={value} refreshing={refreshing} onRefresh={reload} />
      )}
    </ScreenContainer>
  );
}

function Details({ c, refreshing, onRefresh }: { c: ConsultationView; refreshing: boolean; onRefresh: () => void }) {
  const [busy, setBusy] = useState<'accept' | 'decline' | 'complete' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const isOpen = c.is_open && !c.consultant_id;

  const act = async (kind: 'accept' | 'decline' | 'complete') => {
    if (!supabase) return;
    setBusy(kind);
    setError(null);
    try {
      if (kind === 'complete') {
        await completeConsultation(supabase, c.id);
        onRefresh();
      } else {
        await respondToConsultation(supabase, c.id, kind === 'accept');
        // Declining an open request only hides it from me.
        if (kind === 'decline') back();
        else onRefresh();
      }
    } catch (e) {
      setError(toErrorMessage(e, 'Could not update this request.'));
      onRefresh();
    } finally {
      setBusy(null);
    }
  };

  return (
    <>
      <ScrollView
        className="flex-1 px-page-margin"
        contentContainerClassName="gap-section pb-section pt-gutter-lg"
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}>
        {/* Procedure & referring clinic card */}
        <View className="flex-row items-center justify-between gap-gutter-md rounded-lg border border-light-outline-variant/60 bg-light-surface-container-lowest p-gutter-lg">
          <View className="flex-1 flex-row items-center gap-gutter-md">
            <SpecialtyTile specialty={c.specialty} size={48} />
            <View className="flex-1">
              <Text className="font-headline text-title-lg text-light-on-surface">{c.treatment}</Text>
              <Text className="font-body text-body-sm text-light-on-surface-variant">{c.clinic_name ?? 'Clinic'}</Text>
            </View>
          </View>
          <ConsultationStatusPill status={c.status} viewer="consultant" large />
        </View>

        {isOpen ? (
          <View className="rounded-lg bg-light-primary-soft p-gutter-md">
            <Text className="font-body text-body-sm text-light-on-primary-soft">
              Open request to {c.specialty.toLowerCase()}s near {c.clinic_city ?? 'this clinic'}. The first specialist
              to accept takes the case.
            </Text>
          </View>
        ) : null}

        {/* Clinic address matters for on-site visits and once you've taken the case. */}
        <LogisticsCard c={c} showLocation={c.mode === 'onsite' || c.status === 'accepted'} />
        <CaseDescription text={c.description} />
        <AttachmentsSection c={c} />
        <FormError message={error} />
      </ScrollView>

      {c.status === 'pending' ? (
        <View className="flex-row gap-gutter-md border-t border-light-outline-variant/60 bg-light-surface-container-lowest px-page-margin py-gutter-md">
          <Pressable
            onPress={() => void act('decline')}
            disabled={busy != null}
            accessibilityRole="button"
            className="flex-1 items-center justify-center rounded-full bg-light-error-container px-gutter-md py-gutter-md">
            {busy === 'decline' ? (
              <ActivityIndicator color="#93000A" />
            ) : (
              <Text className="font-label text-label-lg text-light-on-error-container">Decline</Text>
            )}
          </Pressable>
          <Pressable
            onPress={() => void act('accept')}
            disabled={busy != null}
            accessibilityRole="button"
            className="flex-1 items-center justify-center rounded-full bg-light-primary px-gutter-md py-gutter-md">
            {busy === 'accept' ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text className="font-label text-label-lg text-light-on-primary">Accept Case</Text>
            )}
          </Pressable>
        </View>
      ) : c.status === 'accepted' ? (
        <View className="border-t border-light-outline-variant/60 bg-light-surface-container-lowest px-page-margin py-gutter-md">
          <Pressable
            onPress={() => void act('complete')}
            disabled={busy != null}
            accessibilityRole="button"
            className="items-center justify-center rounded-full bg-light-primary px-gutter-md py-gutter-md">
            {busy === 'complete' ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text className="font-label text-label-lg text-light-on-primary">Mark as Completed</Text>
            )}
          </Pressable>
        </View>
      ) : null}
    </>
  );
}
