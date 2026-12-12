import { AltArrowDownIcon } from '@solar-icons/react-native/linear/alt-arrow-down';
import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { OptionSheet } from './option-sheet';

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

/** Labelled dropdown backed by a bottom sheet (Material 3, light). */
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

      <OptionSheet
        visible={open}
        title={label}
        options={options}
        value={value}
        getOptionLabel={getOptionLabel}
        onSelect={onValueChange}
        onClose={() => setOpen(false)}
      />
    </View>
  );
}
