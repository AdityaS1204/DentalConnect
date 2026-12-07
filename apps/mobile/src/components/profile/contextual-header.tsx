import { ArrowLeftIcon } from '@solar-icons/react-native/linear/arrow-left';
import React from 'react';
import { Pressable, Text, View } from 'react-native';

export interface ContextualHeaderProps {
  title: string;
  onBack: () => void;
  backLabel?: string;
  /** Optional trailing icon button (Stitch: "Edit profile"). */
  action?: { icon: React.ReactNode; label: string; onPress: () => void };
}

/** Stitch "Contextual Header": round back button + title, optional round action. */
export function ContextualHeader({ title, onBack, backLabel = 'Back', action }: ContextualHeaderProps) {
  return (
    <View className="flex-row items-center justify-between border-b border-light-outline-variant/40 bg-light-surface px-page-margin pb-gutter-md pt-gutter-lg">
      <View className="flex-1 flex-row items-center gap-gutter-md">
        <Pressable
          onPress={onBack}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel={backLabel}
          className="h-10 w-10 items-center justify-center rounded-full border border-light-outline-variant/60 bg-light-surface-container-lowest">
          <ArrowLeftIcon size={22} color="#181D19" />
        </Pressable>
        <Text className="shrink font-headline text-headline-md text-light-on-surface" numberOfLines={1}>
          {title}
        </Text>
      </View>
      {action ? (
        <Pressable
          onPress={action.onPress}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel={action.label}
          className="h-10 w-10 items-center justify-center rounded-full border border-light-outline-variant/60 bg-light-surface-container-lowest">
          {action.icon}
        </Pressable>
      ) : null}
    </View>
  );
}
