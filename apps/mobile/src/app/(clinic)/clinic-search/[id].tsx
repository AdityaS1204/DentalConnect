import { getConsultantAvailability, getConsultantPublic, type ConsultantPublicProfile } from '@dc/shared';
import { BookmarkIcon as BookmarkBold } from '@solar-icons/react-native/bold/bookmark';
import { StarIcon as StarBold } from '@solar-icons/react-native/bold/star';
import { VerifiedCheckIcon } from '@solar-icons/react-native/bold/verified-check';
import { ArrowLeftIcon } from '@solar-icons/react-native/linear/arrow-left';
import { BookmarkIcon } from '@solar-icons/react-native/linear/bookmark';
import { CarIcon } from '@solar-icons/react-native/linear/car';
import { MapPointIcon } from '@solar-icons/react-native/linear/map-point';
import { ShareIcon } from '@solar-icons/react-native/linear/share';
import { StarIcon } from '@solar-icons/react-native/linear/star';
import { router, useLocalSearchParams } from 'expo-router';
import React, { useState } from 'react';
import { Pressable, ScrollView, Share, Text, View } from 'react-native';
import { AvailabilitySection } from '@/components/availability';
import { useAsyncValue } from '@/components/home';
import { ModeChips, NearbyNowBadge, offersOnSite, useSavedToggle } from '@/components/discovery';
import { Avatar } from '@/components/profile';
import { Button, DelayedSpinner, FormError, ScreenContainer } from '@/components/ui';
import { supabase } from '@/lib/supabase';

/** Stitch "Consultant Profile" (clinic view of a verified specialist). */
export default function ConsultantPublicProfileRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { value, isLoading } = useAsyncValue(() =>
    supabase && id ? getConsultantPublic(supabase, id) : Promise.resolve(null),
  );

  if (isLoading) {
    return (
      <ScreenContainer edges={['top']}>
        <View className="flex-1 items-center justify-center">
          <DelayedSpinner />
        </View>
      </ScreenContainer>
    );
  }
  if (!value) {
    return (
      <ScreenContainer edges={['top']}>
        <HeaderBar onBack={() => router.back()} />
        <View className="flex-1 items-center justify-center gap-gutter-xs px-page-margin">
          <Text className="font-title text-title-md text-light-on-surface">Specialist not available</Text>
          <Text className="text-center font-body text-body-sm text-light-on-surface-variant">
            This profile is no longer listed.
          </Text>
        </View>
      </ScreenContainer>
    );
  }
  return <ConsultantProfile consultant={value} />;
}

function HeaderBar({ onBack, children }: { onBack: () => void; children?: React.ReactNode }) {
  return (
    <View className="flex-row items-center justify-between border-b border-light-outline-variant/40 bg-light-surface px-page-margin pb-gutter-md pt-gutter-lg">
      <RoundButton label="Back to Search" onPress={onBack}>
        <ArrowLeftIcon size={22} color="#181D19" />
      </RoundButton>
      <View className="flex-row items-center gap-gutter-sm">{children}</View>
    </View>
  );
}

function RoundButton({ label, onPress, children }: { label: string; onPress: () => void; children: React.ReactNode }) {
  return (
    <Pressable
      onPress={onPress}
      hitSlop={8}
      accessibilityRole="button"
      accessibilityLabel={label}
      className="h-10 w-10 items-center justify-center rounded-full border border-light-outline-variant/60 bg-light-surface-container-lowest">
      {children}
    </Pressable>
  );
}

type Tab = 'about' | 'services';

