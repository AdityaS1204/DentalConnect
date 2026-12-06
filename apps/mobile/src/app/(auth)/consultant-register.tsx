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
  TextField,
  UseCurrentLocationButton,
} from '@/components/ui';
import { supabase } from '@/lib/supabase';

const GENDER_OPTIONS = ['male', 'female', 'other', 'prefer_not_to_say'] as const;

export default function ConsultantRegisterScreen() {
  const [submitError, setSubmitError] = useState<string | null>(null);

  const {
    control,
    handleSubmit,
    setValue,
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
        {/* Contextual header */}
        <View className="flex-row items-center justify-between border-b border-light-outline-variant/40 px-page-margin pb-gutter-md pt-gutter-lg">
          <View className="flex-1 flex-row items-center gap-gutter-md">
            <Pressable
              onPress={() => router.back()}
              hitSlop={10}
              accessibilityRole="button"
              className="h-10 w-10 items-center justify-center rounded-full border border-light-outline-variant/60 bg-light-surface-container-lowest">
              <AltArrowLeftIcon size={22} color="#181D19" />
            </Pressable>
            <View className="flex-1">
              <Text className="font-headline text-headline-md text-light-on-surface">
                Specialist Onboarding
              </Text>
              <Text className="font-body text-body-sm text-light-on-surface-variant">
                Credentials &amp; consultation preferences
              </Text>
            </View>
          </View>
          <View className="rounded-full bg-light-primary-soft px-2.5 py-1">
            <Text className="font-label text-label-sm text-light-on-primary-soft">Specialist</Text>
          </View>
        </View>

        <ScrollView
          className="flex-1 px-page-margin"
          contentContainerClassName="gap-section py-section"
          keyboardShouldPersistTaps="handled">
          <FormError message={submitError} />

          {/* Section: Account */}
          <View className="gap-gutter-lg rounded-lg border border-light-outline-variant/60 bg-light-surface-container-lowest p-gutter-lg">
            <Text className="font-headline text-title-md text-light-on-surface">Account</Text>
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
                  placeholder="you@example.in"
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

          {/* Section: Professional identity */}
          <View className="gap-gutter-lg rounded-lg border border-light-outline-variant/60 bg-light-surface-container-lowest p-gutter-lg">
            <Text className="font-headline text-title-md text-light-on-surface">
              Professional identity
            </Text>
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
                  placeholder="e.g. Dr. Rahul Mehta"
                />
              )}
            />
            <UseCurrentLocationButton
              label="Detect my base city"
              onResolved={(fields) => {
                if (fields.city) setValue('currentCity', fields.city, { shouldValidate: true });
              }}
            />
            <Controller
              control={control}
              name="currentCity"
              render={({ field: { onChange, onBlur, value } }) => (
                <TextField
                  label="Base city"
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

          <Text className="px-gutter-xs font-body text-body-sm text-light-on-surface-variant">
            Your credentials will be reviewed by our team before you can access live requests.
          </Text>
        </ScrollView>

        {/* Sticky CTA */}
        <View className="border-t border-light-outline-variant/60 bg-light-surface-container-lowest px-page-margin py-gutter-md">
          <Button
            label="Submit for verification"
            variant="consultant"
            loading={isSubmitting}
            onPress={() => void handleSubmit(onSubmit)()}
          />
        </View>
      </KeyboardAvoidingView>
    </ScreenContainer>
  );
}
