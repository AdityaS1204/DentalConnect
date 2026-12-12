import { AltArrowDownIcon } from '@solar-icons/react-native/linear/alt-arrow-down';
import React, { useState } from 'react';
import { Pressable, Text } from 'react-native';
import { OptionSheet } from '@/components/ui/option-sheet';

export interface FilterChipProps {
  label: string;
  /** Filled primary when a filter is applied (Stitch active chip). */
  active?: boolean;
  /** With options: opens a bottom-sheet picker. Without: a simple toggle chip. */
  options?: readonly string[];
  value?: string | null;
  onSelect?: (value: string) => void;
  getOptionLabel?: (value: string) => string;
  sheetTitle?: string;
  onPress?: () => void;
}

/** Stitch filter chip (pill) with an optional bottom-sheet option list. */
export function FilterChip({
  label,
  active,
  options,
  value,
  onSelect,
  getOptionLabel,
  sheetTitle,
  onPress,
}: FilterChipProps) {
  const [open, setOpen] = useState(false);
  const fg = active ? '#FFFFFF' : '#181D19';

  return (
    <>
      <Pressable
        onPress={options ? () => setOpen(true) : onPress}
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{ selected: !!active }}
        className={`flex-row items-center gap-1 rounded-full px-gutter-md py-gutter-sm ${
          active ? 'bg-light-primary' : 'border border-light-outline-variant bg-light-surface-container-lowest'
        }`}>
        <Text className={`font-label text-label-md ${active ? 'text-light-on-primary' : 'text-light-on-surface'}`}>
          {label}
        </Text>
        {options ? <AltArrowDownIcon size={16} color={fg} /> : null}
      </Pressable>

      {options ? (
        <OptionSheet
          visible={open}
          title={sheetTitle ?? label}
          options={options}
          value={value}
          getOptionLabel={getOptionLabel}
          onSelect={(v) => onSelect?.(v)}
          onClose={() => setOpen(false)}
        />
      ) : null}
    </>
  );
}
