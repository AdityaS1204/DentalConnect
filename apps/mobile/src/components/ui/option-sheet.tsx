import { CheckCircleIcon } from '@solar-icons/react-native/bold/check-circle';
import React from 'react';
import { FlatList, Pressable, Text } from 'react-native';
import { selectHaptic } from '@/lib/haptics';
import { Sheet } from './sheet';

export interface OptionSheetProps {
  visible: boolean;
  title: string;
  options: readonly string[];
  value?: string | null;
  getOptionLabel?: (value: string) => string;
  onSelect: (value: string) => void;
  onClose: () => void;
}

/** Bottom sheet with a single-choice option list; the current choice is ticked. */
export function OptionSheet({ visible, title, options, value, getOptionLabel, onSelect, onClose }: OptionSheetProps) {
  const display = (o: string) => (getOptionLabel ? getOptionLabel(o) : o);
  return (
    <Sheet visible={visible} onClose={onClose} title={title} className="max-h-[70%]">
      <FlatList
        data={options as string[]}
        keyExtractor={(item) => item}
        renderItem={({ item }) => {
          const on = item === value;
          return (
            <Pressable
              onPress={() => {
                selectHaptic();
                onSelect(item);
                onClose();
              }}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              className="min-h-12 flex-row items-center justify-between rounded-md px-gutter-lg py-gutter-md active:bg-light-surface-container-low">
              <Text
                className={`font-body text-body-md ${on ? 'font-label text-light-primary' : 'text-light-on-surface'}`}>
                {display(item)}
              </Text>
              {on ? <CheckCircleIcon size={20} color="#006A3B" /> : null}
            </Pressable>
          );
        }}
      />
    </Sheet>
  );
}
