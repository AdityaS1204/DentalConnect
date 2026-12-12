import {
  completeConsultation,
  effectiveStatus,
  getConsultation,
  requestReschedule,
  getMyReaction,
  reactToRequest,
  respondToConsultation,
  withdrawReaction,
  type ConsultationView,
  type ReactionStatus,
} from '@dc/shared';
import { router, useLocalSearchParams } from 'expo-router';
import React, { useState } from 'react';
import { ActivityIndicator, RefreshControl, ScrollView, Text, View } from 'react-native';
import {
  AttachmentsSection,
  CaseDescription,
  ConsultationStatusPill,
  LogisticsCard,
  ScheduleCard,
  SpecialtyTile,
  TimeSheet,
  useLiveValue,
} from '@/components/consultations';
import { ContextualHeader } from '@/components/profile';
import {
  Button,
  ConfirmSheet,
  flushPendingUndo,
  FormError,
  runWithUndo,
  ScreenContainer,
  showToast,
} from '@/components/ui';
import { toErrorMessage } from '@/lib/error-message';
import { hideRequest, unhideRequest } from '@/lib/hidden-requests';
import { supabase } from '@/lib/supabase';

const back = () => (router.canGoBack() ? router.back() : router.navigate('/consultant-requests'));

type Loaded = { c: ConsultationView; reaction: ReactionStatus | null } | null;

async function load(id: string | undefined): Promise<Loaded> {
  if (!supabase || !id) return null;
  const [c, mine] = await Promise.all([getConsultation(supabase, id), getMyReaction(supabase, id)]);
  // A case that went to someone else is no longer visible as a request, but my
  // response to it is: show that instead of "not found".
  const shown = c ?? mine;
  return shown ? { c: shown, reaction: mine?.reaction_status ?? null } : null;
}

/** Stitch "Request Details" (specialist view). */
export default function RequestDetailsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { value, isLoading, refreshing, error, reload } = useLiveValue(() => load(id), {
    pollMs: 120_000,
    realtime: id,
    errorMessage: 'Could not load this request.',
  });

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
            The clinic may have chosen a specialist or cancelled it.
          </Text>
        </View>
      ) : (
        <Details c={value.c} reaction={value.reaction} refreshing={refreshing} onRefresh={reload} />
      )}
    </ScreenContainer>
  );
}

type Action = 'interested' | 'not-interested' | 'withdraw' | 'accept' | 'decline' | 'complete';

