import { zodResolver } from '@hookform/resolvers/zod';
import {
  CLINIC_CHAIR_OPTIONS,
  CLINIC_EQUIPMENT_OPTIONS,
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
  ChipGroup,
  FormError,
  ScreenContainer,
  SelectField,
  TextField,
  UseCurrentLocationButton,
} from '@/components/ui';
import { useSession } from '@/lib/auth-context';
import { supabase } from '@/lib/supabase';

export default function ClinicRegisterScreen() {
  const { refreshProfile } = useSession();
  const [submitError, setSubmitError] = useState<string | null>(null);

  const {
    control,
    handleSubmit,
    setValue,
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
      numChairs: undefined,
      equipment: [],
      registrationId: '',
      latitude: undefined,
      longitude: undefined,
    },
  });

  const onSubmit = async (values: ClinicRegistration) => {
    setSubmitError(null);
    if (!supabase) {
      setSubmitError('Supabase is not configured. Add credentials to .env.local.');
      return;
    }
    try {
      await signUpWithProfile(supabase, { role: 'clinic', ...values });
      // Load the just-created profile so the pending screen shows correct copy
      // (the SIGNED_IN event raced ahead of the insert and left it null).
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
                Clinic Onboarding
              </Text>
              <Text className="font-body text-body-sm text-light-on-surface-variant">
                Set up your practice profile
              </Text>
            </View>
          </View>
          <View className="rounded-full bg-light-primary-soft px-2.5 py-1">
            <Text className="font-label text-label-sm text-light-on-primary-soft">Clinic</Text>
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
                  placeholder="clinic@example.in"
                />
              )}
            />
            <Controller
              control={control}
              name="mobile"
              render={({ field: { onChange, onBlur, value } }) => (
                <TextField
                  label="Clinic contact number"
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

          {/* Section: Practice details */}
          <View className="gap-gutter-lg rounded-lg border border-light-outline-variant/60 bg-light-surface-container-lowest p-gutter-lg">
            <Text className="font-headline text-title-md text-light-on-surface">
              Practice details
            </Text>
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
                  placeholder="e.g. Advance Dental Clinic"
                />
              )}
            />
            <Controller
              control={control}
              name="ownerDentistName"
              render={({ field: { onChange, onBlur, value } }) => (
                <TextField
                  label="Primary dentist / owner"
                  required
                  value={value}
                  onChangeText={onChange}
                  onBlur={onBlur}
                  error={errors.ownerDentistName?.message}
                  placeholder="Dr. Full Name"
                />
              )}
            />
          </View>

          {/* Section: Location */}
          <View className="gap-gutter-lg rounded-lg border border-light-outline-variant/60 bg-light-surface-container-lowest p-gutter-lg">
            <Text className="font-headline text-title-md text-light-on-surface">
              Location &amp; operatory
            </Text>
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
                <TextField
                  label="Clinic address"
                  required
                  value={value}
                  onChangeText={onChange}
                  onBlur={onBlur}
                  error={errors.address?.message}
                  placeholder="Street, landmark, area"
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
            <Controller
              control={control}
              name="numChairs"
              render={({ field: { onChange, value } }) => (
                <SelectField
                  label="Number of dental chairs"
                  value={value}
                  options={CLINIC_CHAIR_OPTIONS}
                  onValueChange={onChange}
                  error={errors.numChairs?.message}
                  placeholder="Select"
                />
              )}
            />
            <Controller
              control={control}
              name="equipment"
              render={({ field: { onChange, value } }) => (
                <ChipGroup
                  label="Available equipment"
                  options={CLINIC_EQUIPMENT_OPTIONS}
                  value={value ?? []}
                  onChange={onChange}
                />
              )}
            />
          </View>

          {/* Section: Verification */}
          <View className="gap-gutter-md rounded-lg border border-light-outline-variant/60 bg-light-surface-container-lowest p-gutter-lg">
            <Text className="font-headline text-title-md text-light-on-surface">
              Clinic verification
            </Text>
            <Controller
              control={control}
              name="registrationId"
              render={({ field: { onChange, onBlur, value } }) => (
                <TextField
                  label="Clinic registration / establishment ID"
                  required
                  value={value}
                  onChangeText={onChange}
                  onBlur={onBlur}
                  error={errors.registrationId?.message}
                  autoCapitalize="characters"
                  placeholder="e.g. MH-PUN-44819"
                />
              )}
            />
            {/* Certificate upload happens on the verification screen after sign-up,
                where the request is authenticated. */}
            <View className="items-center gap-gutter-xs rounded-lg border border-dashed border-light-outline-variant bg-light-surface-container-low p-gutter-lg">
              <Text className="font-label text-label-md text-light-on-surface-variant">
                Clinic registration certificate
              </Text>
              <Text className="text-center font-body text-body-sm text-light-on-surface-variant">
                You’ll upload this right after creating your account.
              </Text>
            </View>
          </View>

          <Text className="px-gutter-xs font-body text-body-sm text-light-on-surface-variant">
            Your account will be submitted for verification by our team before you can contact
            specialists.
          </Text>
        </ScrollView>

        {/* Sticky CTA */}
        <View className="border-t border-light-outline-variant/60 bg-light-surface-container-lowest px-page-margin py-gutter-md">
          <Button
            label="Complete clinic setup"
            variant="clinic"
            loading={isSubmitting}
            onPress={() => void handleSubmit(onSubmit)()}
          />
        </View>
      </KeyboardAvoidingView>
    </ScreenContainer>
  );
}
