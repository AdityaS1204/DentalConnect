import { zodResolver } from '@hookform/resolvers/zod';
import {
  GENDER_LABELS,
  GENDER_OPTIONS,
  consultantProfessionalSchema,
  consultantProfessionalToPatch,
  getMyConsultantProfile,
  updateMyConsultantProfile,
  updateMyProfile,
  type ConsultantProfessional,
  type ConsultantProfileRow,
} from '@dc/shared';
import { router } from 'expo-router';
import React from 'react';
import { Controller, useForm } from 'react-hook-form';
import { useAsyncValue } from '@/components/home';
import { SectionFormScreen, useSaveAction } from '@/components/profile';
import { SelectField, TextField } from '@/components/ui';
import { useSession } from '@/lib/auth-context';
import { supabase } from '@/lib/supabase';

const TITLE = 'Professional Details';

export default function ProfessionalDetailsScreen() {
  const { value, isLoading } = useAsyncValue(() =>
    supabase ? getMyConsultantProfile(supabase) : Promise.resolve(null),
  );
  if (isLoading) return <SectionFormScreen title={TITLE} isLoading>{null}</SectionFormScreen>;
  return <ProfessionalForm row={value} />;
}

function ProfessionalForm({ row }: { row: ConsultantProfileRow | null }) {
  const { profile, refreshProfile } = useSession();
  const { saving, error, run } = useSaveAction();
  const { control, handleSubmit, formState: { errors } } = useForm<ConsultantProfessional>({
    resolver: zodResolver(consultantProfessionalSchema),
    mode: 'onTouched',
    defaultValues: {
      fullName: profile?.full_name ?? '',
      qualifications: row?.qualifications ?? '',
      experienceYears: row?.experience_years != null ? String(row.experience_years) : '',
      gender: (row?.gender as ConsultantProfessional['gender']) ?? undefined,
    },
  });

  const onSave = handleSubmit(async (values) => {
    const ok = await run(async () => {
      const { fullName, patch } = consultantProfessionalToPatch(values);
      await updateMyConsultantProfile(supabase!, patch);
      if (fullName !== profile?.full_name) await updateMyProfile(supabase!, { full_name: fullName });
      await refreshProfile();
    });
    if (ok) router.back();
  });

  return (
    <SectionFormScreen
      title={TITLE}
      intro="Your identity and experience, as clinics will see them."
      error={error}
      saving={saving}
      onSave={() => void onSave()}>
      <Controller
        control={control}
        name="fullName"
        render={({ field: { onChange, onBlur, value } }) => (
          <TextField label="Full name" required value={value} onChangeText={onChange} onBlur={onBlur}
            error={errors.fullName?.message} placeholder="e.g. Dr. Rahul Mehta" />
        )}
      />
      <Controller
        control={control}
        name="qualifications"
        render={({ field: { onChange, onBlur, value } }) => (
          <TextField label="Qualifications" required value={value} onChangeText={onChange} onBlur={onBlur}
            error={errors.qualifications?.message} placeholder="e.g. BDS, MDS (Periodontics)" />
        )}
      />
      <Controller
        control={control}
        name="experienceYears"
        render={({ field: { onChange, onBlur, value } }) => (
          <TextField label="Years of experience" required value={value} onChangeText={onChange} onBlur={onBlur}
            error={errors.experienceYears?.message} keyboardType="number-pad" maxLength={2} placeholder="e.g. 8" />
        )}
      />
      <Controller
        control={control}
        name="gender"
        render={({ field: { onChange, value } }) => (
          <SelectField label="Gender" value={value} options={GENDER_OPTIONS}
            getOptionLabel={(o) => GENDER_LABELS[o as keyof typeof GENDER_LABELS] ?? o}
            onValueChange={onChange} placeholder="Select (optional)" />
        )}
      />
    </SectionFormScreen>
  );
}
