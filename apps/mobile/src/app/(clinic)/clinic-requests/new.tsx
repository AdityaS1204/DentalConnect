import { zodResolver } from '@hookform/resolvers/zod';
import {
  availabilityHint,
  getConsultantAvailability,
  type ConsultantAvailability,
  CONSULTATION_TREATMENTS,
  DEFAULT_EXPIRY_HOURS,
  consultationRequestSchema,
  createConsultationRequest,
  findTreatment,
  getConsultantPublic,
  getMyClinicProfile,
  treatmentLabel,
  type ConsultantPublicProfile,
  type ConsultationMode,
  type ConsultationRequestForm,
} from '@dc/shared';
import { HospitalIcon } from '@solar-icons/react-native/linear/hospital';
import { UsersGroupRoundedIcon } from '@solar-icons/react-native/linear/users-group-rounded';
import { VideocameraRecordIcon } from '@solar-icons/react-native/linear/videocamera-record';
import { router, useLocalSearchParams } from 'expo-router';
import React, { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { CaseImagesField, DateTimeField, ExpiryField, type CaseImages } from '@/components/consultations';
import { useAsyncValue } from '@/components/home';
import { ContextualHeader, Avatar } from '@/components/profile';
import { Button, DelayedSpinner, FormError, ScreenContainer, SelectField, TextField } from '@/components/ui';
import { uploadCaseImages } from '@/lib/case-images';
import { toErrorMessage } from '@/lib/error-message';
import { supabase } from '@/lib/supabase';

const MODE_OF: Record<string, ConsultationMode> = {
  'Online case consultation': 'online',
  'On-site clinic visit': 'onsite',
};

interface Prefill {
  address: string;
  consultant: ConsultantPublicProfile | null;
  /** Direct requests only; null when not loaded (the hint is optional). */
  availability: ConsultantAvailability | null;
}

/** Stitch "Consultation Request Form". `?consultantId=` makes it a direct request. */
export default function NewConsultationRoute() {
  const { consultantId } = useLocalSearchParams<{ consultantId?: string }>();
  const { value, isLoading } = useAsyncValue<Prefill>(async () => {
    if (!supabase) return { address: '', consultant: null, availability: null };
    const [clinic, consultant, availability] = await Promise.all([
      getMyClinicProfile(supabase),
      consultantId ? getConsultantPublic(supabase, consultantId) : Promise.resolve(null),
      consultantId
        ? getConsultantAvailability(supabase, consultantId).catch(() => null)
        : Promise.resolve(null),
    ]);
    const address = clinic ? [clinic.clinic_name, clinic.address, clinic.city].filter(Boolean).join(', ') : '';
    return { address, consultant, availability };
  });

  if (isLoading || !value) {
    return (
      <ScreenContainer edges={['top']}>
        <ContextualHeader title="New Consultation Request" onBack={() => router.back()} />
        <View className="flex-1 items-center justify-center">
          <DelayedSpinner />
        </View>
      </ScreenContainer>
    );
  }
  return <RequestForm prefill={value} />;
}

function RequestForm({ prefill: { address, consultant, availability } }: { prefill: Prefill }) {
  // Direct requests: only the specialist's own specialty and modes.
  const treatments = consultant?.specialty
    ? CONSULTATION_TREATMENTS.filter((t) => t.specialty === consultant.specialty)
    : CONSULTATION_TREATMENTS;
  const treatmentOptions = (treatments.length ? treatments : CONSULTATION_TREATMENTS).map((t) => t.treatment);
  const modes: ConsultationMode[] = consultant
    ? consultant.consultation_modes.map((m) => MODE_OF[m]).filter((m): m is ConsultationMode => !!m)
    : ['online', 'onsite'];
  const allowed = modes.length ? modes : (['online', 'onsite'] as ConsultationMode[]);

  const [images, setImages] = useState<CaseImages>({ photo: [], xray: [] });
  const [progress, setProgress] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  const {
    control,
    handleSubmit,
    formState: { errors },
  } = useForm<ConsultationRequestForm>({
    resolver: zodResolver(consultationRequestSchema),
    mode: 'onTouched',
    defaultValues: {
      treatment: treatmentOptions.length === 1 ? treatmentOptions[0] : undefined,
      description: '',
      mode: allowed.includes('onsite') ? 'onsite' : allowed[0],
      clinicAddress: address,
      expiresInHours: consultant ? undefined : DEFAULT_EXPIRY_HOURS,
    },
  });

  const onSubmit = handleSubmit(async (values) => {
    if (!supabase) return;
    setSending(true);
    setError(null);
    try {
      const total = images.photo.length + images.xray.length;
      const report = (done: number) => setProgress(total ? `Uploading images ${done} of ${total}…` : null);
      const photoKeys = await uploadCaseImages(images.photo, (d) => report(d));
      const xrayKeys = await uploadCaseImages(images.xray, (d) => report(images.photo.length + d));
      setProgress('Sending request…');
      const id = await createConsultationRequest(supabase, {
        specialty: findTreatment(values.treatment)!.specialty,
        treatment: values.treatment,
        description: values.description,
        preferredAt: values.preferredAt,
        mode: values.mode,
        clinicAddress: values.clinicAddress,
        consultantId: consultant?.id ?? null,
        photoKeys,
        xrayKeys,
        expiresInHours: consultant ? null : values.expiresInHours,
      });
      router.replace({ pathname: '/clinic-requests/[id]', params: { id } });
    } catch (e) {
      setError(toErrorMessage(e, 'Could not send your request. Try again.'));
    } finally {
      setSending(false);
      setProgress(null);
    }
  });

  return (
    <ScreenContainer edges={['top']}>
      <ContextualHeader title="New Consultation Request" onBack={() => router.back()} backLabel="Back" />
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} className="flex-1">
        <ScrollView
          className="flex-1 px-page-margin"
          contentContainerClassName="gap-section pb-section pt-gutter-lg"
          keyboardShouldPersistTaps="handled">
          <Recipient consultant={consultant} />

          {/* Clinical case details */}
          <View className="gap-gutter-lg rounded-lg border border-light-outline-variant/60 bg-light-surface-container-lowest p-gutter-lg">
            <Controller
              control={control}
              name="treatment"
              render={({ field: { onChange, value } }) => (
                <SelectField
                  label="Required Treatment / Specialty"
                  required
                  value={value}
                  options={treatmentOptions}
                  onValueChange={onChange}
                  getOptionLabel={(t) => treatmentLabel(findTreatment(t)!)}
                  placeholder="Select treatment or specialty"
                  error={errors.treatment?.message}
                />
              )}
            />
            <Controller
              control={control}
              name="description"
              render={({ field: { onChange, onBlur, value } }) => (
                <TextField
                  label="Patient Case Description"
                  required
                  multiline
                  numberOfLines={3}
                  value={value}
                  onChangeText={onChange}
                  onBlur={onBlur}
                  placeholder="Describe chief complaint, tooth number, and clinical findings..."
                  error={errors.description?.message}
                />
              )}
            />
          </View>

          <CaseImagesField value={images} onChange={setImages} />

          {/* Scheduling & mode */}
          <View className="gap-gutter-lg rounded-lg border border-light-outline-variant/60 bg-light-surface-container-lowest p-gutter-lg">
            <Controller
              control={control}
              name="preferredAt"
              render={({ field: { onChange, value } }) => (
                <View className="gap-gutter-xs">
                  <DateTimeField value={value} onChange={onChange} error={errors.preferredAt?.message} />
                  <AvailabilityHint consultant={consultant} availability={availability} at={value} />
                </View>
              )}
            />
            {consultant ? null : (
              <Controller
                control={control}
                name="expiresInHours"
                render={({ field: { onChange, value } }) => (
                  <ExpiryField value={value ?? DEFAULT_EXPIRY_HOURS} onChange={onChange} />
                )}
              />
            )}
            <Controller
              control={control}
              name="mode"
              render={({ field: { onChange, value } }) => (
                <View className="gap-gutter-xs">
                  <Text className="font-label text-label-md text-light-on-surface">
                    Consultation Mode<Text className="text-light-error"> *</Text>
                  </Text>
                  <View className="flex-row gap-gutter-sm">
                    <ModeButton mode="online" selected={value === 'online'} disabled={!allowed.includes('online')} onPress={onChange} />
                    <ModeButton mode="onsite" selected={value === 'onsite'} disabled={!allowed.includes('onsite')} onPress={onChange} />
                  </View>
                </View>
              )}
            />
            <Controller
              control={control}
              name="clinicAddress"
              render={({ field: { onChange, onBlur, value } }) => (
                <TextField
                  label="Clinic Address"
                  required
                  value={value}
                  onChangeText={onChange}
                  onBlur={onBlur}
                  error={errors.clinicAddress?.message}
                />
              )}
            />
          </View>
          <FormError message={error} />
        </ScrollView>
      </KeyboardAvoidingView>

      {/* Sticky submit bar */}
      <View className="gap-gutter-xs border-t border-light-outline-variant/60 bg-light-surface-container-lowest px-page-margin py-gutter-md">
        {progress ? (
          <Text className="text-center font-body text-body-sm text-light-on-surface-variant">{progress}</Text>
        ) : null}
        <Button label="Send Consultation Request" size="md" loading={sending} onPress={() => void onSubmit()} />
      </View>
    </ScreenContainer>
  );
}

