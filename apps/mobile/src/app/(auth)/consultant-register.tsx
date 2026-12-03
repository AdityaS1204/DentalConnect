import { zodResolver } from '@hookform/resolvers/zod';
import {
  consultantRegistrationSchema,
  signUpWithProfile,
  type ConsultantRegistration,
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

const STEP_FIELDS: (keyof ConsultantRegistration)[][] = [
  ['email', 'mobile', 'password', 'confirmPassword'],
  ['fullName', 'currentCity', 'dob', 'gender'],
  [],
];
const STEP_TITLES = ['Account', 'About you', 'Review'];
const GENDER_OPTIONS = ['male', 'female', 'other', 'prefer_not_to_say'] as const;

export default function ConsultantRegisterScreen() {
  const [step, setStep] = useState(0);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const {
    control,
    handleSubmit,
    trigger,
    getValues,
    formState: { errors, isSubmitting },
  } = useForm<ConsultantRegistration>({
    resolver: zodResolver(consultantRegistrationSchema),
    mode: 'onTouched',
    defaultValues: {
      fullName: '',
      email: '',
      mobile: '',
      password: '',
      confirmPassword: '',
      dob: '',
      gender: undefined,
      currentCity: '',
    },
  });

  const goBack = () => (step === 0 ? router.back() : setStep((s) => s - 1));

  const goNext = async () => {
    const valid = await trigger(STEP_FIELDS[step]);
    if (valid) setStep((s) => s + 1);
  };

  const onSubmit = async (values: ConsultantRegistration) => {
    setSubmitError(null);
    if (!supabase) {
      setSubmitError('Supabase is not configured. Add credentials to .env.local.');
      return;
    }
    try {
      await signUpWithProfile(supabase, { role: 'consultant', ...values });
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
            <AltArrowLeftIcon size={24} color="#34d399" />
          </Pressable>
          <Text className="text-base font-bold text-brand-text">Register as Consultant</Text>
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
                    placeholder="you@example.com"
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
                name="fullName"
                render={({ field: { onChange, onBlur, value } }) => (
                  <TextField
                    label="Full name"
                    required
                    value={value}
                    onChangeText={onChange}
                    onBlur={onBlur}
                    error={errors.fullName?.message}
                    placeholder="Dr. Full Name"
                  />
                )}
              />
              <Controller
                control={control}
                name="currentCity"
                render={({ field: { onChange, onBlur, value } }) => (
                  <TextField
                    label="Current city"
                    required
                    value={value}
                    onChangeText={onChange}
                    onBlur={onBlur}
                    error={errors.currentCity?.message}
                    placeholder="City you practice in"
                  />
                )}
              />
              <Controller
                control={control}
                name="dob"
                render={({ field: { onChange, onBlur, value } }) => (
                  <TextField
                    label="Date of birth (optional)"
                    value={value}
                    onChangeText={onChange}
                    onBlur={onBlur}
                    error={errors.dob?.message}
                    placeholder="YYYY-MM-DD"
                  />
                )}
              />
              <Controller
                control={control}
                name="gender"
                render={({ field: { onChange, value } }) => (
                  <SelectField
                    label="Gender (optional)"
                    value={value}
                    options={GENDER_OPTIONS}
                    onValueChange={onChange}
                    error={errors.gender?.message}
                    placeholder="Select gender"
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
                  ['Name', getValues('fullName')],
                  ['Email', getValues('email')],
                  ['Mobile', getValues('mobile')],
                  ['City', getValues('currentCity')],
                ] as const
              ).map(([k, v]) => (
                <View key={k} className="flex-row justify-between gap-4">
                  <Text className="text-[13px] text-brand-muted">{k}</Text>
                  <Text className="flex-1 text-right text-[13px] text-brand-text">{v}</Text>
                </View>
              ))}
              <Text className="mt-1 text-xs text-brand-muted">
                Your credentials will be reviewed by our team before you can access live
                requests.
              </Text>
            </View>
          )}

          {step < 2 ? (
            <Button label="Continue" variant="consultant" onPress={goNext} />
          ) : (
            <Button
              label="Create account"
              variant="consultant"
              loading={isSubmitting}
              onPress={() => void handleSubmit(onSubmit)()}
            />
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </ScreenContainer>
  );
}
