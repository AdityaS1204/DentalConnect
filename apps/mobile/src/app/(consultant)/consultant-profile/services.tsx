import { zodResolver } from '@hookform/resolvers/zod';
import {
  CONSULTANT_SERVICE_OPTIONS,
  CONSULTANT_SPECIALTY_OPTIONS,
  CONSULTATION_MODE_OPTIONS,
  consultantServicesSchema,
  consultantServicesToPatch,
  getMyConsultantProfile,
  updateMyConsultantProfile,
  type ConsultantProfileRow,
  type ConsultantServices,
} from '@dc/shared';
import { router } from 'expo-router';
import React from 'react';
import { Controller, useForm } from 'react-hook-form';
import { useAsyncValue } from '@/components/home';
import { SectionFormScreen, useSaveAction } from '@/components/profile';
import { ChipGroup, SelectField } from '@/components/ui';
import { supabase } from '@/lib/supabase';

const TITLE = 'Specializations & Services';

export default function ServicesScreen() {
  const { value, isLoading } = useAsyncValue(() =>
    supabase ? getMyConsultantProfile(supabase) : Promise.resolve(null),
  );
  if (isLoading) return <SectionFormScreen title={TITLE} isLoading>{null}</SectionFormScreen>;
  return <ServicesForm row={value} />;
}

function ServicesForm({ row }: { row: ConsultantProfileRow | null }) {
  const { saving, error, run } = useSaveAction();
  const { control, handleSubmit, formState: { errors } } = useForm<ConsultantServices>({
    resolver: zodResolver(consultantServicesSchema),
    mode: 'onTouched',
    defaultValues: {
      specialty: (row?.specialty as ConsultantServices['specialty']) ?? undefined,
      consultationModes: (row?.consultation_modes ?? []) as ConsultantServices['consultationModes'],
      services: (row?.services ?? []).filter((s): s is ConsultantServices['services'][number] =>
        (CONSULTANT_SERVICE_OPTIONS as readonly string[]).includes(s),
      ),
    },
  });

  const onSave = handleSubmit(async (values) => {
    const ok = await run(() => updateMyConsultantProfile(supabase!, consultantServicesToPatch(values)));
    if (ok) router.back();
  });

  return (
    <SectionFormScreen
      title={TITLE}
      intro="Help clinics find you for the right cases."
      error={error}
      saving={saving}
      onSave={() => void onSave()}>
      <Controller
        control={control}
        name="specialty"
        render={({ field: { onChange, value } }) => (
          <SelectField label="Primary specialty" required value={value} options={CONSULTANT_SPECIALTY_OPTIONS}
            onValueChange={onChange} error={errors.specialty?.message} placeholder="Select specialty" />
        )}
      />
      <Controller
        control={control}
        name="consultationModes"
        render={({ field: { onChange, value } }) => (
          <ChipGroup label="Modes offered" options={CONSULTATION_MODE_OPTIONS} value={value ?? []}
            onChange={onChange} error={errors.consultationModes?.message} />
        )}
      />
      <Controller
        control={control}
        name="services"
        render={({ field: { onChange, value } }) => (
          <ChipGroup label="Procedures & services" options={CONSULTANT_SERVICE_OPTIONS} value={value ?? []}
            onChange={onChange} error={errors.services?.message} />
        )}
      />
    </SectionFormScreen>
  );
}