/** Soft note under the date for direct requests; never blocks sending. */
function AvailabilityHint({
  consultant,
  availability,
  at,
}: {
  consultant: ConsultantPublicProfile | null;
  availability: ConsultantAvailability | null;
  at: Date | undefined;
}) {
  if (!consultant || !availability || !at) return null;
  const hint = availabilityHint(availability, at);
  if (!hint) return null;
  return (
    <Text className="font-body text-body-sm text-warning">
      {hint === 'away'
        ? `${consultant.full_name} is away that day.`
        : `Outside ${consultant.full_name}’s usual hours. They may propose another time.`}
    </Text>
  );
}

function Recipient({ consultant }: { consultant: ConsultantPublicProfile | null }) {
  if (consultant) {
    return (
      <View className="flex-row items-center gap-gutter-md rounded-lg bg-light-surface-container-low p-gutter-md">
        <Avatar uri={consultant.avatar_url} name={consultant.full_name} size={40} />
        <View className="flex-1">
          <Text className="font-body text-body-sm text-light-on-surface-variant">Sending to</Text>
          <Text className="font-title text-title-sm text-light-on-surface">
            {consultant.full_name}
            {consultant.specialty ? ` · ${consultant.specialty}` : ''}
          </Text>
        </View>
      </View>
    );
  }
  return (
    <View className="flex-row items-center gap-gutter-md rounded-lg bg-light-surface-container-low p-gutter-md">
      <View className="h-10 w-10 items-center justify-center rounded-full bg-light-primary-soft">
        <UsersGroupRoundedIcon size={22} color="#006A3B" />
      </View>
      <Text className="flex-1 font-body text-body-sm text-light-on-surface-variant">
        Sent to verified specialists near your clinic. Interested specialists appear here and you choose one.
      </Text>
    </View>
  );
}

function ModeButton({
  mode,
  selected,
  disabled,
  onPress,
}: {
  mode: ConsultationMode;
  selected: boolean;
  disabled: boolean;
  onPress: (m: ConsultationMode) => void;
}) {
  const Icon = mode === 'online' ? VideocameraRecordIcon : HospitalIcon;
  const color = selected ? '#00391D' : disabled ? '#BECABE' : '#3F4941';
  return (
    <Pressable
      onPress={() => onPress(mode)}
      disabled={disabled}
      accessibilityRole="radio"
      accessibilityState={{ selected, disabled }}
      accessibilityLabel={mode === 'online' ? 'Online' : 'On-site'}
      className={`flex-1 flex-row items-center justify-center gap-gutter-xs rounded-md border px-gutter-md py-gutter-md ${
        selected ? 'border-light-primary bg-light-primary-soft' : 'border-light-outline-variant bg-light-surface-container-lowest'
      }`}>
      <Icon size={18} color={color} />
      <Text
        className={`font-label text-label-md ${
          selected ? 'text-light-on-primary-soft' : disabled ? 'text-light-outline-variant' : 'text-light-on-surface-variant'
        }`}>
        {mode === 'online' ? 'Online' : 'On-site'}
      </Text>
    </Pressable>
  );
}
