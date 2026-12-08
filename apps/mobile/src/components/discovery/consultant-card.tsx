import type { ConsultantSearchResult } from '@dc/shared';
import { BookmarkIcon as BookmarkBold } from '@solar-icons/react-native/bold/bookmark';
import { VerifiedCheckIcon } from '@solar-icons/react-native/bold/verified-check';
import { BookmarkIcon } from '@solar-icons/react-native/linear/bookmark';
import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { Avatar } from '@/components/profile';
import { ModeChips } from './mode-chips';
import { useSavedToggle } from './use-saved-toggle';

/** "Endodontist · 3.2 km · 8 yrs exp" (city instead of distance when matched by city). */
export function consultantMeta(c: Pick<ConsultantSearchResult, 'specialty' | 'distance_km' | 'experience_years' | 'current_city'>): string {
  return [
    c.specialty,
    c.distance_km != null ? `${c.distance_km} km` : c.current_city,
    c.experience_years != null ? `${c.experience_years} yrs exp` : null,
  ]
    .filter(Boolean)
    .join(' · ');
}

export function NearbyNowBadge() {
  return (
    <View className="flex-row items-center gap-1 rounded-full bg-success-container px-2.5 py-1">
      <View className="h-1.5 w-1.5 rounded-full bg-success" />
      <Text className="font-label text-label-sm text-on-success-container">Nearby now</Text>
    </View>
  );
}

export interface ConsultantCardProps {
  consultant: ConsultantSearchResult;
  onPress: () => void;
}

/** Stitch consultant result card. Ratings are hidden until reviews exist. */
export function ConsultantCard({ consultant: c, onPress }: ConsultantCardProps) {
  const { saved, toggle } = useSavedToggle(c.id, c.is_saved);

  return (
    <View className="gap-gutter-md rounded-lg border border-light-outline-variant/60 bg-light-surface-container-lowest p-gutter-lg">
      <View className="flex-row items-start justify-between gap-gutter-md">
        <Pressable
          onPress={onPress}
          accessibilityRole="button"
          accessibilityLabel={`Open ${c.full_name}`}
          className="flex-1 flex-row items-center gap-gutter-md">
          <Avatar uri={c.avatar_url} name={c.full_name} size={56} borderClassName="border border-light-outline-variant/40" />
          <View className="flex-1 gap-0.5">
            <View className="flex-row items-center gap-1">
              <Text className="shrink font-headline text-title-md text-light-on-surface" numberOfLines={1}>
                {c.full_name}
              </Text>
              <VerifiedCheckIcon size={16} color="#006A3B" />
            </View>
            <Text className="font-body text-body-sm text-light-on-surface-variant">{consultantMeta(c)}</Text>
          </View>
        </Pressable>
        <Pressable
          onPress={() => void toggle()}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel={saved ? `Bookmarked ${c.full_name}` : `Bookmark ${c.full_name}`}
          className="p-1">
          {saved ? <BookmarkBold size={24} color="#006A3B" /> : <BookmarkIcon size={24} color="#3F4941" />}
        </Pressable>
      </View>
      <View className="flex-row items-center justify-between border-t border-light-outline-variant/40 pt-gutter-xs">
        <ModeChips modes={c.consultation_modes} />
        {c.nearby_now ? <NearbyNowBadge /> : null}
      </View>
    </View>
  );
}
