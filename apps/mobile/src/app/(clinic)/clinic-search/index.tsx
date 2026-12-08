import {
  CONSULTANT_SPECIALTY_OPTIONS,
  CONSULTANT_TRAVEL_RADIUS_OPTIONS,
  getMyClinicSummary,
  searchConsultants,
  type ConsultantSearchResult,
} from '@dc/shared';
import { MagnifierIcon } from '@solar-icons/react-native/linear/magnifier';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, ScrollView, Text, TextInput, View } from 'react-native';
import { useAsyncValue } from '@/components/home';
import { ConsultantCard, FilterChip } from '@/components/discovery';
import { ContextualHeader } from '@/components/profile';
import { FormError, ScreenContainer } from '@/components/ui';
import { toErrorMessage } from '@/lib/error-message';
import { supabase } from '@/lib/supabase';

const ALL_SPECIALTIES = 'All specialties';
const DEFAULT_RADIUS = '35';

/** Re-mount when Home opens search with a different specialty shortcut. */
export default function FindConsultantRoute() {
  const { specialty } = useLocalSearchParams<{ specialty?: string }>();
  return <FindConsultantScreen key={specialty ?? 'all'} initialSpecialty={specialty ?? null} />;
}

type ResultState = { key: string; rows: ConsultantSearchResult[]; error: string | null };

/** Stitch "Search & Filter Consultants". */
function FindConsultantScreen({ initialSpecialty }: { initialSpecialty: string | null }) {
  const [query, setQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [specialty, setSpecialty] = useState<string | null>(initialSpecialty);
  const [radius, setRadius] = useState<string>(DEFAULT_RADIUS);
  const [availableOnly, setAvailableOnly] = useState(false);
  const [focusTick, setFocusTick] = useState(0);
  const [result, setResult] = useState<ResultState | null>(null);

  const { value: clinic } = useAsyncValue(() =>
    supabase ? getMyClinicSummary(supabase) : Promise.resolve(null),
  );

  // Re-query when returning from a profile (saved state may have changed);
  // skip the initial focus, which the first query already covers.
  const focusedOnce = useRef(false);
  useFocusEffect(
    useCallback(() => {
      if (focusedOnce.current) setFocusTick((t) => t + 1);
      focusedOnce.current = true;
    }, []),
  );

  useEffect(() => {
    const t = setTimeout(() => setDebouncedQuery(query), 300);
    return () => clearTimeout(t);
  }, [query]);

  const key = JSON.stringify([debouncedQuery, specialty, radius, availableOnly, focusTick]);
  useEffect(() => {
    if (!supabase) return;
    let alive = true;
    searchConsultants(supabase, {
      query: debouncedQuery,
      specialty,
      radiusKm: Number(radius),
      availableOnly,
    })
      .then((rows) => alive && setResult({ key, rows, error: null }))
      .catch((e) => alive && setResult({ key, rows: [], error: toErrorMessage(e, 'Could not search specialists.') }));
    return () => {
      alive = false;
    };
  }, [key, debouncedQuery, specialty, radius, availableOnly]);

  // Spinner only on first load; later re-queries keep showing the previous results.
  const loading = !result;
  const rows = result?.rows ?? [];
  const count = rows.length;

  return (
    <ScreenContainer edges={['top']}>
      <ContextualHeader
        title="Find a Consultant"
        backLabel="Back to Clinic Home"
        onBack={() => router.navigate('/clinic-dashboard')}
      />
      <View className="gap-gutter-md px-page-margin pt-gutter-lg">
        {/* Search input */}
        <View className="flex-row items-center rounded-full border border-light-outline-variant bg-light-surface-container-lowest pl-3.5">
          <MagnifierIcon size={20} color="#3F4941" />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Search by name or specialty"
            placeholderTextColor="rgba(63, 73, 65, 0.7)"
            accessibilityLabel="Search specialists"
            returnKeyType="search"
            autoCorrect={false}
            className="flex-1 py-gutter-md pl-2 pr-gutter-lg font-body text-body-md text-light-on-surface"
          />
        </View>

        {/* Filter chips */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerClassName="gap-gutter-sm pb-1">
          <FilterChip
            label={specialty ?? 'Specialty'}
            active={!!specialty}
            sheetTitle="Specialty"
            options={[ALL_SPECIALTIES, ...CONSULTANT_SPECIALTY_OPTIONS]}
            value={specialty ?? ALL_SPECIALTIES}
            onSelect={(v) => setSpecialty(v === ALL_SPECIALTIES ? null : v)}
          />
          <FilterChip
            label={`${clinic?.city ?? 'Near me'} · ${radius} km`}
            sheetTitle="Distance from your clinic"
            options={CONSULTANT_TRAVEL_RADIUS_OPTIONS}
            value={radius}
            getOptionLabel={(o) => `Within ${o} km`}
            onSelect={setRadius}
          />
          <FilterChip label="Available now" active={availableOnly} onPress={() => setAvailableOnly((v) => !v)} />
        </ScrollView>
      </View>

      {loading ? (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator color="#006A3B" />
        </View>
      ) : (
        <FlatList
          data={rows}
          // Include saved state so a card re-syncs after (un)saving on the profile screen.
          keyExtractor={(c) => `${c.id}:${c.is_saved}`}
          className="flex-1"
          contentContainerClassName="gap-gutter-md px-page-margin pb-section pt-gutter-lg"
          keyboardShouldPersistTaps="handled"
          ListHeaderComponent={
            <View className="gap-gutter-md">
              <FormError message={result?.error ?? null} />
              <View className="flex-row items-center justify-between">
                <Text className="font-label text-label-md text-light-on-surface-variant">
                  {count} {count === 1 ? 'Consultant' : 'Consultants'} Found
                </Text>
                <Text className="font-label text-label-sm text-light-primary">Sorted by Nearest</Text>
              </View>
            </View>
          }
          ListEmptyComponent={
            result?.error ? undefined : (
              <View className="items-center gap-gutter-xs rounded-lg border border-dashed border-light-outline-variant bg-light-surface-container-lowest p-gutter-xl">
                <Text className="font-title text-title-md text-light-on-surface">No specialists found</Text>
                <Text className="text-center font-body text-body-sm text-light-on-surface-variant">
                  Try another specialty, a wider distance, or turn off “Available now”.
                </Text>
              </View>
            )
          }
          renderItem={({ item }) => (
            <ConsultantCard
              consultant={item}
              onPress={() => router.push({ pathname: '/clinic-search/[id]', params: { id: item.id } })}
            />
          )}
        />
      )}
    </ScreenContainer>
  );
}
