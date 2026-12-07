import type { VerificationStatus } from '@dc/shared';
import { PenIcon } from '@solar-icons/react-native/bold/pen';
import { VerifiedCheckIcon } from '@solar-icons/react-native/bold/verified-check';
import React from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { Avatar } from './avatar';
import { StatusChip } from './status-chip';

export interface IdentityCardProps {
  name: string;
  avatarUrl: string | null | undefined;
  /** Green line under the name (Stitch: specialty). */
  headline?: string | null;
  /** Muted line (Stitch: qualifications). */
  detail?: string | null;
  status: VerificationStatus;
  onChangePhoto: () => void;
  uploading?: boolean;
}

/** Stitch "Profile Identity Card" + a pen badge on the photo to change it. */
export function IdentityCard({
  name,
  avatarUrl,
  headline,
  detail,
  status,
  onChangePhoto,
  uploading,
}: IdentityCardProps) {
  return (
    <View className="items-center gap-gutter-sm rounded-lg border border-light-outline-variant/60 bg-light-surface-container-lowest p-gutter-xl">
      <Pressable
        onPress={onChangePhoto}
        disabled={uploading}
        accessibilityRole="button"
        accessibilityLabel="Change profile photo"
        className="relative">
        <Avatar uri={avatarUrl} name={name} size={80} borderClassName="border-2 border-light-primary/20" />
        {uploading ? (
          <View className="absolute inset-0 items-center justify-center rounded-full bg-light-on-surface/40">
            <ActivityIndicator color="#FFFFFF" />
          </View>
        ) : null}
        <View className="absolute -bottom-0.5 -right-0.5 h-7 w-7 items-center justify-center rounded-full border-2 border-light-surface-container-lowest bg-light-primary">
          <PenIcon size={13} color="#FFFFFF" />
        </View>
      </Pressable>

      <View className="mt-gutter-xs flex-row items-center gap-1.5">
        <Text className="text-center font-headline text-headline-md text-light-on-surface">{name}</Text>
        {status === 'verified' ? (
          <View accessibilityLabel="Verified">
            <VerifiedCheckIcon size={18} color="#006A3B" />
          </View>
        ) : null}
      </View>
      {headline ? (
        <Text className="text-center font-title text-title-sm text-light-primary">{headline}</Text>
      ) : null}
      {detail ? (
        <Text className="text-center font-body text-body-sm text-light-on-surface-variant">{detail}</Text>
      ) : null}
      <View className="mt-gutter-xs">
        <StatusChip status={status} withIcon />
      </View>
    </View>
  );
}
