import {
  confirmSchedule,
  consultationTime,
  formatDateTime,
  respondToReschedule,
  scheduleState,
  withdrawReschedule,
  type ConsultationView,
} from '@dc/shared';
import { CalendarIcon } from '@solar-icons/react-native/linear/calendar';
import React, { useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { FormError } from '@/components/ui';
import { toErrorMessage } from '@/lib/error-message';
import { supabase } from '@/lib/supabase';

type Busy = 'confirm' | 'accept' | 'decline' | 'withdraw' | null;

const CHIP = {
  awaiting_confirmation: ['Awaiting confirmation', 'bg-warning-container', 'text-on-warning-container'],
  confirmed: ['Confirmed', 'bg-success-container', 'text-on-success-container'],
  reschedule_requested: ['Reschedule requested', 'bg-light-primary-soft', 'text-light-on-primary-soft'],
} as const;

/**
 * Agreed time of an accepted consultation (PRD §8.3 Confirm Scheduling /
 * Reschedule Request). The specialist confirms the clinic's preferred time or
 * proposes another; either side can ask to move it and the other answers.
 */
export function ScheduleCard({
  c,
  viewer,
  onChanged,
  onPropose,
}: {
  c: ConsultationView;
  viewer: 'clinic' | 'consultant';
  onChanged: () => void;
  /** Opens the "new time" sheet. */
  onPropose: () => void;
}) {
  const [busy, setBusy] = useState<Busy>(null);
  const [error, setError] = useState<string | null>(null);
  const state = scheduleState(c);
  if (state === 'none') return null;

  const other = viewer === 'clinic' ? (c.consultant_name ?? 'The specialist') : (c.clinic_name ?? 'The clinic');
  const mine = c.reschedule_proposed_by === viewer;
  const [chipLabel, chipBg, chipFg] = CHIP[state];

  const run = async (kind: Exclude<Busy, null>) => {
    if (!supabase) return;
    setBusy(kind);
    setError(null);
    try {
      if (kind === 'confirm') await confirmSchedule(supabase, c.id);
      else if (kind === 'withdraw') await withdrawReschedule(supabase, c.id);
      else await respondToReschedule(supabase, c.id, kind === 'accept');
    } catch (e) {
      setError(toErrorMessage(e, 'Could not update the schedule.'));
    } finally {
      setBusy(null);
      onChanged();
    }
  };

  return (
    <View className="gap-gutter-md rounded-lg border border-light-outline-variant/60 bg-light-surface-container-lowest p-gutter-lg">
      <View className="flex-row items-center justify-between gap-gutter-sm">
        <Text className="font-headline text-title-md text-light-on-surface">Schedule</Text>
        <View className={`rounded-full px-2.5 py-0.5 ${chipBg}`}>
          <Text className={`font-label text-label-sm ${chipFg}`}>{chipLabel}</Text>
        </View>
      </View>

      <View className="flex-row items-center gap-gutter-md">
        <View className="h-9 w-9 items-center justify-center rounded-md bg-light-surface-container-low">
          <CalendarIcon size={20} color="#006A3B" />
        </View>
        <Text className="flex-1 font-title text-title-sm text-light-on-surface">
          {formatDateTime(consultationTime(c))}
        </Text>
      </View>

      {state === 'awaiting_confirmation' ? (
        <Text className="font-body text-body-sm text-light-on-surface-variant">
          {viewer === 'consultant'
            ? 'This is the clinic’s preferred time. Confirm it, or propose another time.'
            : `Waiting for ${other} to confirm this time.`}
        </Text>
      ) : null}

      {state === 'reschedule_requested' && c.reschedule_proposed_at ? (
        <View className="gap-gutter-xs rounded-md bg-light-primary-soft p-gutter-md">
          <Text className="font-label text-label-md text-light-on-primary-soft">
            {mine ? 'You asked to move it to' : `${other} asked to move it to`}
          </Text>
          <Text className="font-title text-title-sm text-light-on-primary-soft">
            {formatDateTime(new Date(c.reschedule_proposed_at))}
          </Text>
          {c.reschedule_note ? (
            <Text className="font-body text-body-sm text-light-on-primary-soft">“{c.reschedule_note}”</Text>
          ) : null}
          {mine ? (
            <Text className="font-body text-body-sm text-light-on-primary-soft">
              Waiting for {other} to answer. The current time stands until then.
            </Text>
          ) : null}
        </View>
      ) : null}

      <FormError message={error} />

      {state === 'awaiting_confirmation' && viewer === 'consultant' ? (
        <Row>
          <Btn label="Propose Another Time" variant="outline" onPress={onPropose} disabled={busy != null} />
          <Btn label="Confirm Time" variant="primary" busy={busy === 'confirm'} disabled={busy != null} onPress={() => void run('confirm')} />
        </Row>
      ) : state === 'reschedule_requested' && !mine ? (
        <Row>
          <Btn label="Decline" variant="danger" busy={busy === 'decline'} disabled={busy != null} onPress={() => void run('decline')} />
          <Btn label="Accept New Time" variant="primary" busy={busy === 'accept'} disabled={busy != null} onPress={() => void run('accept')} />
        </Row>
      ) : state === 'reschedule_requested' && mine ? (
        <Row>
          <Btn label="Withdraw Request" variant="outline" busy={busy === 'withdraw'} disabled={busy != null} onPress={() => void run('withdraw')} />
        </Row>
      ) : null}
    </View>
  );
}

function Row({ children }: { children: React.ReactNode }) {
  return <View className="flex-row gap-gutter-md">{children}</View>;
}

const VARIANT = {
  primary: ['bg-light-primary', 'text-light-on-primary', '#FFFFFF'],
  danger: ['bg-light-error-container', 'text-light-on-error-container', '#93000A'],
  outline: ['border border-light-outline-variant bg-light-surface-container-lowest', 'text-light-primary', '#006A3B'],
} as const;

function Btn({
  label,
  variant,
  busy,
  disabled,
  onPress,
}: {
  label: string;
  variant: keyof typeof VARIANT;
  busy?: boolean;
  disabled?: boolean;
  onPress: () => void;
}) {
  const [bg, fg, spinner] = VARIANT[variant];
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      className={`flex-1 items-center justify-center rounded-full px-gutter-md py-gutter-sm ${bg}`}>
      {busy ? <ActivityIndicator color={spinner} /> : <Text className={`font-label text-label-lg ${fg}`}>{label}</Text>}
    </Pressable>
  );
}
