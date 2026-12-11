import { DEFAULT_EXPIRY_HOURS, rescheduleSchema } from '@dc/shared';
import React, { useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Modal, Platform, Pressable, Text, View } from 'react-native';
import { FormError, TextField } from '@/components/ui';
import { toErrorMessage } from '@/lib/error-message';
import { DateTimeField } from './date-time-field';
import { ExpiryField } from './expiry-field';

export type TimeSheetResult = { time: Date; note: string; expiresInHours: number };

/**
 * Bottom sheet that asks for a new time: "Reschedule" (with a note for the
 * other side) or "Publish Again" (with how long it stays open).
 */
export function TimeSheet({
  visible,
  title,
  submitLabel,
  withNote,
  withExpiry,
  onClose,
  onSubmit,
}: {
  visible: boolean;
  title: string;
  submitLabel: string;
  withNote?: boolean;
  withExpiry?: boolean;
  onClose: () => void;
  onSubmit: (r: TimeSheetResult) => Promise<void>;
}) {
  const [time, setTime] = useState<Date | undefined>();
  const [note, setNote] = useState('');
  const [hours, setHours] = useState<number>(DEFAULT_EXPIRY_HOURS);
  const [fieldError, setFieldError] = useState<{ time?: string; note?: string }>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const close = () => {
    setTime(undefined);
    setNote('');
    setHours(DEFAULT_EXPIRY_HOURS);
    setFieldError({});
    setError(null);
    onClose();
  };

  const submit = async () => {
    const parsed = rescheduleSchema.safeParse({ newTime: time, note: withNote ? note : undefined });
    if (!parsed.success) {
      const f = parsed.error.flatten().fieldErrors;
      setFieldError({ time: f.newTime?.[0], note: f.note?.[0] });
      return;
    }
    setFieldError({});
    setBusy(true);
    setError(null);
    try {
      await onSubmit({ time: parsed.data.newTime, note: parsed.data.note ?? '', expiresInHours: hours });
      close();
    } catch (e) {
      setError(toErrorMessage(e, 'Could not save. Try again.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={close}>
      <Pressable className="flex-1 bg-black/40" onPress={close} accessibilityLabel="Close" />
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View className="gap-gutter-lg rounded-t-xl border-t border-light-outline-variant bg-light-surface-container-lowest px-gutter-lg pb-8 pt-gutter-lg">
          <Text className="text-center font-headline text-title-lg text-light-on-surface">{title}</Text>
          <DateTimeField value={time} onChange={setTime} label="New Date & Time" error={fieldError.time} />
          {withExpiry ? <ExpiryField value={hours} onChange={setHours} /> : null}
          {withNote ? (
            <TextField
              label="Note (optional)"
              value={note}
              onChangeText={setNote}
              multiline
              numberOfLines={2}
              placeholder="e.g. Patient can only come after 4 PM"
              error={fieldError.note}
            />
          ) : null}
          <FormError message={error} />
          <View className="flex-row gap-gutter-md">
            <Pressable
              onPress={close}
              accessibilityRole="button"
              className="flex-1 items-center justify-center rounded-full border border-light-outline-variant px-gutter-md py-gutter-md">
              <Text className="font-label text-label-lg text-light-primary">Cancel</Text>
            </Pressable>
            <Pressable
              onPress={() => void submit()}
              disabled={busy}
              accessibilityRole="button"
              accessibilityState={{ disabled: busy, busy }}
              className="flex-1 items-center justify-center rounded-full bg-light-primary px-gutter-md py-gutter-md">
              {busy ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text className="font-label text-label-lg text-light-on-primary">{submitLabel}</Text>
              )}
            </Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
