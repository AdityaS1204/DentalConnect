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
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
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
import { FormError, ScreenContainer } from '@/components/ui';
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
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [sheet, setSheet] = useState<'reschedule' | 'republish' | null>(null);
  const status = effectiveStatus(c);

  const cancel = async () => {
    if (!supabase) return;
    setBusy(true);
    setError(null);
    try {
      await cancelConsultation(supabase, c.id);
      onRefresh();
    } catch (e) {
      setError(toErrorMessage(e, 'Could not cancel this request.'));
    } finally {
      setBusy(false);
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
          <Pressable
            onPress={() => setSheet('republish')}
            accessibilityRole="button"
            className="flex-row items-center justify-center gap-gutter-xs rounded-full bg-light-primary px-gutter-md py-gutter-md">
            <RestartIcon size={18} color="#FFFFFF" />
            <Text className="font-label text-label-lg text-light-on-primary">Publish Again</Text>
          </Pressable>
        </View>
      ) : status === 'pending' ? (
        <View className="border-t border-light-outline-variant/60 bg-light-surface-container-lowest px-page-margin py-gutter-md">
          <Pressable
            onPress={() => void cancel()}
            disabled={busy}
            accessibilityRole="button"
            className="items-center justify-center rounded-full bg-light-error-container px-gutter-md py-gutter-md">
            {busy ? (
              <ActivityIndicator color="#93000A" />
            ) : (
              <Text className="font-label text-label-lg text-light-on-error-container">Cancel Request</Text>
            )}
          </Pressable>
        </View>
      ) : c.status === 'accepted' ? (
        <View className="gap-gutter-xs border-t border-light-outline-variant/60 bg-light-surface-container-lowest px-page-margin py-gutter-md">
          {notice ? (
            <Text className="text-center font-body text-body-sm text-light-on-surface-variant">{notice}</Text>
          ) : null}
          <View className="flex-row gap-gutter-md">
            <Pressable
              onPress={() => setNotice('Messaging is coming in the next update.')}
              accessibilityRole="button"
              className="flex-1 flex-row items-center justify-center gap-gutter-xs rounded-full border border-light-outline-variant bg-light-surface-container-lowest px-gutter-md py-gutter-md">
              <ChatRoundLineIcon size={18} color="#006A3B" />
              <Text className="font-label text-label-lg text-light-primary">Message</Text>
            </Pressable>
            <Pressable
              onPress={() => setSheet('reschedule')}
              accessibilityRole="button"
              className="flex-1 flex-row items-center justify-center gap-gutter-xs rounded-full bg-light-primary px-gutter-md py-gutter-md">
              <RestartIcon size={18} color="#FFFFFF" />
              <Text className="font-label text-label-lg text-light-on-primary">Reschedule</Text>
            </Pressable>
          </View>
        </View>
      ) : null}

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
