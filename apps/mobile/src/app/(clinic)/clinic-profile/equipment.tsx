import { zodResolver } from '@hookform/resolvers/zod';
import {
  CLINIC_EQUIPMENT_OPTIONS,
  clinicEquipmentSchema,
  getMyClinicProfile,
  updateMyClinicProfile,
  type ClinicEquipment,
  type ClinicProfileRow,
} from '@dc/shared';
import { router } from 'expo-router';
import React from 'react';
import { Controller, useForm } from 'react-hook-form';
import { useAsyncValue } from '@/components/home';
import { SectionFormScreen, useSaveAction } from '@/components/profile';
import { ChipGroup } from '@/components/ui';
import { supabase } from '@/lib/supabase';

const TITLE = 'Equipment & Facilities';

export default function ClinicEquipmentScreen() {
  const { value, isLoading } = useAsyncValue(() =>
    supabase ? getMyClinicProfile(supabase) : Promise.resolve(null),
  );
  if (isLoading) return <SectionFormScreen title={TITLE} isLoading>{null}</SectionFormScreen>;
  return <EquipmentForm row={value} />;
}

function EquipmentForm({ row }: { row: ClinicProfileRow | null }) {
  const { saving, error, run } = useSaveAction();
  const { control, handleSubmit } = useForm<ClinicEquipment>({
    resolver: zodResolver(clinicEquipmentSchema),
    defaultValues: {
      equipment: (row?.equipment ?? []).filter((e): e is ClinicEquipment['equipment'][number] =>
        (CLINIC_EQUIPMENT_OPTIONS as readonly string[]).includes(e),
      ),
    },
  });

  const onSave = handleSubmit(async (values) => {
    const ok = await run(() => updateMyClinicProfile(supabase!, { equipment: values.equipment }));
    if (ok) router.back();
  });

  return (
    <SectionFormScreen
      title={TITLE}
      intro="Specialists use this to know what they can work with on-site."
      error={error}
      saving={saving}
      onSave={() => void onSave()}>
      <Controller
        control={control}
        name="equipment"
        render={({ field: { onChange, value } }) => (
          <ChipGroup label="Available equipment" options={CLINIC_EQUIPMENT_OPTIONS} value={value ?? []}
            onChange={onChange} />
        )}
      />
    </SectionFormScreen>
  );
}
