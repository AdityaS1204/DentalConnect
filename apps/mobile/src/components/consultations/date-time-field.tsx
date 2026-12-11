import { formatDateTime, formatTime } from '@dc/shared';
import { CalendarIcon } from '@solar-icons/react-native/linear/calendar';
import React, { useState } from 'react';
import { Modal, Pressable, ScrollView, Text, View } from 'react-native';

const DAYS_AHEAD = 14;
const FIRST_HOUR = 8;
const LAST_HOUR = 20;
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const dayStart = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());

/** Selectable days (today + 13) and 30-minute slots 8 AM–8 PM, at least 30 min from now. */
export function dateOptions(now: Date): Date[] {
  return Array.from({ length: DAYS_AHEAD }, (_, i) => {
    const d = dayStart(now);
    d.setDate(d.getDate() + i);
    return d;
  }).filter((d) => slotOptions(d, now).length > 0);
}

export function slotOptions(day: Date, now: Date): Date[] {
  const out: Date[] = [];
  for (let h = FIRST_HOUR; h <= LAST_HOUR; h++) {
    for (const m of [0, 30]) {
      if (h === LAST_HOUR && m === 30) continue;
      const t = new Date(day.getFullYear(), day.getMonth(), day.getDate(), h, m);
      if (t.getTime() >= now.getTime() + 30 * 60_000) out.push(t);
    }
  }
  return out;
}

function dayLabel(d: Date, now: Date) {
  const diff = Math.round((dayStart(d).getTime() - dayStart(now).getTime()) / 86_400_000);
  if (diff === 0) return 'Today';
  if (diff === 1) return 'Tomorrow';
  return `${WEEKDAYS[d.getDay()]} ${d.getDate()}`;
}

/** Stitch "Preferred Date & Time" input + bottom-sheet day/slot picker (no native dependency). */
export function DateTimeField({
  value,
  onChange,
  error,
  label = 'Preferred Date & Time',
}: {
  value: Date | undefined;
  onChange: (d: Date) => void;
  error?: string;
  label?: string;
}) {
  const [open, setOpen] = useState(false);
  const [now, setNow] = useState(() => new Date());
  const days = dateOptions(now);
  const [day, setDay] = useState<Date | null>(null);
  const activeDay = day ?? (value ? dayStart(value) : (days[0] ?? null));
  const slots = activeDay ? slotOptions(activeDay, now) : [];

  return (
    <View className="gap-gutter-xs">
      <Text className="font-label text-label-md text-light-on-surface">
        {label}
        <Text className="text-light-error"> *</Text>
      </Text>
      <Pressable
        onPress={() => {
          setNow(new Date());
          setDay(null);
          setOpen(true);
        }}
        accessibilityRole="button"
        accessibilityLabel="Select date and time"
        className={`flex-row items-center gap-gutter-sm rounded-md border bg-light-surface-container-lowest px-gutter-md py-gutter-md ${
          error ? 'border-light-error' : 'border-light-outline-variant'
        }`}>
        <CalendarIcon size={20} color="#3F4941" />
        <Text className={`font-body text-body-md ${value ? 'text-light-on-surface' : 'text-light-on-surface-variant/70'}`}>
          {value ? formatDateTime(value) : 'Select date and time'}
        </Text>
      </Pressable>
      {error ? <Text className="font-body text-body-sm text-light-error">{error}</Text> : null}

      <Modal visible={open} transparent animationType="slide" onRequestClose={() => setOpen(false)}>
        <Pressable className="flex-1 bg-black/40" onPress={() => setOpen(false)} />
        <View className="absolute bottom-0 left-0 right-0 max-h-[75%] gap-gutter-md rounded-t-xl border-t border-light-outline-variant bg-light-surface-container-lowest px-gutter-lg pb-8 pt-gutter-lg">
          <Text className="text-center font-title text-title-md text-light-on-surface">{label}</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerClassName="gap-gutter-sm">
            {days.map((d) => {
              const on = activeDay?.getTime() === d.getTime();
              return (
                <Pressable
                  key={d.getTime()}
                  onPress={() => setDay(d)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: on }}
                  className={`rounded-full px-gutter-lg py-gutter-sm ${on ? 'bg-light-primary' : 'bg-light-surface-container-low'}`}>
                  <Text className={`font-label text-label-md ${on ? 'text-light-on-primary' : 'text-light-on-surface-variant'}`}>
                    {dayLabel(d, now)}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
          <ScrollView contentContainerClassName="flex-row flex-wrap gap-gutter-sm pb-gutter-md">
            {slots.map((t) => {
              const on = value?.getTime() === t.getTime();
              return (
                <Pressable
                  key={t.getTime()}
                  onPress={() => {
                    onChange(t);
                    setOpen(false);
                  }}
                  accessibilityRole="button"
                  className={`w-[30%] items-center rounded-md border py-gutter-sm ${
                    on ? 'border-light-primary bg-light-primary-soft' : 'border-light-outline-variant'
                  }`}>
                  <Text className={`font-label text-label-md ${on ? 'text-light-on-primary-soft' : 'text-light-on-surface'}`}>
                    {formatTime(t)}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>
      </Modal>
    </View>
  );
}
