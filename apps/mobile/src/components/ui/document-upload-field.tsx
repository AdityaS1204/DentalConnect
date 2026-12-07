import * as DocumentPicker from 'expo-document-picker';
import React, { useState } from 'react';
import { toErrorMessage } from '@/lib/error-message';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { uploadVerificationDocument } from '@/lib/uploads';

export interface DocumentUploadFieldProps {
  label: string;
  hint?: string;
  /** Called with the stored R2 object key once the upload succeeds. */
  onUploaded: (objectKey: string, fileName: string) => void;
}

/** Pick a PDF/JPG/PNG and upload it to R2 via the presign Edge Function. */
export function DocumentUploadField({
  label,
  hint = 'PDF or JPG, max 5 MB',
  onUploaded,
}: DocumentUploadFieldProps) {
  const [status, setStatus] = useState<'idle' | 'uploading' | 'done'>('idle');
  const [fileName, setFileName] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const pickAndUpload = async () => {
    setError(null);
    const picked = await DocumentPicker.getDocumentAsync({
      type: ['application/pdf', 'image/jpeg', 'image/png'],
      copyToCacheDirectory: true,
    });
    if (picked.canceled || !picked.assets?.[0]) return;
    const asset = picked.assets[0];
    setStatus('uploading');
    try {
      const objectKey = await uploadVerificationDocument({
        uri: asset.uri,
        name: asset.name ?? 'document',
        mimeType: asset.mimeType ?? 'application/octet-stream',
        size: asset.size ?? undefined,
      });
      setFileName(asset.name ?? 'document');
      setStatus('done');
      onUploaded(objectKey, asset.name ?? 'document');
    } catch (e) {
      setStatus('idle');
      setError(toErrorMessage(e, 'Upload failed. Try again.'));
    }
  };

  const borderClass = status === 'done' ? 'border-light-primary' : 'border-light-outline-variant';

  return (
    <View className="gap-gutter-xs">
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ busy: status === 'uploading' }}
        disabled={status === 'uploading'}
        onPress={() => void pickAndUpload()}
        className={`items-center gap-gutter-xs rounded-lg border border-dashed ${borderClass} bg-light-surface-container-low p-gutter-lg active:opacity-90`}>
        {status === 'uploading' ? (
          <>
            <ActivityIndicator color="#006A3B" />
            <Text className="font-label text-label-md text-light-on-surface-variant">
              Uploading…
            </Text>
          </>
        ) : status === 'done' ? (
          <>
            <Text className="font-label text-label-md text-light-primary">Document uploaded</Text>
            <Text
              className="font-body text-body-sm text-light-on-surface-variant"
              numberOfLines={1}>
              {fileName} · tap to replace
            </Text>
          </>
        ) : (
          <>
            <Text className="font-label text-label-md text-light-on-surface">{label}</Text>
            <Text className="font-body text-body-sm text-light-on-surface-variant">{hint}</Text>
          </>
        )}
      </Pressable>
      {error ? <Text className="font-body text-body-sm text-light-error">{error}</Text> : null}
    </View>
  );
}