function ConsultantProfile({ consultant: c }: { consultant: ConsultantPublicProfile }) {
  const { saved, error, toggle } = useSavedToggle(c.id, c.is_saved);
  const [tab, setTab] = useState<Tab>('about');
  // Optional extra: the profile still shows if this fails.
  const { value: availability } = useAsyncValue(() =>
    supabase ? getConsultantAvailability(supabase, c.id) : Promise.resolve(null),
  );

  const detail = [c.qualifications, c.experience_years != null ? `${c.experience_years} yrs exp` : null]
    .filter(Boolean)
    .join(' · ');

  const share = () =>
    void Share.share({
      message: `${c.full_name}${c.specialty ? ` – ${c.specialty}` : ''}, verified specialist on Dental Connect.`,
    });

  return (
    <ScreenContainer edges={['top']}>
      <HeaderBar onBack={() => router.back()}>
        <RoundButton label="Share specialist profile" onPress={share}>
          <ShareIcon size={22} color="#181D19" />
        </RoundButton>
        <RoundButton label={saved ? 'Remove bookmark' : 'Bookmark specialist'} onPress={() => void toggle()}>
          {saved ? <BookmarkBold size={22} color="#006A3B" /> : <BookmarkIcon size={22} color="#181D19" />}
        </RoundButton>
      </HeaderBar>

      <ScrollView className="flex-1 px-page-margin" contentContainerClassName="gap-section pb-section pt-gutter-xl">
        <FormError message={error} />

        {/* Specialist hero identity */}
        <View className="gap-gutter-md rounded-lg border border-light-outline-variant/60 bg-light-surface-container-lowest p-gutter-lg">
          <View className="flex-row items-center gap-gutter-lg">
            <Avatar uri={c.avatar_url} name={c.full_name} size={80} borderClassName="border-2 border-light-primary/20" />
            <View className="flex-1 gap-1">
              <View className="flex-row items-center gap-1.5">
                <Text className="shrink font-headline text-headline-md text-light-on-surface">{c.full_name}</Text>
                <View accessibilityLabel="Verified">
                  <VerifiedCheckIcon size={18} color="#006A3B" />
                </View>
              </View>
              {c.specialty ? <Text className="font-title text-title-sm text-light-primary">{c.specialty}</Text> : null}
              {detail ? <Text className="font-body text-body-sm text-light-on-surface-variant">{detail}</Text> : null}
            </View>
          </View>
          <View className="flex-row items-center justify-between border-t border-light-outline-variant/40 pt-gutter-md">
            {/* Ratings appear once reviews exist; until then show distance. */}
            {c.nearby_now ? (
              <NearbyNowBadge />
            ) : (
              <Text className="font-body text-body-sm text-light-on-surface-variant">
                {c.distance_km != null ? `${c.distance_km} km away` : c.current_city}
              </Text>
            )}
            <ModeChips modes={c.consultation_modes} />
          </View>
        </View>

        {/* Tabs (Availability / Reviews arrive with those features) */}
        <View className="gap-gutter-lg">
          <View accessibilityRole="tablist" className="flex-row items-center gap-gutter-sm">
            {(['about', 'services'] as const).map((t) => (
              <Pressable
                key={t}
                onPress={() => setTab(t)}
                accessibilityRole="tab"
                accessibilityState={{ selected: tab === t }}
                className={`rounded-full px-gutter-lg py-gutter-sm ${
                  tab === t ? 'bg-light-primary' : 'bg-light-surface-container-low'
                }`}>
                <Text
                  className={`font-label text-label-md ${
                    tab === t ? 'text-light-on-primary' : 'text-light-on-surface-variant'
                  }`}>
                  {t === 'about' ? 'About' : 'Services'}
                </Text>
              </Pressable>
            ))}
          </View>

          {tab === 'about' ? (
            <View className="gap-gutter-lg">
              <AboutPanel c={c} />
              <AvailabilitySection availability={availability} />
            </View>
          ) : <ServicesPanel services={c.services} />}
        </View>
      </ScrollView>

      {/* Sticky bottom action bar */}
      <View className="border-t border-light-outline-variant/60 bg-light-surface-container-lowest px-page-margin py-gutter-md">
        <View className="flex-row items-center gap-gutter-md">
          <Pressable
            onPress={() => void toggle()}
            accessibilityRole="button"
            accessibilityLabel={saved ? 'Saved' : 'Save'}
            className="flex-row items-center justify-center gap-gutter-xs rounded-full border border-light-outline-variant bg-light-surface-container-lowest px-gutter-lg py-gutter-md">
            {saved ? <StarBold size={18} color="#006A3B" /> : <StarIcon size={18} color="#006A3B" />}
            <Text className="font-label text-label-lg text-light-primary">{saved ? 'Saved' : 'Save'}</Text>
          </Pressable>
          <Button
            label="Request Consultation"
            size="md"
            className="flex-1"
            onPress={() => router.push({ pathname: '/clinic-requests/new', params: { consultantId: c.id } })}
          />
        </View>
      </View>
    </ScreenContainer>
  );
}

function AboutPanel({ c }: { c: ConsultantPublicProfile }) {
  return (
    <View className="gap-gutter-lg">
      <View className="gap-gutter-sm rounded-lg border border-light-outline-variant/60 bg-light-surface-container-lowest p-gutter-lg">
        <Text className="font-headline text-title-md text-light-on-surface">Clinical Focus</Text>
        <Text className="font-body text-body-md text-light-on-surface-variant">
          {c.bio ?? 'This specialist hasn’t added an introduction yet.'}
        </Text>
      </View>
      <View className="gap-gutter-md rounded-lg border border-light-outline-variant/60 bg-light-surface-container-lowest p-gutter-lg">
        <InfoRow Icon={MapPointIcon} title={c.current_city} subtitle="Primary practice hub" />
        <View className="border-t border-light-outline-variant/40 pt-gutter-sm">
          {offersOnSite(c.consultation_modes) ? (
            <InfoRow
              Icon={CarIcon}
              title={`Travels up to ${c.travel_radius_km ?? 20} km`}
              subtitle="Available for on-site clinic procedures"
            />
          ) : (
            <InfoRow Icon={CarIcon} title="Online consultations" subtitle="Does not offer on-site visits" />
          )}
        </View>
      </View>
    </View>
  );
}

function InfoRow({
  Icon,
  title,
  subtitle,
}: {
  Icon: React.ComponentType<{ size?: number; color?: string }>;
  title: string;
  subtitle: string;
}) {
  return (
    <View className="flex-row items-center gap-gutter-md">
      <View className="h-9 w-9 items-center justify-center rounded-md bg-light-surface-container-low">
        <Icon size={20} color="#006A3B" />
      </View>
      <View className="flex-1">
        <Text className="font-title text-title-sm text-light-on-surface">{title}</Text>
        <Text className="font-body text-body-sm text-light-on-surface-variant">{subtitle}</Text>
      </View>
    </View>
  );
}

function ServicesPanel({ services }: { services: string[] }) {
  if (!services.length) {
    return (
      <View className="rounded-lg border border-dashed border-light-outline-variant bg-light-surface-container-lowest p-gutter-lg">
        <Text className="text-center font-body text-body-sm text-light-on-surface-variant">
          No procedures listed yet.
        </Text>
      </View>
    );
  }
  return (
    <View className="gap-gutter-md rounded-lg border border-light-outline-variant/60 bg-light-surface-container-lowest p-gutter-lg">
      {services.map((s, i) => (
        <View
          key={s}
          className={`flex-row items-center justify-between ${i > 0 ? 'border-t border-light-outline-variant/40 pt-gutter-sm' : ''}`}>
          <Text className="font-title text-title-sm text-light-on-surface">{s}</Text>
        </View>
      ))}
    </View>
  );
}