function Details({
  c,
  reaction,
  refreshing,
  onRefresh,
}: {
  c: ConsultationView;
  reaction: ReactionStatus | null;
  refreshing: boolean;
  onRefresh: () => void;
}) {
  const [busy, setBusy] = useState<Action | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sheet, setSheet] = useState(false);
  const [confirm, setConfirm] = useState<'decline' | 'complete' | null>(null);
  // Withdrawn on screen while the undo window is open (the server hears later).
  const [withdrawn, setWithdrawn] = useState(false);
  const status = effectiveStatus(c);
  const openPending = c.is_open && status === 'pending' && !c.consultant_id;
  const interested = openPending && reaction === 'interested' && !withdrawn;
  const filled = reaction === 'filled';
  // Expired before the clinic chose anyone (my interest, if any, lapsed with it).
  const expired = status === 'expired' || reaction === 'expired';
  const closed = filled || expired;
  const directPending = !c.is_open && c.status === 'pending';

  /** Resolves false when it failed, so the button can show it. */
  const act = async (kind: 'interested' | 'accept' | 'decline' | 'complete'): Promise<boolean> => {
    if (!supabase) return false;
    setBusy(kind);
    setError(null);
    try {
      // A withdrawal still in its undo window reaches the server first.
      await flushPendingUndo();
      switch (kind) {
        case 'interested':
          await reactToRequest(supabase, c.id);
          setWithdrawn(false);
          break;
        case 'accept':
        case 'decline':
          await respondToConsultation(supabase, c.id, kind === 'accept');
          break;
        case 'complete':
          await completeConsultation(supabase, c.id);
          break;
      }
      onRefresh();
      return true;
    } catch (e) {
      setError(toErrorMessage(e, 'Could not update this request.'));
      onRefresh();
      return false;
    } finally {
      setBusy(null);
    }
  };

  const press = (kind: Action): unknown => {
    // Final for the other side too: ask first.
    if (kind === 'decline' || kind === 'complete') {
      setError(null);
      setConfirm(kind);
      return;
    }
    const client = supabase;
    if (!client) return;
    // Reversible: act now, offer Undo, tell the server when the window closes.
    if (kind === 'withdraw') {
      setWithdrawn(true);
      runWithUndo({
        message: 'Interest withdrawn',
        commit: async () => {
          await withdrawReaction(client, c.id);
          onRefresh();
        },
        onUndo: () => setWithdrawn(false),
        onError: (e) => {
          setWithdrawn(false);
          showToast(toErrorMessage(e, 'Could not withdraw your interest.'));
          onRefresh();
        },
      });
      return;
    }
    if (kind === 'not-interested') {
      hideRequest(c.id);
      runWithUndo({
        message: 'Request hidden',
        commit: () => respondToConsultation(client, c.id, false),
        onUndo: () => unhideRequest(c.id),
        onError: (e) => {
          unhideRequest(c.id);
          showToast(toErrorMessage(e, 'Could not hide this request.'));
        },
      });
      back();
      return;
    }
    return act(kind);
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
            <SpecialtyTile specialty={c.specialty} size={48} muted={closed} />
            <View className="flex-1">
              <Text className="font-headline text-title-lg text-light-on-surface">{c.treatment}</Text>
              <Text className="font-body text-body-sm text-light-on-surface-variant">{c.clinic_name ?? 'Clinic'}</Text>
            </View>
          </View>
          <ConsultationStatusPill status={status} viewer="consultant" reaction={reaction} large />
        </View>

        {expired ? (
          <Banner tone="neutral">
            This request expired before {c.clinic_name ?? 'the clinic'} chose a specialist. Thanks for your interest —
            more cases near you are on the way.
          </Banner>
        ) : filled ? (
          <Banner tone="neutral">
            Position filled. {c.clinic_name ?? 'The clinic'} went with another specialist for this case. Thanks for
            your interest — more cases near you are on the way.
          </Banner>
        ) : interested ? (
          <Banner tone="primary">
            Interest sent. {c.clinic_name ?? 'The clinic'} is reviewing interested specialists and will choose one.
            We&apos;ll let you know either way.
          </Banner>
        ) : reaction === 'selected' && c.status === 'accepted' ? (
          <Banner tone="success">You&apos;ve been selected for this case.</Banner>
        ) : openPending ? (
          <Banner tone="primary">
            Open request — not specific to you. Several {c.specialty.toLowerCase()}s near{' '}
            {c.clinic_city ?? 'this clinic'} can show interest; the clinic will choose one.
          </Banner>
        ) : null}

        {/* Clinic address matters for on-site visits and once you've taken the case. */}
        <ScheduleCard c={c} viewer="consultant" onChanged={onRefresh} onPropose={() => setSheet(true)} />
        <LogisticsCard c={c} showLocation={c.mode === 'onsite' || c.status === 'accepted'} />
        <CaseDescription text={c.description} />
        {closed ? null : <AttachmentsSection c={c} />}
        <FormError message={error} />
      </ScrollView>

      {closed ? null : interested ? (
        <Footer>
          <ActionButton label="Withdraw Interest" kind="withdraw" variant="outline" busy={busy} onPress={press} />
        </Footer>
      ) : openPending ? (
        <Footer>
          <ActionButton label="Not Interested" kind="not-interested" variant="danger" busy={busy} onPress={press} />
          <ActionButton label="I'm Interested" kind="interested" variant="primary" busy={busy} onPress={press} />
        </Footer>
      ) : directPending ? (
        <Footer>
          <ActionButton label="Decline" kind="decline" variant="danger" busy={busy} onPress={press} />
          <ActionButton label="Accept Case" kind="accept" variant="primary" busy={busy} onPress={press} />
        </Footer>
      ) : c.status === 'accepted' && c.consultant_id ? (
        <Footer>
          <Button
            label="Reschedule"
            variant="outline"
            size="md"
            className="flex-1"
            disabled={busy != null}
            onPress={() => setSheet(true)}
          />
          <ActionButton label="Mark as Completed" kind="complete" variant="primary" busy={busy} onPress={press} />
        </Footer>
      ) : null}

      <ConfirmSheet
        visible={confirm === 'decline'}
        title="Decline this case?"
        message={`${c.clinic_name ?? 'The clinic'} will be told you can’t take it. You can’t undo this.`}
        confirmLabel="Decline Case"
        dismissLabel="Keep Case"
        error={error}
        onConfirm={() => act('decline')}
        onClose={() => setConfirm(null)}
      />
      <ConfirmSheet
        visible={confirm === 'complete'}
        title="Mark as completed?"
        message={`This closes the case for you and ${c.clinic_name ?? 'the clinic'}. You can’t undo this.`}
        confirmLabel="Mark Completed"
        dismissLabel="Not Yet"
        tone="primary"
        error={error}
        onConfirm={() => act('complete')}
        onClose={() => setConfirm(null)}
      />
      <TimeSheet
        visible={sheet}
        title={c.schedule_confirmed_at ? 'Request Reschedule' : 'Propose Another Time'}
        submitLabel="Send to Clinic"
        withNote
        onClose={() => setSheet(false)}
        onSubmit={async ({ time, note }) => {
          if (!supabase) return;
          await requestReschedule(supabase, c.id, time, note);
          onRefresh();
        }}
      />
    </>
  );
}

const BANNER = {
  primary: ['bg-light-primary-soft', 'text-light-on-primary-soft'],
  success: ['bg-success-container', 'text-on-success-container'],
  neutral: ['bg-light-surface-container', 'text-light-on-surface-variant'],
} as const;

function Banner({ tone, children }: { tone: keyof typeof BANNER; children: React.ReactNode }) {
  const [bg, fg] = BANNER[tone];
  return (
    <View className={`rounded-lg p-gutter-md ${bg}`}>
      <Text className={`font-body text-body-sm ${fg}`}>{children}</Text>
    </View>
  );
}

function Footer({ children }: { children: React.ReactNode }) {
  return (
    <View className="flex-row gap-gutter-md border-t border-light-outline-variant/60 bg-light-surface-container-lowest px-page-margin py-gutter-md">
      {children}
    </View>
  );
}

function ActionButton({
  label,
  kind,
  variant,
  busy,
  onPress,
}: {
  label: string;
  kind: Action;
  variant: 'primary' | 'danger' | 'outline';
  busy: Action | null;
  onPress: (kind: Action) => unknown;
}) {
  return (
    <Button
      label={label}
      variant={variant}
      size="md"
      className="flex-1"
      disabled={busy != null && busy !== kind}
      onPress={() => onPress(kind)}
    />
  );
}
