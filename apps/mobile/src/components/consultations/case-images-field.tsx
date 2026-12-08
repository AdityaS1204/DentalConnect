import { MAX_CASE_FILES } from '@dc/shared';
import { CameraAddIcon } from '@solar-icons/react-native/linear/camera-add';
import { CloseCircleIcon } from '@solar-icons/react-native/bold/close-circle';
import { ScannerIcon } from '@solar-icons/react-native/linear/scanner';
import { Image } from 'expo-image';
import React, { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { pickCaseImages, type CaseImage, type CaseImageKind } from '@/lib/case-images';
import { toErrorMessage } from '@/lib/error-message';

export type CaseImages = Record<CaseImageKind, CaseImage[]>;

/** Stitch "Clinical Attachments": Add Photos / Add X-rays tiles + picked thumbnails. */
export function CaseImagesField({ value, onChange }: { value: CaseImages; onChange: (v: CaseImages) => void }) {
  const [note, setNote] = useState<string | null>(null);

  const add = async (kind: CaseImageKind) => {
    setNote(null);
    try {
      const { images, skipped } = await pickCaseImages(MAX_CASE_FILES - value[kind].length);
      if (images.length) onChange({ ...value, [kind]: [...value[kind], ...images] });
      setNote(skipped);
    } catch (e) {
      setNote(toErrorMessage(e, 'Could not open your photos.'));
    }
  };
  const remove = (kind: CaseImageKind, uri: string) =>
    onChange({ ...value, [kind]: value[kind].filter((i) => i.uri !== uri) });

  const picked = (['photo', 'xray'] as const).flatMap((kind) => value[kind].map((img) => ({ kind, img })));

  return (
    <View className="gap-gutter-sm">
      <Text className="font-label text-label-md text-light-on-surface">Clinical Attachments</Text>
      <View className="flex-row gap-gutter-md">
        <Tile
          Icon={CameraAddIcon}
          title="Add Photos"
          count={value.photo.length}
          onPress={() => void add('photo')}
        />
        <Tile Icon={ScannerIcon} title="Add X-rays" count={value.xray.length} onPress={() => void add('xray')} />
      </View>
      {picked.length ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerClassName="gap-gutter-sm pt-gutter-xs">
          {picked.map(({ kind, img }) => (
            <View key={img.uri} className="h-16 w-16">
              <Image
                source={{ uri: img.uri }}
                style={{ width: 64, height: 64, borderRadius: 12 }}
                contentFit="cover"
                accessibilityLabel={kind === 'xray' ? 'X-ray' : 'Clinical photo'}
              />
              {kind === 'xray' ? (
                <View className="absolute bottom-1 left-1 rounded-sm bg-black/60 px-1">
                  <Text className="font-label text-label-sm text-white">X-ray</Text>
                </View>
              ) : null}
              <Pressable
                onPress={() => remove(kind, img.uri)}
                accessibilityRole="button"
                accessibilityLabel={`Remove ${kind === 'xray' ? 'X-ray' : 'photo'}`}
                hitSlop={8}
                className="absolute -right-1.5 -top-1.5 rounded-full bg-white">
                <CloseCircleIcon size={20} color="#3F4941" />
              </Pressable>
            </View>
          ))}
        </ScrollView>
      ) : null}
      {note ? <Text className="font-body text-body-sm text-light-on-surface-variant">{note}</Text> : null}
    </View>
  );
}

function Tile({
  Icon,
  title,
  count,
  onPress,
}: {
  Icon: React.ComponentType<{ size?: number; color?: string }>;
  title: string;
  count: number;
  onPress: () => void;
}) {
  const full = count >= MAX_CASE_FILES;
  return (
    <Pressable
      onPress={onPress}
      disabled={full}
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityState={{ disabled: full }}
      className={`flex-1 items-center justify-center gap-gutter-xs rounded-lg border border-dashed bg-light-surface-container-lowest p-gutter-lg ${
        count ? 'border-light-primary' : 'border-light-outline-variant'
      }`}>
      <Icon size={26} color="#006A3B" />
      <Text className="font-label text-label-md text-light-on-surface">{title}</Text>
      <Text className="font-body text-body-sm text-light-on-surface-variant">
        {count ? `${count} of ${MAX_CASE_FILES} added` : `Up to ${MAX_CASE_FILES} files`}
      </Text>
    </Pressable>
  );
}
