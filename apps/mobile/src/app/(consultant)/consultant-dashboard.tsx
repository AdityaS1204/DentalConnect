import {
  consultantKpis,
  getMyConsultantSummary,
  listMyConsultations,
  listMyReactions,
  listOpenRequests,
} from '@dc/shared';
import { VerifiedCheckIcon } from '@solar-icons/react-native/bold/verified-check';
import { AltArrowRightIcon } from '@solar-icons/react-native/linear/alt-arrow-right';
import { ArrowRightIcon } from '@solar-icons/react-native/linear/arrow-right';
import { CalendarIcon } from '@solar-icons/react-native/linear/calendar';
import { HistoryIcon } from '@solar-icons/react-native/linear/history';
import { router } from 'expo-router';
import React from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { useLiveValue } from '@/components/consultations';
import { AppHeader, AvailableNowCard, useAsyncValue } from '@/components/home';
import { Avatar } from '@/components/profile';
import { ScreenContainer } from '@/components/ui';
import { useSession } from '@/lib/auth-context';
import { supabase } from '@/lib/supabase';

const PRIMARY = '#006A3B';

const goRequests = () => router.navigate('/consultant-requests');
const goAvailability = () => router.navigate('/consultant-availability');

/** Stitch "Consultant Home Dashboard". */
export default function ConsultantDashboardScreen() {
  const { profile } = useSession();
  const { value: summary } = useAsyncValue(() =>
    supabase ? getMyConsultantSummary(supabase) : Promise.resolve(null),
  );
  // Refreshed on focus and live (realtime) so new cases bump the KPIs.
  const { value: kpis } = useLiveValue(
    async () => {
      if (!supabase) return null;
      const [mine, open, reactions] = await Promise.all([
        listMyConsultations(supabase),
        listOpenRequests(supabase),
        listMyReactions(supabase),
      ]);
      return consultantKpis(mine, open, new Date(), reactions);
    },
    { realtime: true },
  );
  const name = profile?.full_name ?? 'Specialist';
  const subtitle = [summary?.specialty, summary?.city].filter(Boolean).join(' · ');

  return (
    <ScreenContainer edges={['top']}>
      <AppHeader roleLabel="Consultant" />
      <ScrollView className="flex-1 px-page-margin" contentContainerClassName="gap-section pb-section pt-gutter-lg">
        {/* Greeting: photo in front of the name */}
        <View className="flex-row items-center gap-gutter-md">
          <Avatar uri={profile?.avatar_url} name={name} size={56} />
          <View className="flex-1 gap-gutter-xs">
            <Text className="font-label text-label-md text-light-on-surface-variant">Welcome back</Text>
            <View className="flex-row items-center gap-1.5">
              <Text className="shrink font-headline text-display-lg-mobile text-light-on-surface">{name}</Text>
              {profile?.status === 'verified' && (
                <View accessibilityLabel="Verified">
                  <VerifiedCheckIcon size={22} color={PRIMARY} />
                </View>
              )}
            </View>
            {subtitle ? (
              <Text className="font-body text-body-sm text-light-on-surface-variant">{subtitle}</Text>
            ) : null}
          </View>
        </View>

        {/* KPI strip */}
        <View className="flex-row gap-gutter-sm">
          <Kpi value={kpis?.newRequests ?? 0} label="New Requests" highlight />
          <Kpi value={kpis?.upcoming ?? 0} label="Upcoming" />
          <Kpi value={kpis?.completed ?? 0} label="Completed" />
        </View>

        {/* Hybrid service area: live location while on */}
        <AvailableNowCard />

        {/* Primary CTA */}
        <Pressable
          onPress={goRequests}
          accessibilityRole="button"
          className="flex-row items-center justify-between rounded-full bg-light-primary px-gutter-xl py-gutter-lg">
          <Text className="font-label text-label-lg text-light-on-primary">View Consultation Requests</Text>
          <ArrowRightIcon size={22} color="#FFFFFF" />
        </Pressable>

        {/* Practice tools */}
        <View className="gap-gutter-md">
          <Text className="font-headline text-title-lg text-light-on-surface">Practice Tools</Text>
          <ToolRow
            Icon={CalendarIcon}
            iconBg="bg-light-primary-soft"
            title="My Availability"
            detail="Manage your slots & travel radius"
            onPress={goAvailability}
          />
          <ToolRow
            Icon={HistoryIcon}
            iconBg="bg-light-surface-container-low"
            title="Consultation History"
            detail="View past clinic referrals"
            onPress={goRequests}
          />
        </View>
      </ScrollView>
    </ScreenContainer>
  );
}

function Kpi({ value, label, highlight }: { value: number; label: string; highlight?: boolean }) {
  return (
    <View
      className={`flex-1 items-center justify-center gap-gutter-xs rounded-lg border p-gutter-md ${
        highlight
          ? 'border-light-primary/20 bg-light-primary-soft'
          : 'border-light-outline-variant/60 bg-light-surface-container-lowest'
      }`}>
      <Text
        className={`font-headline text-headline-lg ${highlight ? 'text-light-primary' : 'text-light-on-surface'}`}>
        {value}
      </Text>
      <Text
        className={`text-center font-label text-label-sm ${
          highlight ? 'text-light-on-primary-soft' : 'text-light-on-surface-variant'
        }`}>
        {label}
      </Text>
    </View>
  );
}

function ToolRow({
  Icon,
  iconBg,
  title,
  detail,
  onPress,
}: {
  Icon: React.ComponentType<{ size?: number; color?: string }>;
  iconBg: string;
  title: string;
  detail: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      className="flex-row items-center justify-between gap-gutter-md rounded-lg border border-light-outline-variant/60 bg-light-surface-container-lowest p-gutter-lg">
      <View className="flex-1 flex-row items-center gap-gutter-md">
        <View className={`h-10 w-10 items-center justify-center rounded-md ${iconBg}`}>
          <Icon size={22} color={PRIMARY} />
        </View>
        <View className="flex-1">
          <Text className="font-title text-title-md text-light-on-surface">{title}</Text>
          <Text className="font-body text-body-sm text-light-on-surface-variant">{detail}</Text>
        </View>
      </View>
      <AltArrowRightIcon size={20} color="#3F4941" />
    </Pressable>
  );
}
