import {
  cancelConsultation,
  effectiveStatus,
  getConsultation,
  republishRequest,
  requestReschedule,
  type ConsultationView,
} from '@dc/shared';
import { ChatRoundLineIcon } from '@solar-icons/react-native/linear/chat-round-line';
import { RestartIcon } from '@solar-icons/react-native/linear/restart';
import { router, useLocalSearchParams } from 'expo-router';
import React, { useState } from 'react';
import { ActivityIndicator, RefreshControl, ScrollView, Text, View } from 'react-native';
import {
  AttachmentsSection,
  CaseDescription,
  ConsultationStatusPill,
  InterestedSpecialists,
  LogisticsCard,
  ScheduleCard,
  SpecialtyTile,
  TimeSheet,
  useLiveValue,
} from '@/components/consultations';
import { Avatar, ContextualHeader } from '@/components/profile';
import { Button, ConfirmSheet, FormError, ScreenContainer, showToast } from '@/components/ui';
import { toErrorMessage } from '@/lib/error-message';
import { supabase } from '@/lib/supabase';

const back = () => (router.canGoBack() ? router.back() : router.navigate('/clinic-requests'));

/** Stitch "Consultation Details" (clinic view). */
export default function ConsultationDetailsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  // Live: realtime pings for this consultation, slow poll as a safety net.
  const { value, isLoading, refreshing, error, reload } = useLiveValue(
    () => (supabase && id ? getConsultation(supabase, id) : Promise.resolve(null)),
    { pollMs: 120_000, realtime: id, errorMessage: 'Could not load this consultation.' },
  );

  return (
    <ScreenContainer edges={['top', 'bottom']}>
      <ContextualHeader title="Consultation Details" onBack={back} backLabel="Back to My Consultations" />
      {isLoading ? (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator color="#006A3B" />
        </View>
      ) : !value ? (
        <View className="flex-1 items-center justify-center gap-gutter-xs px-page-margin">
          <FormError message={error} />
          <Text className="font-title text-title-md text-light-on-surface">Consultation not found</Text>
        </View>
      ) : (
        <Details c={value} refreshing={refreshing} onRefresh={reload} />
      )}
    </ScreenContainer>
  );
}

