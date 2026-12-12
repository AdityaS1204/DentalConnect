import {
  filterConsultantRequests,
  listMyConsultations,
  listMyReactions,
  listOpenRequests,
  type ConsultantRequestFilter,
} from '@dc/shared';
import { router } from 'expo-router';
import React, { useState } from 'react';
import { ActivityIndicator, FlatList, RefreshControl, Text, View } from 'react-native';
import { ConsultationCard, StatusTabs, useLiveValue } from '@/components/consultations';
import { ContextualHeader } from '@/components/profile';
import { FormError, ScreenContainer } from '@/components/ui';
import { useHiddenRequests } from '@/lib/hidden-requests';
import { supabase } from '@/lib/supabase';

/** Safety-net refresh; realtime pings drive normal updates. */
const FEED_POLL_MS = 120_000;

const EMPTY: Record<ConsultantRequestFilter, { title: string; body: string }> = {
  new: {
    title: 'No new requests',
    body: 'Requests from clinics in your service area appear here. Turn on “Available now” on Home to also see clinics near where you are.',
  },
  interested: {
    title: 'No responses yet',
    body: 'Open requests you show interest in appear here while the clinic decides.',
  },
  accepted: { title: 'No accepted cases', body: 'Cases you accept or are selected for appear here.' },
  completed: { title: 'No completed cases yet', body: 'Finished consultations appear here.' },
};

/** Stitch "Consultation Requests" (specialist): live feed of direct + open requests. */
export default function ConsultationRequestsScreen() {
  const [tab, setTab] = useState<ConsultantRequestFilter>('new');
  const { value, isLoading, refreshing, error, reload } = useLiveValue(
    async () => {
      if (!supabase) return { mine: [], open: [], reactions: [] };
      const [mine, open, reactions] = await Promise.all([
        listMyConsultations(supabase),
        listOpenRequests(supabase),
        listMyReactions(supabase),
      ]);
      return { mine, open, reactions };
    },
    { pollMs: FEED_POLL_MS, realtime: true, errorMessage: 'Could not load requests.' },
  );
  const hidden = useHiddenRequests();
  const mine = value?.mine ?? [];
  const open = (value?.open ?? []).filter((c) => !hidden.has(c.id));
  const reactions = value?.reactions ?? [];
  const newCount = filterConsultantRequests(mine, open, 'new', reactions).length;
  const interestedCount = reactions.filter((r) => r.reaction_status === 'interested').length;
  const rows = filterConsultantRequests(mine, open, tab, reactions);

  const tabs = [
    { value: 'new', label: `New (${newCount})` },
    { value: 'interested', label: interestedCount ? `Interested (${interestedCount})` : 'Interested' },
    { value: 'accepted', label: 'Accepted' },
    { value: 'completed', label: 'Completed' },
  ] as const;

  return (
    <ScreenContainer edges={['top']}>
      <ContextualHeader
        title="Consultation Requests"
        onBack={() => router.navigate('/consultant-dashboard')}
        backLabel="Back to Consultant Home"
      />
      <FlatList
        data={rows}
        keyExtractor={(c) => c.id}
        className="flex-1 px-page-margin"
        contentContainerClassName="gap-gutter-md pb-section pt-gutter-lg"
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void reload()} />}
        ListHeaderComponent={
          <View className="gap-gutter-md pb-gutter-xs">
            <StatusTabs tabs={tabs} value={tab} onChange={setTab} label="Incoming request filters" />
            <FormError message={error} />
          </View>
        }
        renderItem={({ item }) => (
          <ConsultationCard
            item={item}
            viewer="consultant"
            onPress={() => router.push({ pathname: '/consultant-requests/[id]', params: { id: item.id } })}
          />
        )}
        ListEmptyComponent={
          isLoading ? (
            <ActivityIndicator color="#006A3B" className="pt-section" />
          ) : (
            <View className="items-center gap-gutter-sm rounded-lg border border-dashed border-light-outline-variant bg-light-surface-container-lowest p-section">
              <Text className="font-title text-title-md text-light-on-surface">{EMPTY[tab].title}</Text>
              <Text className="text-center font-body text-body-sm text-light-on-surface-variant">{EMPTY[tab].body}</Text>
            </View>
          )
        }
      />
    </ScreenContainer>
  );
}
