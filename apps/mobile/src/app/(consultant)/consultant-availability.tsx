import {
  addTimeOff,
  addWeeklyHours,
  CONSULTATION_MODE_OPTIONS,
  deleteWeeklyHours,
  formatRange,
  getMyAvailability,
  getMyConsultantProfile,
  removeTimeOff,
  updateMyConsultantProfile,
  updateWeeklyHours,
  WEEKDAY_SHORT,
  type WeeklyHoursRow,
} from '@dc/shared';
import { AddIcon } from '@solar-icons/react-native/linear/add';
import { CalendarIcon } from '@solar-icons/react-native/linear/calendar';
import { CloseCircleIcon } from '@solar-icons/react-native/linear/close-circle';
import { MapPointIcon } from '@solar-icons/react-native/linear/map-point';
import { PenIcon } from '@solar-icons/react-native/linear/pen';
import { TrashBinMinimalisticIcon } from '@solar-icons/react-native/linear/trash-bin-minimalistic';
import { router } from 'expo-router';
import React, { useState } from 'react';
import { Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { DayOffSheet, formatDayOff, HoursSheet, type HoursDraft } from '@/components/availability';
import { useLiveValue } from '@/components/consultations';
import { ContextualHeader } from '@/components/profile';
import {
  Button,
  flushPendingUndo,
  FormError,
  runWithUndo,
  ScreenContainer,
  showToast,
  SkeletonList,
} from '@/components/ui';
import { toErrorMessage } from '@/lib/error-message';
import { selectHaptic } from '@/lib/haptics';
import { supabase } from '@/lib/supabase';

const PRIMARY = '#006A3B';
const MUTED = '#3F4941';
const MODE_LABEL: Record<string, string> = {
  'Online case consultation': 'Online Consultation',
  'On-site clinic visit': 'On-site Visit (Clinic Visit)',
};

type Data = Awaited<ReturnType<typeof load>>;

async function load() {
  const [profile, availability] = await Promise.all([
    getMyConsultantProfile(supabase!),
    getMyAvailability(supabase!),
  ]);
  return { profile, ...availability };
}

/** Stitch "Availability Management": modes, service location, weekly hours, time off. */
export default function ConsultantAvailabilityScreen() {
  const { value, isLoading, refreshing, error, reload } = useLiveValue<Data>(
    () => (supabase ? load() : Promise.resolve({ profile: null, hours: [], timeOff: [] })),
    { errorMessage: 'Could not load your availability.' },
  );
  const [sheet, setSheet] = useState<{ open: boolean; initial?: HoursDraft }>({ open: false });
  const [dayOffOpen, setDayOffOpen] = useState(false);
  const [hidden, setHidden] = useState<string[]>([]);
  /** Shown at once while a mode change saves. */
  const [modesOverride, setModesOverride] = useState<string[] | null>(null);

  const modes = modesOverride ?? value?.profile?.consultation_modes ?? [];
  const hours = (value?.hours ?? []).filter((h) => !hidden.includes(h.id));
  const timeOff = (value?.timeOff ?? []).filter((d) => !hidden.includes(d));

  const toggleMode = async (mode: string) => {
    if (!value?.profile) return;
    const next = modes.includes(mode) ? modes.filter((m) => m !== mode) : [...modes, mode];
    if (next.length === 0) {
      showToast('Keep at least one mode');
      return;
    }
    setModesOverride(next);
    try {
      await updateMyConsultantProfile(supabase!, { consultation_modes: next });
      await reload();
    } catch (e) {
      showToast(toErrorMessage(e, 'Could not update modes.'));
    } finally {
      setModesOverride(null);
    }
  };

  const saveHours = async (weekdays: number[], start: number, end: number) => {
    // A removal still in its Undo window must reach the server first.
    await flushPendingUndo();
    if (sheet.initial) await updateWeeklyHours(supabase!, sheet.initial.id, { weekday: weekdays[0], start, end });
    else await addWeeklyHours(supabase!, weekdays, start, end);
    await reload();
  };

  const removeWithUndo = (key: string, message: string, commit: () => Promise<void>) => {
    setHidden((h) => [...h, key]);
    runWithUndo({
      message,
      commit: async () => {
        await commit();
        await reload();
        setHidden((h) => h.filter((k) => k !== key));
      },
      onUndo: () => setHidden((h) => h.filter((k) => k !== key)),
      onError: (e) => {
        setHidden((h) => h.filter((k) => k !== key));
        showToast(toErrorMessage(e, 'Could not remove. Try again.'));
      },
    });
  };

  const addDayOff = async (date: string) => {
    try {
      await flushPendingUndo();
      await addTimeOff(supabase!, date);
      await reload();
    } catch (e) {
      showToast(toErrorMessage(e, 'Could not add day off.'));
    }
  };

  const city = value?.profile?.current_city;
  const radius = value?.profile?.travel_radius_km;

  return (
    <ScreenContainer edges={['top']}>
      <ContextualHeader
        title="Manage Availability"
        onBack={() => router.navigate('/consultant-dashboard')}
        backLabel="Back to Consultant Home"
      />
      <ScrollView
        className="flex-1 px-page-margin"
        contentContainerClassName="gap-section pb-section pt-gutter-lg"
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void reload()} />}>
        <FormError message={error} />
        {isLoading && !value ? (
          <SkeletonList variant="card" count={3} />
        ) : (
          <>
            {/* Consultation Modes */}
            <View className="gap-gutter-md rounded-lg border border-light-outline-variant/60 bg-light-surface-container-lowest p-gutter-lg">
              <Text className="font-headline text-title-md text-light-on-surface">Consultation Modes</Text>
              {CONSULTATION_MODE_OPTIONS.map((mode) => (
                <CheckRow
                  key={mode}
                  label={MODE_LABEL[mode] ?? mode}
                  checked={modes.includes(mode)}
                  onPress={() => void toggleMode(mode)}
                />
              ))}
            </View>

            {/* Service Locations */}
            <View className="gap-gutter-sm">
              <Text className="font-headline text-title-md text-light-on-surface">Service Locations</Text>
              <View className="flex-row flex-wrap items-center gap-gutter-sm">
                <Pressable
                  onPress={() => router.push('/consultant-profile/locations')}
                  accessibilityRole="button"
                  accessibilityLabel={city ? `Edit service location ${city}` : 'Set service location'}
                  className={`min-h-[40px] flex-row items-center gap-gutter-xs rounded-full px-gutter-md ${
                    city ? 'bg-light-primary-soft' : 'border border-light-outline-variant bg-light-surface-container-lowest'
                  }`}>
                  <MapPointIcon size={16} color={city ? '#00391D' : PRIMARY} />
                  <Text className={`font-label text-label-md ${city ? 'text-light-on-primary-soft' : 'text-light-primary'}`}>
                    {city ? `${city}${radius ? ` (Within ${radius} km)` : ''}` : 'Set location'}
                  </Text>
                  {city ? <PenIcon size={14} color="#00391D" /> : null}
                </Pressable>
              </View>
            </View>

            {/* Weekly hours */}
            <View className="gap-gutter-md">
              <View className="gap-gutter-xs">
                <Text className="font-headline text-title-md text-light-on-surface">Available Slots</Text>
                <Text className="font-body text-body-sm text-light-on-surface-variant">
                  Repeats every week. Clinics see these on your profile.
                </Text>
              </View>
              {hours.length === 0 ? (
                <Text className="font-body text-body-md text-light-on-surface-variant">
                  No slots yet. Add the times you usually take cases.
                </Text>
              ) : (
                hours.map((h) => (
                  <SlotCard
                    key={h.id}
                    row={h}
                    onEdit={() =>
                      setSheet({
                        open: true,
                        initial: { id: h.id, weekday: h.weekday, start: h.start_minute, end: h.end_minute },
                      })
                    }
                    onDelete={() =>
                      removeWithUndo(h.id, `${WEEKDAY_SHORT[h.weekday]} slot removed`, () =>
                        deleteWeeklyHours(supabase!, h.id),
                      )
                    }
                  />
                ))
              )}
              <Button
                label="Add Time Slot"
                icon={<AddIcon size={20} color="#FFFFFF" />}
                onPress={() => setSheet({ open: true })}
              />
            </View>

            {/* Time off */}
            <View className="gap-gutter-sm">
              <View className="gap-gutter-xs">
                <Text className="font-headline text-title-md text-light-on-surface">Time Off</Text>
                <Text className="font-body text-body-sm text-light-on-surface-variant">
                  Days you are away, even if they fall in your slots.
                </Text>
              </View>
              <View className="flex-row flex-wrap items-center gap-gutter-sm">
                {timeOff.map((d) => (
                  <View
                    key={d}
                    className="min-h-[40px] flex-row items-center gap-gutter-xs rounded-full bg-light-surface-container pl-gutter-md pr-gutter-xs">
                    <Text className="font-label text-label-md text-light-on-surface">{formatDayOff(d)}</Text>
                    <Pressable
                      hitSlop={8}
                      accessibilityRole="button"
                      accessibilityLabel={`Remove day off ${formatDayOff(d)}`}
                      onPress={() =>
                        removeWithUndo(d, `${formatDayOff(d)} removed`, () => removeTimeOff(supabase!, d))
                      }
                      className="h-8 w-8 items-center justify-center">
                      <CloseCircleIcon size={18} color={MUTED} />
                    </Pressable>
                  </View>
                ))}
                <Pressable
                  onPress={() => setDayOffOpen(true)}
                  accessibilityRole="button"
                  className="min-h-[40px] flex-row items-center gap-1 rounded-full border border-light-outline-variant bg-light-surface-container-lowest px-gutter-md">
                  <AddIcon size={16} color={PRIMARY} />
                  <Text className="font-label text-label-md text-light-primary">Add day off</Text>
                </Pressable>
              </View>
            </View>
          </>
        )}
      </ScrollView>

      <HoursSheet
        visible={sheet.open}
        initial={sheet.initial}
        existing={hours}
        onClose={() => setSheet({ open: false })}
        onSave={saveHours}
      />
      <DayOffSheet
        visible={dayOffOpen}
        taken={timeOff}
        onClose={() => setDayOffOpen(false)}
        onPick={(d) => void addDayOff(d)}
      />
    </ScreenContainer>
  );
}

