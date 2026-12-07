import { zodResolver } from '@hookform/resolvers/zod';
import { BIO_MAX_LENGTH, aboutSchema, aboutToValue, type AboutInput, type DentalConnectClient } from '@dc/shared';
import { router } from 'expo-router';
import React from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { Text } from 'react-native';
import { useAsyncValue } from '@/components/home';
import { TextField } from '@/components/ui';
import { supabase } from '@/lib/supabase';
import { useSaveAction } from './hooks';
import { SectionFormScreen } from './section-form-screen';

export interface AboutEditorProps {
  title: string;
  intro: string;
  placeholder: string;
  load: (client: DentalConnectClient) => Promise<string | null>;
  save: (client: DentalConnectClient, text: string | null) => Promise<void>;
}

/** Free-text "About" section shared by consultants (bio) and clinics (about). */
export function AboutEditor(props: AboutEditorProps) {
  const { value, isLoading } = useAsyncValue(() => (supabase ? props.load(supabase) : Promise.resolve(null)));
  if (isLoading) return <SectionFormScreen title={props.title} isLoading>{null}</SectionFormScreen>;
  return <AboutForm {...props} initial={value ?? ''} />;
}

function AboutForm({ title, intro, placeholder, save, initial }: AboutEditorProps & { initial: string }) {
  const { saving, error, run } = useSaveAction();
  const { control, handleSubmit, formState: { errors } } = useForm<AboutInput>({
    resolver: zodResolver(aboutSchema),
    mode: 'onChange',
    defaultValues: { about: initial },
  });
  const length = useWatch({ control, name: 'about' })?.length ?? 0;

  const onSave = handleSubmit(async (values) => {
    const ok = await run(() => save(supabase!, aboutToValue(values)));
    if (ok) router.back();
  });

  return (
    <SectionFormScreen title={title} intro={intro} error={error} saving={saving} onSave={() => void onSave()}>
      <Controller
        control={control}
        name="about"
        render={({ field: { onChange, onBlur, value } }) => (
          <TextField
            label={title}
            value={value}
            onChangeText={onChange}
            onBlur={onBlur}
            error={errors.about?.message}
            placeholder={placeholder}
            multiline
            numberOfLines={6}
            textAlignVertical="top"
            style={{ minHeight: 140 }}
          />
        )}
      />
      <Text className="self-end font-body text-body-sm text-light-on-surface-variant">
        {length}/{BIO_MAX_LENGTH}
      </Text>
    </SectionFormScreen>
  );
}
