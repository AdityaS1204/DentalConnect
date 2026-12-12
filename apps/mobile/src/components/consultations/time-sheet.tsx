import { DEFAULT_EXPIRY_HOURS, rescheduleSchema } from '@dc/shared';
import React, { useState } from 'react';
import { View } from 'react-native';
import { Sheet } from '@/components/ui/sheet';
import { Button, FormError, TextField } from '@/components/ui';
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

  const close = () => {
    setTime(undefined);
    setNote('');
    setHours(DEFAULT_EXPIRY_HOURS);
    setFieldError({});
    setError(null);
    onClose();
  };

  /** Resolves false when the input is invalid or saving failed, so the button can show it. */
  const submit = async (): Promise<boolean> => {
    const parsed = rescheduleSchema.safeParse({ newTime: time, note: withNote ? note : undefined });
    if (!parsed.success) {
      const f = parsed.error.flatten().fieldErrors;
      setFieldError({ time: f.newTime?.[0], note: f.note?.[0] });
      return false;
    }
    setFieldError({});
    setError(null);
    try {
      await onSubmit({ time: parsed.data.newTime, note: parsed.data.note ?? '', expiresInHours: hours });
      close();
      return true;
    } catch (e) {
      setError(toErrorMessage(e, 'Could not save. Try again.'));
      return false;
    }
  };

  return (
    <Sheet visible={visible} onClose={close} title={title} keyboardAware>
      <View className="gap-gutter-lg">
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
          <Button label="Cancel" variant="outline" size="md" className="flex-1" onPress={close} />
          <Button label={submitLabel} size="md" className="flex-1" onPress={submit} />
        </View>
      </View>
    </Sheet>
  );
}
