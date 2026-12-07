import { AltArrowDownIcon } from '@solar-icons/react-native/linear/alt-arrow-down';
import React, { useState } from 'react';
import { FlatList, Modal, Pressable, Text, View } from 'react-native';

export interface SelectFieldProps {
  label: string;
  value?: string;
  placeholder?: string;
  options: readonly string[];
  onValueChange: (value: string) => void;
  error?: string;
  required?: boolean;
  /** Maps a stored option value to the text shown to the user. */
  getOptionLabel?: (value: string) => string;
}

/** Labelled dropdown backed by a bottom-sheet modal (Material 3, light). */
export function SelectField({
  label,
  value,
  placeholder = 'Select',
  options,
  onValueChange,
  error,
  required,
  getOptionLabel,
}: SelectFieldProps) {
  const [open, setOpen] = useState(false);
  const borderClass = error ? 'border-light-error' : 'border-light-outline-variant';
  const display = (opt: string) => (getOptionLabel ? getOptionLabel(opt) : opt);

  return (
    <View className="gap-gutter-xs">
      <Text className="font-label text-label-md text-light-on-surface">
        {label}
        {required ? <Text className="text-light-error"> *</Text> : null}
      </Text>

      <Pressable
        accessibilityRole="button"
        onPress={() => setOpen(true)}
        className={`flex-row items-center justify-between rounded-md border ${borderClass} bg-light-surface-container-lowest px-gutter-lg py-gutter-md active:opacity-90`}>
        <Text
          className={`font-body text-body-md ${value ? 'text-light-on-surface' : 'text-[#6F7A70]'}`}>
          {value ? display(value) : placeholder}
        </Text>
        <AltArrowDownIcon size={18} color="#3F4941" />
      </Pressable>

      {error ? <Text className="font-body text-body-sm text-light-error">{error}</Text> : null}

      <Modal
        visible={open}
        transparent
        animationType="slide"
        onRequestClose={() => setOpen(false)}>
        <Pressable className="flex-1 bg-black/40" onPress={() => setOpen(false)} />
        <View className="absolute bottom-0 left-0 right-0 max-h-[70%] rounded-t-xl border-t border-light-outline-variant bg-light-surface-container-lowest px-gutter-lg pb-8 pt-gutter-lg">
          <Text className="mb-gutter-md text-center font-title text-title-md text-light-on-surface">
            {label}
          </Text>
          <FlatList
            data={options as string[]}
            keyExtractor={(item) => item}
            renderItem={({ item }) => (
              <Pressable
                onPress={() => {
                  onValueChange(item);
                  setOpen(false);
                }}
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
    </View>
  );
}
