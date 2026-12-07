import { router } from 'expo-router';
import React from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, ScrollView, Text, View } from 'react-native';
import { Button, FormError, ScreenContainer } from '@/components/ui';
import { ContextualHeader } from './contextual-header';

export interface SectionFormScreenProps {
  title: string;
  /** Short helper line under the header. */
  intro?: string;
  isLoading?: boolean;
  error?: string | null;
  /** Omit for read-only sections. */
  onSave?: () => void;
  saving?: boolean;
  children: React.ReactNode;
}

/** Shared layout for profile section editors: contextual header, card body, sticky Save. */
export function SectionFormScreen({
  title,
  intro,
  isLoading,
  error,
  onSave,
  saving,
  children,
}: SectionFormScreenProps) {
  return (
    <ScreenContainer edges={['top']}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} className="flex-1">
        <ContextualHeader title={title} onBack={() => router.back()} />
        {isLoading ? (
          <View className="flex-1 items-center justify-center">
            <ActivityIndicator color="#006A3B" />
          </View>
        ) : (
          <>
            <ScrollView
              className="flex-1 px-page-margin"
              contentContainerClassName="gap-section py-section"
              keyboardShouldPersistTaps="handled">
              {intro ? (
                <Text className="font-body text-body-md text-light-on-surface-variant">{intro}</Text>
              ) : null}
              <FormError message={error ?? null} />
              <View className="gap-gutter-lg rounded-lg border border-light-outline-variant/60 bg-light-surface-container-lowest p-gutter-lg">
                {children}
              </View>
            </ScrollView>
            {onSave ? (
              <View className="border-t border-light-outline-variant/60 bg-light-surface-container-lowest px-page-margin py-gutter-md">
                <Button label="Save changes" loading={saving} onPress={onSave} />
              </View>
            ) : null}
          </>
        )}
      </KeyboardAvoidingView>
    </ScreenContainer>
  );
}
