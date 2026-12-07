import { zodResolver } from '@hookform/resolvers/zod';
import {
  CONSULTANT_SPECIALTY_OPTIONS,
  CONSULTANT_TRAVEL_RADIUS_OPTIONS,
  CONSULTATION_MODE_OPTIONS,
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
  ChipGroup,
  FormError,
  ScreenContainer,
  SelectField,
  TextField,
  UseCurrentLocationButton,
} from '@/components/ui';
import { useSession } from '@/lib/auth-context';
import { supabase } from '@/lib/supabase';

const TRAVEL_RADIUS_LABELS: Record<string, string> = {
  '10': 'Up to 10 km',
  '20': 'Up to 20 km',
  '35': 'Up to 35 km',
};

export default function ConsultantRegisterScreen() {
  const { refreshProfile } = useSession();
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
      currentCity: '',
      specialty: undefined,
      qualifications: '',
      experienceYears: '',
      consultationModes: [],
      travelRadiusKm: undefined,
      dciRegistrationNo: '',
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
      // Load the just-created profile so the pending screen shows the correct
      // role (the SIGNED_IN event raced ahead of the insert and left it null).
      await refreshProfile();
      // Reset the stack to the pending screen. Relying on the guard flip alone
      // strands the navigator on an unmatched route, because the register
      // screen was pushed and gets removed when (auth) is no longer guarded.
      router.replace('/status');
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
            <Controller
              control={control}
              name="specialty"
              render={({ field: { onChange, value } }) => (
                <SelectField
                  label="Primary specialty"
                  required
                  value={value}
                  options={CONSULTANT_SPECIALTY_OPTIONS}
                  onValueChange={onChange}
                  error={errors.specialty?.message}
                  placeholder="Select specialty"
                />
              )}
            />
            <Controller
              control={control}
              name="qualifications"
              render={({ field: { onChange, onBlur, value } }) => (
                <TextField
                  label="Qualifications"
                  required
                  value={value}
                  onChangeText={onChange}
                  onBlur={onBlur}
                  error={errors.qualifications?.message}
                  placeholder="e.g. BDS, MDS"
                />
              )}
            />
            <Controller
              control={control}
              name="experienceYears"
              render={({ field: { onChange, onBlur, value } }) => (
                <TextField
                  label="Years of experience"
                  required
                  value={value}
                  onChangeText={onChange}
                  onBlur={onBlur}
                  error={errors.experienceYears?.message}
                  keyboardType="number-pad"
                  maxLength={2}
                  placeholder="e.g. 8"
                />
              )}
            />
          </View>

          {/* Section: Consultation preferences */}
          <View className="gap-gutter-lg rounded-lg border border-light-outline-variant/60 bg-light-surface-container-lowest p-gutter-lg">
            <Text className="font-headline text-title-md text-light-on-surface">
              Consultation preferences
            </Text>
            <Controller
              control={control}
              name="consultationModes"
              render={({ field: { onChange, value } }) => (
                <ChipGroup
                  label="Modes offered"
                  options={CONSULTATION_MODE_OPTIONS}
                  value={value ?? []}
                  onChange={onChange}
                  error={errors.consultationModes?.message}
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
              name="travelRadiusKm"
              render={({ field: { onChange, value } }) => (
                <SelectField
                  label="Travel radius for on-site visits"
                  value={value}
                  options={CONSULTANT_TRAVEL_RADIUS_OPTIONS}
                  getOptionLabel={(opt) => TRAVEL_RADIUS_LABELS[opt] ?? opt}
                  onValueChange={onChange}
                  error={errors.travelRadiusKm?.message}
                  placeholder="Select radius"
                />
              )}
            />
          </View>

          {/* Section: Credential verification */}
          <View className="gap-gutter-md rounded-lg border border-light-outline-variant/60 bg-light-surface-container-lowest p-gutter-lg">
            <Text className="font-headline text-title-md text-light-on-surface">
              Credential verification
            </Text>
            <Controller
              control={control}
              name="dciRegistrationNo"
              render={({ field: { onChange, onBlur, value } }) => (
                <TextField
                  label="Dental Council registration no."
                  required
                  value={value}
                  onChangeText={onChange}
                  onBlur={onBlur}
                  error={errors.dciRegistrationNo?.message}
                  autoCapitalize="characters"
                  placeholder="e.g. A-24891"
                />
              )}
            />
            {/* DCI + MDS document uploads happen on the authenticated verification
                screen after sign-up (no JWT exists yet during onboarding). */}
            <View className="items-center gap-gutter-xs rounded-lg border border-dashed border-light-outline-variant bg-light-surface-container-low p-gutter-lg">
              <Text className="font-label text-label-md text-light-on-surface-variant">
                DCI registration &amp; MDS degree
              </Text>
              <Text className="text-center font-body text-body-sm text-light-on-surface-variant">
                You’ll upload these right after creating your account.
              </Text>
            </View>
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