function Details({ c, refreshing, onRefresh }: { c: ConsultationView; refreshing: boolean; onRefresh: () => void }) {
  const [error, setError] = useState<string | null>(null);
  const [sheet, setSheet] = useState<'reschedule' | 'republish' | 'cancel' | null>(null);
  const status = effectiveStatus(c);

  /** Resolves false when it failed, so the button can show it. */
  const cancel = async (): Promise<boolean> => {
    if (!supabase) return false;
    setError(null);
    try {
      await cancelConsultation(supabase, c.id);
      onRefresh();
      return true;
    } catch (e) {
      setError(toErrorMessage(e, 'Could not cancel this request.'));
      return false;
    }
  };

  const choosing = status === 'pending' && c.is_open && !c.consultant_id;

  return (
    <>
      <ScrollView
        className="flex-1 px-page-margin"
        contentContainerClassName="gap-section pb-section pt-gutter-lg"
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}>
        {/* Procedure & specialist header card */}
        <View className="flex-row items-center justify-between gap-gutter-md rounded-lg border border-light-outline-variant/60 bg-light-surface-container-lowest p-gutter-lg">
          <View className="flex-1 flex-row items-center gap-gutter-md">
            {c.consultant_name ? (
              <Avatar uri={c.consultant_avatar} name={c.consultant_name} size={48} />
            ) : (
              <SpecialtyTile specialty={c.specialty} size={48} />
            )}
            <View className="flex-1">
              <Text className="font-headline text-title-lg text-light-on-surface">{c.treatment}</Text>
              <Text className="font-body text-body-sm text-light-on-surface-variant">
                {c.consultant_name
                  ? `${c.consultant_name}${c.consultant_specialty ? ` · ${c.consultant_specialty}` : ''}`
                  : `Open request · ${c.specialty}`}
              </Text>
            </View>
          </View>
          <ConsultationStatusPill status={status} viewer="clinic" large />
        </View>

        {choosing ? (
          <View className="rounded-lg bg-warning-container p-gutter-md">
            <Text className="font-body text-body-sm text-on-warning-container">
              Specialists near you can show interest in this case. Review them below and select one.
            </Text>
          </View>
        ) : null}

        {status === 'expired' ? (
          <View className="rounded-lg bg-light-surface-container p-gutter-md">
            <Text className="font-body text-body-sm text-light-on-surface-variant">
              This request expired before you chose a specialist. Publish it again to reach specialists near you.
            </Text>
          </View>
        ) : null}

        {choosing ? <InterestedSpecialists c={c} onAssigned={onRefresh} /> : null}

        <ScheduleCard c={c} viewer="clinic" onChanged={onRefresh} onPropose={() => setSheet('reschedule')} />

        <LogisticsCard c={c} showLocation />
        <CaseDescription text={c.description} />
        <AttachmentsSection c={c} />
        <FormError message={error} />
      </ScrollView>

      {status === 'expired' && c.is_open ? (
        <View className="border-t border-light-outline-variant/60 bg-light-surface-container-lowest px-page-margin py-gutter-md">
          <Button
            label="Publish Again"
            size="md"
            icon={<RestartIcon size={18} color="#FFFFFF" />}
            onPress={() => setSheet('republish')}
          />
        </View>
      ) : status === 'pending' ? (
        <View className="border-t border-light-outline-variant/60 bg-light-surface-container-lowest px-page-margin py-gutter-md">
          <Button
            label="Cancel Request"
            variant="danger"
            size="md"
            onPress={() => {
              setError(null);
              setSheet('cancel');
            }}
          />
        </View>
      ) : c.status === 'accepted' ? (
        <View className="border-t border-light-outline-variant/60 bg-light-surface-container-lowest px-page-margin py-gutter-md">
          <View className="flex-row gap-gutter-md">
            <Button
              label="Message"
              variant="outline"
              size="md"
              className="flex-1"
              icon={<ChatRoundLineIcon size={18} color="#006A3B" />}
              onPress={() => showToast('Messaging is coming in the next update.')}
            />
            <Button
              label="Reschedule"
              size="md"
              className="flex-1"
              icon={<RestartIcon size={18} color="#FFFFFF" />}
              onPress={() => setSheet('reschedule')}
            />
          </View>
        </View>
      ) : null}

      <ConfirmSheet
        visible={sheet === 'cancel'}
        title="Cancel this request?"
        message={
          c.consultant_name
            ? `${c.consultant_name} will be told it’s cancelled. You can’t undo this.`
            : 'Specialists will no longer see it, and anyone interested will be told. You can’t undo this.'
        }
        confirmLabel="Cancel This Request"
        dismissLabel="Keep Request"
        error={error}
        onConfirm={cancel}
        onClose={() => setSheet(null)}
      />
      <TimeSheet
        visible={sheet === 'reschedule'}
        title="Request Reschedule"
        submitLabel="Send Request"
        withNote
        onClose={() => setSheet(null)}
        onSubmit={async ({ time, note }) => {
          if (!supabase) return;
          await requestReschedule(supabase, c.id, time, note);
          onRefresh();
        }}
      />
      <TimeSheet
        visible={sheet === 'republish'}
        title="Publish Again"
        submitLabel="Publish"
        withExpiry
        onClose={() => setSheet(null)}
        onSubmit={async ({ time, expiresInHours }) => {
          if (!supabase) return;
          const id = await republishRequest(supabase, c.id, time, expiresInHours);
          router.replace({ pathname: '/clinic-requests/[id]', params: { id } });
        }}
      />
    </>
  );
}
