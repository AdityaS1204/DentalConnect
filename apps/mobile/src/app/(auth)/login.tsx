import { zodResolver } from '@hookform/resolvers/zod';
import { loginSchema, type LoginInput } from '@dc/shared';
import { AltArrowLeftIcon } from '@solar-icons/react-native/linear/alt-arrow-left';
import { router } from 'expo-router';
import React, { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { Button, FormError, ScreenContainer, TextField } from '@/components/ui';
import { useSession } from '@/lib/auth-context';

export default function LoginScreen() {
  const { signIn } = useSession();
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
      setSubmitError(error instanceof Error ? error.message : 'Login failed. Check your details.');
    }
  };

  return (
    <ScreenContainer>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        className="flex-1">
        <View className="flex-row items-center gap-3 px-5 py-3">
          <Pressable onPress={() => router.back()} hitSlop={10} accessibilityRole="button">
            <AltArrowLeftIcon size={24} color="#38bdf8" />
          </Pressable>
          <Text className="text-base font-bold text-brand-text">Sign in</Text>
        </View>

        <ScrollView
          className="flex-1 px-5"
          contentContainerClassName="gap-5 pb-10"
          keyboardShouldPersistTaps="handled">
          <Text className="text-2xl font-extrabold text-brand-text">Welcome back</Text>
          <FormError message={submitError} />

          <View className="gap-4">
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
                  placeholder="you@example.com"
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
                  placeholder="Your password"
                />
              )}
            />
          </View>

          <Button label="Sign in" loading={isSubmitting} onPress={() => void handleSubmit(onSubmit)()} />

          <Pressable onPress={() => router.back()} className="items-center py-2">
            <Text className="text-[13px] text-brand-muted">
              New to Dental Connect? <Text className="font-bold text-brand-clinic">Register</Text>
            </Text>
          </Pressable>
        </ScrollView>
      </KeyboardAvoidingView>
    </ScreenContainer>
  );
}
