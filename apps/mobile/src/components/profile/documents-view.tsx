import type { VerificationStatus } from '@dc/shared';
import { CheckCircleIcon } from '@solar-icons/react-native/bold/check-circle';
import { DocumentTextIcon } from '@solar-icons/react-native/linear/document-text';
import { InfoCircleIcon } from '@solar-icons/react-native/linear/info-circle';
import React from 'react';
import { Text, View } from 'react-native';
import { SectionFormScreen } from './section-form-screen';
import { StatusChip } from './status-chip';

export interface DocumentsViewProps {
  status: VerificationStatus;
  isLoading: boolean;
  /** e.g. ["DCI registration no.", "A-24891"]. */
  idLabel: string;
  idValue: string | null | undefined;
  documents: { label: string; uploaded: boolean }[];
}

/**
 * Verification documents are read-only after submission: changing them would
 * bypass admin review. Re-submission goes through support for now.
 */
export function DocumentsView({ status, isLoading, idLabel, idValue, documents }: DocumentsViewProps) {
  return (
    <SectionFormScreen title="Verification Documents" isLoading={isLoading}>
      <View className="flex-row items-center justify-between">
        <Text className="font-title text-title-sm text-light-on-surface">Verification status</Text>
        <StatusChip status={status} />
      </View>
      <View className="gap-gutter-xs">
        <Text className="font-label text-label-md text-light-on-surface-variant">{idLabel}</Text>
        <Text className="font-mono text-mono-sm text-light-on-surface">{idValue || '—'}</Text>
      </View>
      {documents.map((doc) => (
        <View
          key={doc.label}
          className="flex-row items-center justify-between rounded-md border border-light-outline-variant/60 bg-light-surface-container-low p-gutter-md">
          <View className="flex-1 flex-row items-center gap-gutter-md">
            <DocumentTextIcon size={22} color="#006A3B" />
            <Text className="shrink font-body-medium text-body-md text-light-on-surface">{doc.label}</Text>
          </View>
          {doc.uploaded ? (
            <View className="flex-row items-center gap-1">
              <CheckCircleIcon size={16} color="#166534" />
              <Text className="font-label text-label-sm text-success">Uploaded</Text>
            </View>
          ) : (
            <Text className="font-label text-label-sm text-light-error">Missing</Text>
          )}
        </View>
      ))}
      <View className="flex-row gap-gutter-sm">
        <InfoCircleIcon size={18} color="#3F4941" />
        <Text className="flex-1 font-body text-body-sm text-light-on-surface-variant">
          Verified documents can’t be edited in the app. Contact support to update them.
        </Text>
      </View>
    </SectionFormScreen>
  );
}
