import {
  consultationStatusChip,
  consultationTime,
  effectiveStatus,
  formatRelativeDay,
  MODE_LABEL,
  reactionChip,
  type ConsultationView,
  type MyReaction,
  type ReactionStatus,
  type StatusTone,
} from '@dc/shared';
import { AltArrowRightIcon } from '@solar-icons/react-native/linear/alt-arrow-right';
import { CheckCircleIcon } from '@solar-icons/react-native/linear/check-circle';
import { DnaIcon } from '@solar-icons/react-native/linear/dna';
import { HealthIcon } from '@solar-icons/react-native/linear/health';
import { ScissorsIcon } from '@solar-icons/react-native/linear/scissors';
import { SmileCircleIcon } from '@solar-icons/react-native/linear/smile-circle';
import { StethoscopeIcon } from '@solar-icons/react-native/linear/stethoscope';
import React from 'react';
import { Pressable, Text, View } from 'react-native';

/** Icon per specialty (same set as the Home "Browse by Specialty" shortcuts). */
export function SpecialtyIcon({ specialty, size, color }: { specialty: string | null | undefined; size: number; color: string }) {
  switch (specialty) {
    case 'Periodontist':
      return <HealthIcon size={size} color={color} />;
    case 'Oral & Maxillofacial Surgeon':
      return <ScissorsIcon size={size} color={color} />;
    case 'Prosthodontist':
      return <DnaIcon size={size} color={color} />;
    case 'Orthodontist':
      return <SmileCircleIcon size={size} color={color} />;
    default:
      return <StethoscopeIcon size={size} color={color} />;
  }
}

const TONES: Record<StatusTone, string> = {
  warning: 'bg-warning-container text-on-warning-container',
  success: 'bg-success-container text-on-success-container',
  primary: 'bg-light-primary-soft text-light-on-primary-soft',
  neutral: 'bg-light-surface-container text-light-on-surface-variant',
  error: 'bg-light-error-container text-light-on-error-container',
};

export function ConsultationStatusPill({
  status,
  viewer,
  large,
  reaction,
}: {
  status: ConsultationView['status'];
  viewer: 'clinic' | 'consultant';
  large?: boolean;
  /** My response to an open request; shown instead of the request status while it matters. */
  reaction?: ReactionStatus | null;
}) {
  // Interest on a request that has since expired reads as "Request expired".
  const r = status === 'expired' && reaction === 'interested' ? 'expired' : reaction;
  const chip =
    r && r !== 'selected' && r !== 'withdrawn' ? reactionChip(r) : consultationStatusChip(status, viewer);
  const [bg, fg] = TONES[chip.tone].split(' ');
  return (
    <View
      accessibilityRole={large ? 'text' : undefined}
      className={`shrink-0 rounded-full ${bg} ${large ? 'px-3 py-1' : 'px-2.5 py-0.5'}`}>
      <Text className={`font-label text-label-sm ${fg}`}>{chip.label}</Text>
    </View>
  );
}

/** Square specialty tile (Stitch list/detail icon). Muted when the case is done. */
export function SpecialtyTile({ specialty, size = 44, muted }: { specialty: string; size?: number; muted?: boolean }) {
  const iconSize = size >= 48 ? 26 : 22;
  return (
    <View
      style={{ width: size, height: size }}
      className={`items-center justify-center rounded-md ${muted ? 'bg-light-surface-container-low' : 'bg-light-primary-soft'}`}>
      {muted ? (
        <CheckCircleIcon size={iconSize} color="#3F4941" />
      ) : (
        <SpecialtyIcon specialty={specialty} size={iconSize} color="#006A3B" />
      )}
    </View>
  );
}

/**
 * Stitch list card for both "My Consultations" (clinic) and "Consultation
 * Requests" (specialist).
 */
export function ConsultationCard({
  item,
  viewer,
  onPress,
  now,
}: {
  item: ConsultationView;
  viewer: 'clinic' | 'consultant';
  onPress: () => void;
  now?: Date;
}) {
  const status = effectiveStatus(item, now);
  const done = status === 'completed' || status === 'cancelled' || status === 'declined' || status === 'expired';
  const subtitle =
    viewer === 'clinic'
      ? (item.consultant_name ?? (item.is_open ? `Open request · ${item.specialty}` : item.specialty))
      : (item.clinic_name ?? 'Clinic');
  const meta =
    viewer === 'clinic'
      ? `${formatRelativeDay(consultationTime(item), now)} · ${MODE_LABEL[item.mode]}`
      : `Received: ${formatRelativeDay(new Date(item.created_at), now)}`;

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`Open ${item.treatment}`}
      className="flex-row items-center justify-between gap-gutter-md rounded-lg border border-light-outline-variant/60 bg-light-surface-container-lowest p-gutter-lg">
      <View className="min-w-0 flex-1 flex-row items-center gap-gutter-md">
        <SpecialtyTile specialty={item.specialty} muted={done} />
        <View className="min-w-0 flex-1 gap-0.5">
          <View className="flex-row items-center justify-between gap-gutter-xs">
            <Text className="shrink font-headline text-title-md text-light-on-surface" numberOfLines={1}>
              {item.treatment}
            </Text>
            <ConsultationStatusPill
              status={status}
              viewer={viewer}
              reaction={(item as Partial<MyReaction>).reaction_status}
            />
          </View>
          <Text className="font-body text-body-sm text-light-on-surface-variant" numberOfLines={1}>
            {subtitle}
          </Text>
          <Text className="font-mono text-mono-sm text-light-on-surface-variant">{meta}</Text>
        </View>
      </View>
      <AltArrowRightIcon size={20} color="#3F4941" />
    </Pressable>
  );
}

/** Stitch status filter pills (role="tablist"). */
export function StatusTabs<T extends string>({
  tabs,
  value,
  onChange,
  label,
}: {
  tabs: readonly { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
  label: string;
}) {
  return (
    <View accessibilityRole="tablist" accessibilityLabel={label} className="flex-row items-center gap-gutter-sm">
      {tabs.map((t) => {
        const on = t.value === value;
        return (
          <Pressable
            key={t.value}
            onPress={() => onChange(t.value)}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            className={`rounded-full px-gutter-lg py-gutter-sm ${on ? 'bg-light-primary' : 'bg-light-surface-container-low'}`}>
            <Text className={`font-label text-label-md ${on ? 'text-light-on-primary' : 'text-light-on-surface-variant'}`}>
              {t.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
