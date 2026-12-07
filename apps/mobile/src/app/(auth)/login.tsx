import { zodResolver } from '@hookform/resolvers/zod';
import { loginSchema, type LoginInput } from '@dc/shared';
import { HospitalIcon } from '@solar-icons/react-native/bold/hospital';
import { StethoscopeIcon } from '@solar-icons/react-native/bold/stethoscope';
import { router } from 'expo-router';
import React, { useState } from 'react';
import { toErrorMessage } from '@/lib/error-message';
import { Controller, useForm } from 'react-hook-form';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { Button, FormError, ScreenContainer, TextField } from '@/components/ui';
import { useSession } from '@/lib/auth-context';

type AccountType = 'clinic' | 'specialist';

/**
 * Entry screen (Stitch "Login"): sign in with email + password, or enter one of
 * the two onboarding flows. Role is derived from the profile after auth, so the
 * account-type switcher is presentational.
 */
export default function LoginScreen() {
  const { signIn } = useSession();
  const [accountType, setAccountType] = useState<AccountType>('clinic');
  const [submitError, setSubmitError] = useState<string | null>(null);

  const {
    control,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginInput>({
    resolver: zodResolver(loginSchema),
    mode: 'onTouched',
    defaultValues: { email: '', password: '' },
  });

  const onSubmit = async (values: LoginInput) => {
    setSubmitError(null);
    try {
      await signIn(values);
      // Root layout gating routes to the pending screen or the role dashboard.
    } catch (error) {
      setSubmitError(toErrorMessage(error, 'Login failed. Check your details.'));
    }
  };

  return (
    <ScreenContainer>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        className="flex-1">
        <ScrollView
          className="flex-1 px-page-margin"
          contentContainerClassName="gap-section py-section"
          keyboardShouldPersistTaps="handled">
          {/* Brand + greeting */}
          <View className="gap-gutter-lg pt-gutter-md">
            <View className="flex-row items-center gap-gutter-sm">
              <View className="h-10 w-10 items-center justify-center rounded-md bg-light-primary">
                <HospitalIcon size={22} color="#FFFFFF" />
              </View>
              <Text className="font-headline text-title-lg text-light-on-surface">
                Dental Connect
              </Text>
            </View>
            <View className="gap-gutter-xs">
              <Text className="font-display text-display-lg-mobile text-light-on-surface">
                Sign in to your practice
              </Text>
              <Text className="font-body text-body-md text-light-on-surface-variant">
                Connect with verified dental specialists or manage clinic referrals.
              </Text>
            </View>
          </View>

          {/* Account-type segmented switcher */}
          <View
            accessibilityRole="tablist"
            className="flex-row rounded-full bg-light-surface-container p-1">
            {(['clinic', 'specialist'] as const).map((t) => {
              const active = accountType === t;
              return (
                <Pressable
                  key={t}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: active }}
                  onPress={() => setAccountType(t)}
                  className={`flex-1 items-center rounded-full py-gutter-sm ${active ? 'bg-light-primary' : ''}`}>
                  <Text
                    className={`font-label text-label-md ${active ? 'text-light-on-primary' : 'text-light-on-surface-variant'}`}>
                    {t === 'clinic' ? 'Dental Clinic' : 'Specialist'}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {/* Credentials */}
          <View className="gap-gutter-lg rounded-lg border border-light-outline-variant/60 bg-light-surface-container-lowest p-gutter-lg">
            <FormError message={submitError} />
            <Controller
              control={control}
              name="email"
              render={({ field: { onChange, onBlur, value } }) => (
                <TextField
                  label="Email address"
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
              name="password"
              render={({ field: { onChange, onBlur, value } }) => (
                <TextField
                  label="Password"
                  value={value}
                  onChangeText={onChange}
                  onBlur={onBlur}
                  error={errors.password?.message}
                  secureTextEntry
                  autoCapitalize="none"
                  placeholder="Enter your password"
                />
              )}
            />
            <Button
              label="Sign In"
              loading={isSubmitting}
              onPress={() => void handleSubmit(onSubmit)()}
            />
          </View>

          {/* Onboarding entry points */}
          <View className="flex-row items-center gap-gutter-md">
            <View className="h-px flex-1 bg-light-outline-variant/60" />
            <Text className="font-label text-label-sm text-light-on-surface-variant">
              New to Dental Connect?
            </Text>
            <View className="h-px flex-1 bg-light-outline-variant/60" />
          </View>

          <View className="flex-row gap-gutter-md">
            <Pressable
              accessibilityRole="button"
              onPress={() => router.push('/clinic-register')}
              className="flex-1 gap-gutter-xs rounded-lg border border-light-outline-variant/60 bg-light-surface-container-lowest p-gutter-md active:border-light-primary">
              <HospitalIcon size={24} color="#006A3B" />
              <Text className="font-title text-title-sm text-light-on-surface">Register Clinic</Text>
              <Text className="font-body text-body-sm text-light-on-surface-variant">
                Find visiting specialists
              </Text>
            </Pressable>

            <Pressable
              accessibilityRole="button"
              onPress={() => router.push('/consultant-register')}
              className="flex-1 gap-gutter-xs rounded-lg border border-light-outline-variant/60 bg-light-surface-container-lowest p-gutter-md active:border-light-primary">
              <StethoscopeIcon size={24} color="#006A3B" />
              <Text className="font-title text-title-sm text-light-on-surface">
                Join as Specialist
              </Text>
              <Text className="font-body text-body-sm text-light-on-surface-variant">
                Consult &amp; accept cases
              </Text>
            </Pressable>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </ScreenContainer>
  );
}
