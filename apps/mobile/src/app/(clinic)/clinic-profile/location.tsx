import { zodResolver } from '@hookform/resolvers/zod';
import {
  INDIAN_STATES,
  clinicLocationSchema,
  clinicLocationToPatch,
  getMyClinicProfile,
  updateMyClinicProfile,
  type ClinicLocation,
  type ClinicProfileRow,
} from '@dc/shared';
import { router } from 'expo-router';
import React from 'react';
import { Controller, useForm } from 'react-hook-form';
import { useAsyncValue } from '@/components/home';
import { SectionFormScreen, useSaveAction } from '@/components/profile';
import { SelectField, TextField, UseCurrentLocationButton } from '@/components/ui';
import { supabase } from '@/lib/supabase';

const TITLE = 'Clinic Location';

export default function ClinicLocationScreen() {
  const { value, isLoading } = useAsyncValue(() =>
    supabase ? getMyClinicProfile(supabase) : Promise.resolve(null),
  );
  if (isLoading) return <SectionFormScreen title={TITLE} isLoading>{null}</SectionFormScreen>;
  return <LocationForm row={value} />;
}

function LocationForm({ row }: { row: ClinicProfileRow | null }) {
  const { saving, error, run } = useSaveAction();
  const { control, handleSubmit, setValue, formState: { errors } } = useForm<ClinicLocation>({
    resolver: zodResolver(clinicLocationSchema),
    mode: 'onTouched',
    defaultValues: {
      address: row?.address ?? '',
      city: row?.city ?? '',
      state: (INDIAN_STATES as readonly string[]).includes(row?.state ?? '')
        ? (row!.state as ClinicLocation['state'])
        : undefined,
      pin: row?.pin ?? '',
    },
  });

  const onSave = handleSubmit(async (values) => {
    const ok = await run(() => updateMyClinicProfile(supabase!, clinicLocationToPatch(values)));
    if (ok) router.back();
  });

  return (
    <SectionFormScreen
      title={TITLE}
      intro="Used to show specialists near you."
      error={error}
      saving={saving}
      onSave={() => void onSave()}>
      <UseCurrentLocationButton
        onResolved={(loc) => {
          if (loc.address) setValue('address', loc.address, { shouldValidate: true });
          if (loc.city) setValue('city', loc.city, { shouldValidate: true });
          if (loc.state) setValue('state', loc.state, { shouldValidate: true });
          if (loc.pin) setValue('pin', loc.pin, { shouldValidate: true });
          setValue('latitude', loc.latitude);
          setValue('longitude', loc.longitude);
        }}
      />
      <Controller
        control={control}
        name="address"
        render={({ field: { onChange, onBlur, value } }) => (
          <TextField label="Clinic address" required value={value} onChangeText={onChange} onBlur={onBlur}
            error={errors.address?.message} placeholder="Building, street, area" multiline />
        )}
      />
      <Controller
        control={control}
        name="city"
        render={({ field: { onChange, onBlur, value } }) => (
          <TextField label="City" required value={value} onChangeText={onChange} onBlur={onBlur}
            error={errors.city?.message} placeholder="City" />
        )}
      />
      <Controller
        control={control}
        name="state"
        render={({ field: { onChange, value } }) => (
          <SelectField label="State" required value={value} options={INDIAN_STATES}
            onValueChange={onChange} error={errors.state?.message} placeholder="Select state" />
        )}
      />
      <Controller
        control={control}
        name="pin"
        render={({ field: { onChange, onBlur, value } }) => (
          <TextField label="PIN code" required value={value} onChangeText={onChange} onBlur={onBlur}
            error={errors.pin?.message} keyboardType="number-pad" maxLength={6} placeholder="6-digit PIN" />
        )}
      />
    </SectionFormScreen>
  );
}
