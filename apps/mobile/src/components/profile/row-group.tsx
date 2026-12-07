import { AltArrowRightIcon } from '@solar-icons/react-native/linear/alt-arrow-right';
import React from 'react';
import { Pressable, Text, View } from 'react-native';

type IconComponent = React.ComponentType<{ size?: number; color?: string }>;

export interface ProfileRowItem {
  key: string;
  label: string;
  Icon: IconComponent;
  onPress: () => void;
  /** Optional trailing element before the chevron (Stitch: status chip). */
  trailing?: React.ReactNode;
  /** Destructive styling (used for Sign out). */
  danger?: boolean;
}

/** Stitch "Grouped Profile & Verification Rows": one card, hairline dividers, chevrons. */
export function RowGroup({ rows }: { rows: ProfileRowItem[] }) {
  return (
    <View className="overflow-hidden rounded-lg border border-light-outline-variant/60 bg-light-surface-container-lowest">
      {rows.map(({ key, label, Icon, onPress, trailing, danger }, i) => (
        <Pressable
          key={key}
          onPress={onPress}
          accessibilityRole="button"
          accessibilityLabel={label}
          className={`flex-row items-center justify-between p-gutter-lg active:bg-light-surface-container-low ${
            i > 0 ? 'border-t border-light-outline-variant/40' : ''
          }`}>
          <View className="flex-1 flex-row items-center gap-gutter-md">
            <Icon size={22} color={danger ? '#BA1A1A' : '#006A3B'} />
            <Text className={`font-title text-title-sm ${danger ? 'text-light-error' : 'text-light-on-surface'}`}>
              {label}
            </Text>
          </View>
          <View className="flex-row items-center gap-gutter-sm">
            {trailing}
            {danger ? null : <AltArrowRightIcon size={20} color="#3F4941" />}
          </View>
        </Pressable>
      ))}
    </View>
  );
}
