import { filterClinicConsultations, listMyConsultations, type ClinicConsultationFilter } from '@dc/shared';
import { AddIcon } from '@solar-icons/react-native/linear/add';
import { ArrowLeftIcon } from '@solar-icons/react-native/linear/arrow-left';
import { router } from 'expo-router';
import React, { useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, RefreshControl, Text, View } from 'react-native';
import { ConsultationCard, StatusTabs, useLiveValue } from '@/components/consultations';
import { FormError, ScreenContainer } from '@/components/ui';
import { supabase } from '@/lib/supabase';

const TABS = [
  { value: 'all', label: 'All' },
  { value: 'pending', label: 'Pending' },
  { value: 'accepted', label: 'Accepted' },
  { value: 'completed', label: 'Completed' },
] as const satisfies readonly { value: ClinicConsultationFilter; label: string }[];

const newRequest = () => router.push('/clinic-requests/new');

/** Stitch "My Consultation Requests" (clinic). */
export default function MyConsultationsScreen() {
  const [tab, setTab] = useState<ClinicConsultationFilter>('all');
  const { value, isLoading, refreshing, error, reload } = useLiveValue(
    () => (supabase ? listMyConsultations(supabase) : Promise.resolve([])),
    { pollMs: 120_000, realtime: true, errorMessage: 'Could not load your consultations.' },
  );
  const rows = filterClinicConsultations(value ?? [], tab);

  return (
    <ScreenContainer edges={['top']}>
      <View className="flex-row items-center justify-between border-b border-light-outline-variant/40 bg-light-surface px-page-margin pb-gutter-md pt-gutter-lg">
        <View className="flex-row items-center gap-gutter-md">
          <Pressable
            onPress={() => router.navigate('/clinic-dashboard')}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel="Back to Clinic Home"
            className="h-10 w-10 items-center justify-center rounded-full border border-light-outline-variant/60 bg-light-surface-container-lowest">
            <ArrowLeftIcon size={22} color="#181D19" />
          </Pressable>
          <Text className="font-headline text-headline-md text-light-on-surface">My Consultations</Text>
        </View>
        <Pressable
          onPress={newRequest}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel="New consultation request"
          className="h-10 w-10 items-center justify-center rounded-full bg-light-primary">
          <AddIcon size={22} color="#FFFFFF" />
        </Pressable>
      </View>

      <FlatList
        data={rows}
        keyExtractor={(c) => c.id}
        className="flex-1 px-page-margin"
        contentContainerClassName="gap-gutter-md pb-section pt-gutter-lg"
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void reload()} />}
        ListHeaderComponent={
          <View className="gap-gutter-md pb-gutter-xs">
            <StatusTabs tabs={TABS} value={tab} onChange={setTab} label="Filter consultations by status" />
            <FormError message={error} />
          </View>
        }
        renderItem={({ item }) => (
          <ConsultationCard
            item={item}
            viewer="clinic"
            onPress={() => router.push({ pathname: '/clinic-requests/[id]', params: { id: item.id } })}
          />
        )}
        ListEmptyComponent={
          isLoading ? (
            <ActivityIndicator color="#006A3B" className="pt-section" />
          ) : (
            <View className="items-center gap-gutter-sm rounded-lg border border-dashed border-light-outline-variant bg-light-surface-container-lowest p-section">
              <Text className="font-title text-title-md text-light-on-surface">
                {tab === 'all' ? 'No consultations yet' : `No ${TABS.find((t) => t.value === tab)!.label.toLowerCase()} consultations`}
              </Text>
              <Text className="text-center font-body text-body-sm text-light-on-surface-variant">
                Send a case to nearby specialists, or request one from their profile.
              </Text>
              <Pressable
                onPress={newRequest}
                accessibilityRole="button"
                className="mt-gutter-xs rounded-full bg-light-primary px-gutter-xl py-gutter-sm">
                <Text className="font-label text-label-lg text-light-on-primary">New Request</Text>
              </Pressable>
            </View>
          )
        }
      />
    </ScreenContainer>
  );
}
