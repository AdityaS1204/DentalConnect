import { zodResolver } from '@hookform/resolvers/zod';
import {
  CLINIC_CHAIR_OPTIONS,
  clinicDetailsSchema,
  clinicDetailsToPatch,
  getMyClinicProfile,
  updateMyClinicProfile,
  type ClinicDetails,
  type ClinicProfileRow,
} from '@dc/shared';
import { router } from 'expo-router';
import React from 'react';
import { Controller, useForm } from 'react-hook-form';
import { useAsyncValue } from '@/components/home';
import { SectionFormScreen, useSaveAction } from '@/components/profile';
import { SelectField, TextField } from '@/components/ui';
import { supabase } from '@/lib/supabase';

const TITLE = 'Clinic Details';

export default function ClinicDetailsScreen() {
  const { value, isLoading } = useAsyncValue(() =>
    supabase ? getMyClinicProfile(supabase) : Promise.resolve(null),
  );
  if (isLoading) return <SectionFormScreen title={TITLE} isLoading>{null}</SectionFormScreen>;
  return <DetailsForm row={value} />;
}

function DetailsForm({ row }: { row: ClinicProfileRow | null }) {
  const { saving, error, run } = useSaveAction();
  const chairs = row?.num_chairs ?? '';
  const { control, handleSubmit, formState: { errors } } = useForm<ClinicDetails>({
    resolver: zodResolver(clinicDetailsSchema),
    mode: 'onTouched',
    defaultValues: {
      clinicName: row?.clinic_name ?? '',
      ownerDentistName: row?.owner_dentist_name ?? '',
      numChairs: (CLINIC_CHAIR_OPTIONS as readonly string[]).includes(chairs)
        ? (chairs as ClinicDetails['numChairs'])
        : undefined,
    },
  });

  const onSave = handleSubmit(async (values) => {
    const ok = await run(() => updateMyClinicProfile(supabase!, clinicDetailsToPatch(values)));
    if (ok) router.back();
  });

  return (
    <SectionFormScreen
      title={TITLE}
      intro="How your clinic appears to specialists."
      error={error}
      saving={saving}
      onSave={() => void onSave()}>
      <Controller
        control={control}
        name="clinicName"
        render={({ field: { onChange, onBlur, value } }) => (
          <TextField label="Clinic name" required value={value} onChangeText={onChange} onBlur={onBlur}
            error={errors.clinicName?.message} placeholder="e.g. Advance Dental Clinic" />
        )}
      />
      <Controller
        control={control}
        name="ownerDentistName"
        render={({ field: { onChange, onBlur, value } }) => (
          <TextField label="Owner / primary dentist" required value={value} onChangeText={onChange} onBlur={onBlur}
            error={errors.ownerDentistName?.message} placeholder="e.g. Dr. Anjali Rao" />
        )}
      />
      <Controller
        control={control}
        name="numChairs"
        render={({ field: { onChange, value } }) => (
          <SelectField label="Number of dental chairs" value={value} options={CLINIC_CHAIR_OPTIONS}
            onValueChange={onChange} placeholder="Select" />
        )}
      />
    </SectionFormScreen>
  );
}
