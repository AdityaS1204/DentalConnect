import { AltArrowDownIcon } from '@solar-icons/react-native/linear/alt-arrow-down';
import React, { useState } from 'react';
import { FlatList, Modal, Pressable, Text, View } from 'react-native';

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
  const display = (o: string) => (getOptionLabel ? getOptionLabel(o) : o);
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
        <Modal visible={open} transparent animationType="slide" onRequestClose={() => setOpen(false)}>
          <Pressable className="flex-1 bg-black/40" onPress={() => setOpen(false)} />
          <View className="absolute bottom-0 left-0 right-0 max-h-[70%] rounded-t-xl border-t border-light-outline-variant bg-light-surface-container-lowest px-gutter-lg pb-8 pt-gutter-lg">
            <Text className="mb-gutter-md text-center font-title text-title-md text-light-on-surface">
              {sheetTitle ?? label}
            </Text>
            <FlatList
              data={options as string[]}
              keyExtractor={(item) => item}
              renderItem={({ item }) => (
                <Pressable
                  onPress={() => {
                    onSelect?.(item);
                    setOpen(false);
                  }}
                  accessibilityRole="button"
                  className="rounded-md px-gutter-lg py-gutter-md active:bg-light-surface-container-low">
                  <Text
                    className={`font-body text-body-md ${
                      item === value ? 'font-label text-light-primary' : 'text-light-on-surface'
                    }`}>
                    {display(item)}
                  </Text>
                </Pressable>
              )}
            />
          </View>
        </Modal>
      ) : null}
    </>
  );
}