function CheckRow({ label, checked, onPress }: { label: string; checked: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked }}
      accessibilityLabel={label}
      onPress={() => {
        selectHaptic();
        onPress();
      }}
      className="min-h-[44px] flex-row items-center gap-gutter-md">
      <View
        className={`h-5 w-5 items-center justify-center rounded-[4px] border ${
          checked ? 'border-light-primary bg-light-primary' : 'border-light-outline-variant bg-light-surface-container-lowest'
        }`}>
        {checked ? <Text className="text-[12px] font-bold leading-[14px] text-white">✓</Text> : null}
      </View>
      <Text className="font-body text-body-md text-light-on-surface">{label}</Text>
    </Pressable>
  );
}

function SlotCard({ row, onEdit, onDelete }: { row: WeeklyHoursRow; onEdit: () => void; onDelete: () => void }) {
  const day = WEEKDAY_SHORT[row.weekday];
  return (
    <View className="flex-row items-center justify-between gap-gutter-sm rounded-lg border border-light-outline-variant/60 bg-light-surface-container-lowest p-gutter-lg">
      <View className="flex-1 flex-row items-center gap-gutter-md">
        <View className="h-9 w-9 items-center justify-center rounded-md bg-light-primary-soft">
          <CalendarIcon size={20} color={PRIMARY} />
        </View>
        <View>
          <Text className="font-title text-title-sm text-light-on-surface">Every {day}</Text>
          <Text className="font-mono text-mono-sm text-light-on-surface-variant">
            {formatRange(row.start_minute, row.end_minute)}
          </Text>
        </View>
      </View>
      <View className="flex-row items-center">
        <Pressable onPress={onEdit} accessibilityRole="button" accessibilityLabel={`Edit ${day} slot`} className="h-11 w-11 items-center justify-center">
          <PenIcon size={20} color={MUTED} />
        </Pressable>
        <Pressable onPress={onDelete} accessibilityRole="button" accessibilityLabel={`Delete ${day} slot`} className="h-11 w-11 items-center justify-center">
          <TrashBinMinimalisticIcon size={20} color={MUTED} />
        </Pressable>
      </View>
    </View>
  );
}
