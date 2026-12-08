import { assignConsultant, listRequestReactions, type ConsultationView, type RequestReaction } from '@dc/shared';
import { VerifiedCheckIcon } from '@solar-icons/react-native/bold/verified-check';
import { router } from 'expo-router';
import React, { useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { consultantMeta, ModeChips } from '@/components/discovery';
import { Avatar } from '@/components/profile';
import { FormError } from '@/components/ui';
import { toErrorMessage } from '@/lib/error-message';
import { supabase } from '@/lib/supabase';
import { useLiveValue } from './use-live-value';

/**
 * PRD §6.6 "Interested Consultants" on the clinic's open request. Updates live
 * as specialists react or withdraw. Selecting asks for a second tap, then
 * assigns atomically on the server.
 */
export function InterestedSpecialists({ c, onAssigned }: { c: ConsultationView; onAssigned: () => void }) {
  const { value, isLoading, error, reload } = useLiveValue(
    () => (supabase ? listRequestReactions(supabase, c.id) : Promise.resolve([] as RequestReaction[])),
    { pollMs: 120_000, realtime: c.id, errorMessage: 'Could not load interested specialists.' },
  );
  const [confirming, setConfirming] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const rows = (value ?? []).filter((r) => r.reaction_status === 'interested');

  const select = async (consultantId: string) => {
    if (!supabase) return;
    setBusy(true);
    setActionError(null);
    try {
      await assignConsultant(supabase, c.id, consultantId);
      setConfirming(null);
      onAssigned();
    } catch (e) {
      setActionError(toErrorMessage(e, 'Could not select this specialist.'));
      void reload();
    } finally {
      setBusy(false);
    }
  };

  return (
    <View className="gap-gutter-md">
      <Text className="font-headline text-title-md text-light-on-surface">
        Interested Specialists{rows.length ? ` (${rows.length})` : ''}
      </Text>
      <FormError message={actionError ?? error} />
      {isLoading ? (
        <ActivityIndicator color="#006A3B" />
      ) : rows.length === 0 ? (
        <View className="items-center gap-gutter-xs rounded-lg border border-dashed border-light-outline-variant bg-light-surface-container-lowest p-gutter-lg">
          <Text className="font-title text-title-sm text-light-on-surface">No one yet</Text>
          <Text className="text-center font-body text-body-sm text-light-on-surface-variant">
            We&apos;ve let verified {c.specialty.toLowerCase()}s near you know. Specialists who are interested
            appear here right away.
          </Text>
        </View>
      ) : (
        rows.map((r) => (
          <View
            key={r.id}
            className="gap-gutter-md rounded-lg border border-light-outline-variant/60 bg-light-surface-container-lowest p-gutter-lg">
            <View className="flex-row items-center gap-gutter-md">
              <Avatar uri={r.avatar_url} name={r.full_name} size={56} borderClassName="border border-light-outline-variant/40" />
              <View className="flex-1 gap-0.5">
                <View className="flex-row items-center gap-1">
                  <Text className="shrink font-headline text-title-md text-light-on-surface" numberOfLines={1}>
                    {r.full_name}
                  </Text>
                  <VerifiedCheckIcon size={16} color="#006A3B" />
                </View>
                <Text className="font-body text-body-sm text-light-on-surface-variant">{consultantMeta(r)}</Text>
                {r.qualifications ? (
                  <Text className="font-body text-body-sm text-light-on-surface-variant" numberOfLines={1}>
                    {r.qualifications}
                  </Text>
                ) : null}
              </View>
            </View>
            <ModeChips modes={r.consultation_modes} />

            {confirming === r.id ? (
              <View className="gap-gutter-xs rounded-lg bg-light-primary-soft p-gutter-md">
                <Text className="font-body text-body-sm text-light-on-primary-soft">
                  Give this case to {r.full_name}? The other specialists will be told the position is filled.
                </Text>
                <View className="flex-row gap-gutter-md">
                  <Pressable
                    onPress={() => setConfirming(null)}
                    disabled={busy}
                    accessibilityRole="button"
                    className="flex-1 items-center justify-center rounded-full border border-light-outline-variant bg-light-surface-container-lowest py-gutter-xs">
                    <Text className="font-label text-label-lg text-light-on-surface">Not yet</Text>
                  </Pressable>
                  <Pressable
                    onPress={() => void select(r.id)}
                    disabled={busy}
                    accessibilityRole="button"
                    accessibilityLabel={`Confirm ${r.full_name}`}
                    className="flex-1 items-center justify-center rounded-full bg-light-primary py-gutter-xs">
                    {busy ? (
                      <ActivityIndicator color="#FFFFFF" />
                    ) : (
                      <Text className="font-label text-label-lg text-light-on-primary">Confirm</Text>
                    )}
                  </Pressable>
                </View>
              </View>
            ) : (
              <View className="flex-row gap-gutter-md">
                <Pressable
                  onPress={() => router.push({ pathname: '/clinic-search/[id]', params: { id: r.id } })}
                  accessibilityRole="button"
                  accessibilityLabel={`View ${r.full_name}'s profile`}
                  className="flex-1 items-center justify-center rounded-full border border-light-outline-variant bg-light-surface-container-lowest py-gutter-xs">
                  <Text className="font-label text-label-lg text-light-primary">View Profile</Text>
                </Pressable>
                <Pressable
                  onPress={() => setConfirming(r.id)}
                  disabled={busy}
                  accessibilityRole="button"
                  accessibilityLabel={`Select ${r.full_name}`}
                  className="flex-1 items-center justify-center rounded-full bg-light-primary py-gutter-xs">
                  <Text className="font-label text-label-lg text-light-on-primary">Select</Text>
                </Pressable>
              </View>
            )}
          </View>
        ))
      )}
    </View>
  );
}
