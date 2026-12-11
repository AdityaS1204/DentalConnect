import { consultationTime, formatDateTime, MODE_DETAIL, openUntilLabel, type ConsultationView } from '@dc/shared';
import { CalendarIcon } from '@solar-icons/react-native/linear/calendar';
import { CloseCircleIcon } from '@solar-icons/react-native/linear/close-circle';
import { HospitalIcon } from '@solar-icons/react-native/linear/hospital';
import { MapPointIcon } from '@solar-icons/react-native/linear/map-point';
import { VideocameraRecordIcon } from '@solar-icons/react-native/linear/videocamera-record';
import { Image } from 'expo-image';
import React, { useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, Text, View, useWindowDimensions } from 'react-native';
import { useAsyncValue } from '@/components/home';
import { fetchCaseAttachments, type CaseAttachment } from '@/lib/case-images';

const CARD = 'rounded-lg border border-light-outline-variant/60 bg-light-surface-container-lowest p-gutter-lg';

function LogisticsRow({
  Icon,
  first,
  children,
}: {
  Icon: React.ComponentType<{ size?: number; color?: string }>;
  first?: boolean;
  children: React.ReactNode;
}) {
  return (
    <View
      className={`flex-row items-center gap-gutter-md ${first ? '' : 'border-t border-light-outline-variant/40 pt-gutter-sm'}`}>
      <View className="h-9 w-9 items-center justify-center rounded-md bg-light-surface-container-low">
        <Icon size={20} color="#006A3B" />
      </View>
      <View className="flex-1">{children}</View>
    </View>
  );
}

/** Stitch "Appointment Logistics" / "Requested Schedule & Mode". */
export function LogisticsCard({ c, showLocation }: { c: ConsultationView; showLocation?: boolean }) {
  const until = openUntilLabel(c);
  return (
    <View className={`${CARD} gap-gutter-md`}>
      <LogisticsRow Icon={CalendarIcon} first>
        <Text className="font-title text-title-sm text-light-on-surface">{formatDateTime(consultationTime(c))}</Text>
        {until ? <Text className="font-body text-body-sm text-light-on-surface-variant">{until}</Text> : null}
      </LogisticsRow>
      <LogisticsRow Icon={c.mode === 'online' ? VideocameraRecordIcon : HospitalIcon}>
        <Text className="font-body text-body-md text-light-on-surface">{MODE_DETAIL[c.mode]}</Text>
      </LogisticsRow>
      {showLocation ? (
        <LogisticsRow Icon={MapPointIcon}>
          <Text className="font-title text-title-sm text-light-on-surface">{c.clinic_name ?? 'Clinic'}</Text>
          <Text className="font-body text-body-sm text-light-on-surface-variant">{c.clinic_address}</Text>
        </LogisticsRow>
      ) : null}
    </View>
  );
}

export function CaseDescription({ text }: { text: string }) {
  return (
    <View className={`${CARD} gap-gutter-sm`}>
      <Text className="font-headline text-title-md text-light-on-surface">Case Description</Text>
      <Text className="font-body text-body-md text-light-on-surface-variant">{text}</Text>
    </View>
  );
}

/**
 * Stitch "Attachments (N)": 3-column grid (third tile shows "+N" when there are
 * more), tap to view full screen. Links are fetched fresh each time the case
 * opens and are only issued to the clinic / eligible specialist.
 */
export function AttachmentsSection({ c }: { c: ConsultationView }) {
  const total = c.photo_count + c.xray_count;
  const { value, isLoading, error } = useAsyncValue(() =>
    total > 0 ? fetchCaseAttachments(c.id) : Promise.resolve([] as CaseAttachment[]),
  );
  const [viewer, setViewer] = useState<number | null>(null);
  if (total === 0) return null;

  const items = value ?? [];
  const shown = items.length > 3 ? items.slice(0, 2) : items;
  const extra = items.length - shown.length;

  return (
    <View className="gap-gutter-md">
      <Text className="font-headline text-title-md text-light-on-surface">Attachments ({total})</Text>
      {isLoading ? (
        <ActivityIndicator color="#006A3B" />
      ) : error || items.length === 0 ? (
        <Text className="font-body text-body-sm text-light-on-surface-variant">
          {error ?? 'Attachments are not available.'}
        </Text>
      ) : (
        <View className="flex-row gap-gutter-sm">
          {shown.map((a, i) => (
            <Pressable
              key={a.key}
              onPress={() => setViewer(i)}
              accessibilityRole="imagebutton"
              accessibilityLabel={`${a.kind === 'xray' ? 'X-ray' : 'Clinical photo'} ${i + 1}`}
              className="h-24 flex-1 overflow-hidden rounded-md border border-light-outline-variant/60">
              <Image source={{ uri: a.url }} style={{ width: '100%', height: '100%' }} contentFit="cover" />
            </Pressable>
          ))}
          {extra > 0 ? (
            <Pressable
              onPress={() => setViewer(shown.length)}
              accessibilityRole="button"
              accessibilityLabel={`View ${extra} more attachments`}
              className="h-24 flex-1 items-center justify-center rounded-md border border-light-outline-variant/60 bg-light-surface-container-high">
              <Text className="font-headline text-title-lg text-light-on-surface">+{extra}</Text>
            </Pressable>
          ) : null}
          {Array.from({ length: Math.max(0, 3 - shown.length - (extra > 0 ? 1 : 0)) }).map((_, i) => (
            <View key={`pad-${i}`} className="flex-1" />
          ))}
        </View>
      )}
      <AttachmentViewer items={items} index={viewer} onClose={() => setViewer(null)} />
    </View>
  );
}

function AttachmentViewer({
  items,
  index,
  onClose,
}: {
  items: CaseAttachment[];
  index: number | null;
  onClose: () => void;
}) {
  const { width, height } = useWindowDimensions();
  return (
    <Modal visible={index != null} animationType="fade" onRequestClose={onClose} transparent>
      <View className="flex-1 bg-black">
        <ScrollView
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          contentOffset={{ x: (index ?? 0) * width, y: 0 }}>
          {items.map((a, i) => (
            <View key={a.key} style={{ width, height }} className="items-center justify-center">
              <Image source={{ uri: a.url }} style={{ width, height: height * 0.8 }} contentFit="contain" />
              <Text className="absolute bottom-12 font-label text-label-md text-white">
                {a.kind === 'xray' ? 'X-ray' : 'Clinical photo'} · {i + 1} of {items.length}
              </Text>
            </View>
          ))}
        </ScrollView>
        <Pressable
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="Close"
          hitSlop={12}
          className="absolute right-5 top-14">
          <CloseCircleIcon size={32} color="#FFFFFF" />
        </Pressable>
      </View>
    </Modal>
  );
}
