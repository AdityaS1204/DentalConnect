import { zodResolver } from '@hookform/resolvers/zod';
import {
  CONSULTANT_TRAVEL_RADIUS_OPTIONS,
  consultantLocationSchema,
  consultantLocationToPatch,
  getMyConsultantProfile,
  updateMyConsultantProfile,
  type ConsultantLocation,
  type ConsultantProfileRow,
} from '@dc/shared';
import { router } from 'expo-router';
import React from 'react';
import { Controller, useForm } from 'react-hook-form';
import { useAsyncValue } from '@/components/home';
import { SectionFormScreen, useSaveAction } from '@/components/profile';
import { SelectField, TextField, UseCurrentLocationButton } from '@/components/ui';
import { supabase } from '@/lib/supabase';

const TITLE = 'Clinic / Service Locations';
const RADIUS_LABELS: Record<string, string> = { '10': 'Up to 10 km', '20': 'Up to 20 km', '35': 'Up to 35 km' };

export default function LocationsScreen() {
  const { value, isLoading } = useAsyncValue(() =>
    supabase ? getMyConsultantProfile(supabase) : Promise.resolve(null),
  );
  if (isLoading) return <SectionFormScreen title={TITLE} isLoading>{null}</SectionFormScreen>;
  return <LocationsForm row={value} />;
}

function LocationsForm({ row }: { row: ConsultantProfileRow | null }) {
  const { saving, error, run } = useSaveAction();
  const radius = row?.travel_radius_km != null ? String(row.travel_radius_km) : undefined;
  const { control, handleSubmit, setValue, formState: { errors } } = useForm<ConsultantLocation>({
    resolver: zodResolver(consultantLocationSchema),
    mode: 'onTouched',
    defaultValues: {
      currentCity: row?.current_city ?? '',
      travelRadiusKm: (CONSULTANT_TRAVEL_RADIUS_OPTIONS as readonly string[]).includes(radius ?? '')
        ? (radius as ConsultantLocation['travelRadiusKm'])
        : undefined,
    },
  });

  const onSave = handleSubmit(async (values) => {
    const ok = await run(() => updateMyConsultantProfile(supabase!, consultantLocationToPatch(values)));
    if (ok) router.back();
  });

  return (
    <SectionFormScreen
      title={TITLE}
      intro="Your base location and how far you travel for on-site visits. Tap Detect so clinics near you can find you by distance."
      error={error}
      saving={saving}
      onSave={() => void onSave()}>
      <UseCurrentLocationButton
        label="Detect my base city"
        onResolved={(loc) => {
          if (loc.city) setValue('currentCity', loc.city, { shouldValidate: true });
          // Base point for distance-based discovery.
          setValue('latitude', loc.latitude);
          setValue('longitude', loc.longitude);
        }}
      />
      <Controller
        control={control}
        name="currentCity"
        render={({ field: { onChange, onBlur, value } }) => (
          <TextField label="Base city" required value={value} onChangeText={onChange} onBlur={onBlur}
            error={errors.currentCity?.message} placeholder="City you practice in" />
        )}
      />
      <Controller
        control={control}
        name="travelRadiusKm"
        render={({ field: { onChange, value } }) => (
          <SelectField label="Travel radius for on-site visits" value={value}
            options={CONSULTANT_TRAVEL_RADIUS_OPTIONS} getOptionLabel={(o) => RADIUS_LABELS[o] ?? o}
            onValueChange={onChange} placeholder="Select radius" />
        )}
      />
    </SectionFormScreen>
  );
}
