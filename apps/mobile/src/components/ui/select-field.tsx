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
}

/** Labelled dropdown backed by a bottom-sheet modal. */
export function SelectField({
  label,
  value,
  placeholder = 'Select',
  options,
  onValueChange,
  error,
  required,
}: SelectFieldProps) {
  const [open, setOpen] = useState(false);
  const borderClass = error ? 'border-brand-danger' : 'border-brand-border';

  return (
    <View className="gap-1.5">
      <Text className="text-[13px] font-semibold text-brand-muted">
        {label}
        {required ? <Text className="text-brand-danger"> *</Text> : null}
      </Text>

      <Pressable
        accessibilityRole="button"
        onPress={() => setOpen(true)}
        className={`flex-row items-center justify-between rounded-xl border ${borderClass} bg-brand-surface px-4 py-3 active:opacity-90`}>
        <Text className={`text-[15px] ${value ? 'text-brand-text' : 'text-[#64748b]'}`}>
          {value ?? placeholder}
        </Text>
        <AltArrowDownIcon size={18} color="#94a3b8" />
      </Pressable>

      {error ? <Text className="text-xs text-brand-danger">{error}</Text> : null}

      <Modal
        visible={open}
        transparent
        animationType="slide"
        onRequestClose={() => setOpen(false)}>
        <Pressable className="flex-1 bg-black/60" onPress={() => setOpen(false)} />
        <View className="absolute bottom-0 left-0 right-0 max-h-[70%] rounded-t-3xl border-t border-brand-border bg-[#0b1220] px-4 pb-8 pt-4">
          <Text className="mb-3 text-center text-[15px] font-bold text-brand-text">{label}</Text>
          <FlatList
            data={options as string[]}
            keyExtractor={(item) => item}
            renderItem={({ item }) => (
              <Pressable
                onPress={() => {
                  onValueChange(item);
                  setOpen(false);
                }}
                className="rounded-xl px-4 py-3 active:bg-white/5">
                <Text
                  className={`text-[15px] ${
                    item === value ? 'font-semibold text-brand-primary' : 'text-brand-text'
                  }`}>
                  {item}
                </Text>
              </Pressable>
            )}
          />
        </View>
      </Modal>
    </View>
  );
}
