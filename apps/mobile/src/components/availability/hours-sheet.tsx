import { findOverlap, formatMinutes, WEEKDAY_SHORT, type WeeklyHoursRow } from '@dc/shared';
import React, { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { Button, FormError, Sheet } from '@/components/ui';
import { toErrorMessage } from '@/lib/error-message';
import { Chip } from './chip';

/** Monday-first day chips. */
const DAYS = [1, 2, 3, 4, 5, 6, 0];
/** 6:00 AM – 10:00 PM in 30-minute steps. */
const TIMES = Array.from({ length: (1320 - 360) / 30 + 1 }, (_, i) => 360 + i * 30);

export type HoursDraft = { id: string; weekday: number; start: number; end: number };

/**
 * Add (several days at once) or edit (one day) a weekly time slot. Checks the
 * range and same-day overlaps before saving; the server checks again.
 */
export function HoursSheet({
  visible,
  initial,
  existing,
  onClose,
  onSave,
}: {
  visible: boolean;
  initial?: HoursDraft;
  existing: WeeklyHoursRow[];
  onClose: () => void;
  onSave: (weekdays: number[], start: number, end: number) => Promise<void>;
}) {
  return (
    <Sheet visible={visible} onClose={onClose} title={initial ? 'Edit Time Slot' : 'Add Time Slot'}>
      {/* Sheet content unmounts on close, so each open starts from `initial`. */}
      <HoursForm initial={initial} existing={existing} onClose={onClose} onSave={onSave} />
    </Sheet>
  );
}

function HoursForm({
  initial,
  existing,
  onClose,
  onSave,
}: {
  initial?: HoursDraft;
  existing: WeeklyHoursRow[];
  onClose: () => void;
  onSave: (weekdays: number[], start: number, end: number) => Promise<void>;
}) {
  const [days, setDays] = useState<number[]>(initial ? [initial.weekday] : []);
  const [start, setStart] = useState(initial?.start ?? 1020);
  const [end, setEnd] = useState(initial?.end ?? 1200);
  const [error, setError] = useState<string | null>(null);

  const toggleDay = (d: number) => {
    setError(null);
    if (initial) setDays([d]);
    else setDays((cur) => (cur.includes(d) ? cur.filter((x) => x !== d) : [...cur, d]));
  };

  const save = async (): Promise<boolean> => {
    if (days.length === 0) return fail('Pick at least one day');
    if (end <= start) return fail('End must be after start');
    const clash = days.find((weekday) => findOverlap(existing, { weekday, start, end }, initial?.id));
    if (clash !== undefined) return fail(`${WEEKDAY_SHORT[clash]} already has a slot at this time`);
    try {
      await onSave(DAYS.filter((d) => days.includes(d)), start, end);
      onClose();
      return true;
    } catch (e) {
      return fail(toErrorMessage(e, 'Could not save. Try again.'));
    }
  };

  function fail(message: string) {
    setError(message);
    return false;
  }

  return (
    <View className="gap-gutter-lg">
      <Group label={initial ? 'Day' : 'Days'}>
        <View className="flex-row flex-wrap gap-gutter-sm">
          {DAYS.map((d) => (
            <Chip
              key={d}
              label={WEEKDAY_SHORT[d]}
              selected={days.includes(d)}
              onPress={() => toggleDay(d)}
            />
          ))}
        </View>
      </Group>
      <TimeRow label="Start" value={start} onChange={(m) => { setError(null); setStart(m); }} />
      <TimeRow label="End" value={end} onChange={(m) => { setError(null); setEnd(m); }} />
      <FormError message={error} />
      <View className="flex-row gap-gutter-md">
        <Button label="Cancel" variant="outline" size="md" className="flex-1" onPress={onClose} />
        <Button label="Save" size="md" className="flex-1" onPress={save} />
      </View>
    </View>
  );
}

function Group({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <View className="gap-gutter-sm">
      <Text className="font-label text-label-md text-light-on-surface">{label}</Text>
      {children}
    </View>
  );
}

function TimeRow({ label, value, onChange }: { label: string; value: number; onChange: (m: number) => void }) {
  return (
    <Group label={label}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerClassName="gap-gutter-sm">
        {TIMES.map((m) => (
          <Chip
            key={m}
            label={formatMinutes(m)}
            accessibilityLabel={`${label} ${formatMinutes(m)}`}
            selected={value === m}
            onPress={() => onChange(m)}
          />
        ))}
      </ScrollView>
    </Group>
  );
}
