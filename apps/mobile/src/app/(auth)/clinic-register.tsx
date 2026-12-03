import { zodResolver } from '@hookform/resolvers/zod';
import {
  clinicRegistrationSchema,
  INDIAN_STATES,
  signUpWithProfile,
  type ClinicRegistration,
} from '@dc/shared';
import { AltArrowLeftIcon } from '@solar-icons/react-native/linear/alt-arrow-left';
import { router } from 'expo-router';
import React, { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import {
  Button,
  FormError,
  ScreenContainer,
  SelectField,
  StepProgress,
  TextField,
} from '@/components/ui';
import { supabase } from '@/lib/supabase';

const STEP_FIELDS: (keyof ClinicRegistration)[][] = [
  ['email', 'mobile', 'password', 'confirmPassword'],
  ['clinicName', 'ownerDentistName', 'address', 'city', 'state', 'pin'],
  [],
];
const STEP_TITLES = ['Account', 'Clinic details', 'Review'];

export default function ClinicRegisterScreen() {
  const [step, setStep] = useState(0);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const {
    control,
    handleSubmit,
    trigger,
    getValues,
    formState: { errors, isSubmitting },
  } = useForm<ClinicRegistration>({
    resolver: zodResolver(clinicRegistrationSchema),
    mode: 'onTouched',
    defaultValues: {
      clinicName: '',
      ownerDentistName: '',
      email: '',
      mobile: '',
      password: '',
      confirmPassword: '',
      address: '',
      city: '',
      state: undefined,
      pin: '',
    },
  });

  const goBack = () => (step === 0 ? router.back() : setStep((s) => s - 1));

  const goNext = async () => {
    const valid = await trigger(STEP_FIELDS[step]);
    if (valid) setStep((s) => s + 1);
  };

  const onSubmit = async (values: ClinicRegistration) => {
    setSubmitError(null);
    if (!supabase) {
      setSubmitError('Supabase is not configured. Add credentials to .env.local.');
      return;
    }
    try {
      await signUpWithProfile(supabase, { role: 'clinic', ...values });
      // Root layout gating redirects to the pending-verification screen once the
      // session + profile load.
    } catch (error) {
      setSubmitError(error instanceof Error ? error.message : 'Registration failed. Try again.');
    }
  };

  return (
    <ScreenContainer>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        className="flex-1">
        <View className="flex-row items-center gap-3 px-5 py-3">
          <Pressable onPress={goBack} hitSlop={10} accessibilityRole="button">
            <AltArrowLeftIcon size={24} color="#38bdf8" />
          </Pressable>
          <Text className="text-base font-bold text-brand-text">Register Your Clinic</Text>
        </View>

        <ScrollView
          className="flex-1 px-5"
          contentContainerClassName="gap-5 pb-10"
          keyboardShouldPersistTaps="handled">
          <StepProgress step={step} total={STEP_TITLES.length} title={STEP_TITLES[step]} />
          <FormError message={submitError} />

          {step === 0 && (
            <View className="gap-4">
              <Controller
                control={control}
                name="email"
                render={({ field: { onChange, onBlur, value } }) => (
                  <TextField
                    label="Email address"
                    required
                    value={value}
                    onChangeText={onChange}
                    onBlur={onBlur}
                    error={errors.email?.message}
                    keyboardType="email-address"
                    autoCapitalize="none"
                    autoComplete="email"
                    placeholder="clinic@example.com"
                  />
                )}
              />
              <Controller
                control={control}
                name="mobile"
                render={({ field: { onChange, onBlur, value } }) => (
                  <TextField
                    label="Mobile number"
                    required
                    value={value}
                    onChangeText={onChange}
                    onBlur={onBlur}
                    error={errors.mobile?.message}
                    keyboardType="phone-pad"
                    maxLength={10}
                    placeholder="10-digit mobile"
                  />
                )}
              />
              <Controller
                control={control}
                name="password"
                render={({ field: { onChange, onBlur, value } }) => (
                  <TextField
                    label="Password"
                    required
                    value={value}
                    onChangeText={onChange}
                    onBlur={onBlur}
                    error={errors.password?.message}
                    secureTextEntry
                    autoCapitalize="none"
                    placeholder="At least 8 characters"
                  />
                )}
              />
              <Controller
                control={control}
                name="confirmPassword"
                render={({ field: { onChange, onBlur, value } }) => (
                  <TextField
                    label="Confirm password"
                    required
                    value={value}
                    onChangeText={onChange}
                    onBlur={onBlur}
                    error={errors.confirmPassword?.message}
                    secureTextEntry
                    autoCapitalize="none"
                    placeholder="Re-enter password"
                  />
                )}
              />
            </View>
          )}

          {step === 1 && (
            <View className="gap-4">
              <Controller
                control={control}
                name="clinicName"
                render={({ field: { onChange, onBlur, value } }) => (
                  <TextField
                    label="Clinic name"
                    required
                    value={value}
                    onChangeText={onChange}
                    onBlur={onBlur}
                    error={errors.clinicName?.message}
                    placeholder="e.g. Smile Dental Care"
                  />
                )}
              />
              <Controller
                control={control}
                name="ownerDentistName"
                render={({ field: { onChange, onBlur, value } }) => (
                  <TextField
                    label="Owner / primary dentist"
                    required
                    value={value}
                    onChangeText={onChange}
                    onBlur={onBlur}
                    error={errors.ownerDentistName?.message}
                    placeholder="Dr. Full Name"
                  />
                )}
              />
              <Controller
                control={control}
                name="address"
                render={({ field: { onChange, onBlur, value } }) => (
                  <TextField
                    label="Clinic address"
                    required
                    value={value}
                    onChangeText={onChange}
                    onBlur={onBlur}
                    error={errors.address?.message}
                    placeholder="Street, area"
                    multiline
                  />
                )}
              />
              <Controller
                control={control}
                name="city"
                render={({ field: { onChange, onBlur, value } }) => (
                  <TextField
                    label="City"
                    required
                    value={value}
                    onChangeText={onChange}
                    onBlur={onBlur}
                    error={errors.city?.message}
                    placeholder="City"
                  />
                )}
              />
              <Controller
                control={control}
                name="state"
                render={({ field: { onChange, value } }) => (
                  <SelectField
                    label="State"
                    required
                    value={value}
                    options={INDIAN_STATES}
                    onValueChange={onChange}
                    error={errors.state?.message}
                    placeholder="Select state"
                  />
                )}
              />
              <Controller
                control={control}
                name="pin"
                render={({ field: { onChange, onBlur, value } }) => (
                  <TextField
                    label="PIN code"
                    required
                    value={value}
                    onChangeText={onChange}
                    onBlur={onBlur}
                    error={errors.pin?.message}
                    keyboardType="number-pad"
                    maxLength={6}
                    placeholder="6-digit PIN"
                  />
                )}
              />
            </View>
          )}

          {step === 2 && (
            <View className="gap-3 rounded-2xl border border-brand-border bg-brand-surface p-4">
              <Text className="text-[15px] font-bold text-brand-text">Review</Text>
              {(
                [
                  ['Clinic', getValues('clinicName')],
                  ['Owner', getValues('ownerDentistName')],
                  ['Email', getValues('email')],
                  ['Mobile', getValues('mobile')],
                  ['Address', `${getValues('address')}, ${getValues('city')}, ${getValues('state')} ${getValues('pin')}`],
                ] as const
              ).map(([k, v]) => (
                <View key={k} className="flex-row justify-between gap-4">
                  <Text className="text-[13px] text-brand-muted">{k}</Text>
                  <Text className="flex-1 text-right text-[13px] text-brand-text">{v}</Text>
                </View>
              ))}
              <Text className="mt-1 text-xs text-brand-muted">
                Your account will be submitted for verification by our team before you can
                contact specialists.
              </Text>
            </View>
          )}

          {step < 2 ? (
            <Button label="Continue" variant="clinic" onPress={goNext} />
          ) : (
            <Button
              label="Create account"
              variant="clinic"
              loading={isSubmitting}
              onPress={() => void handleSubmit(onSubmit)()}
            />
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </ScreenContainer>
  );
}
