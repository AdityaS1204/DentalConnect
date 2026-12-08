import {
  countSavedConsultants,
  formatRelativeDay,
  getMyClinicSummary,
  listMyConsultations,
  MODE_LABEL,
  nextUpcomingConsultation,
  searchConsultants,
} from '@dc/shared';
import { AltArrowRightIcon } from '@solar-icons/react-native/linear/alt-arrow-right';
import { BookmarkIcon } from '@solar-icons/react-native/linear/bookmark';
import { CalendarIcon } from '@solar-icons/react-native/linear/calendar';
import { DnaIcon } from '@solar-icons/react-native/linear/dna';
import { DocumentAddIcon } from '@solar-icons/react-native/linear/document-add';
import { HealthIcon } from '@solar-icons/react-native/linear/health';
import { ScissorsIcon } from '@solar-icons/react-native/linear/scissors';
import { StethoscopeIcon } from '@solar-icons/react-native/linear/stethoscope';
import { UserSearchIcon } from '@solar-icons/react-native/linear/user-search';
import { router } from 'expo-router';
import React from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { AppHeader, useAsyncValue } from '@/components/home';
import { useFocusedValue } from '@/components/profile';
import { ScreenContainer } from '@/components/ui';
import { useSession } from '@/lib/auth-context';
import { supabase } from '@/lib/supabase';

const PRIMARY = '#006A3B';

/** Stitch "Browse by Specialty" shortcuts → full specialty names used in search. */
const SPECIALTIES = [
  { label: 'Endo', specialty: 'Endodontist', Icon: StethoscopeIcon },
  { label: 'Perio', specialty: 'Periodontist', Icon: HealthIcon },
  { label: 'Surgery', specialty: 'Oral & Maxillofacial Surgeon', Icon: ScissorsIcon },
  { label: 'Prostho', specialty: 'Prosthodontist', Icon: DnaIcon },
] as const;

const goSearch = (specialty?: string) =>
  router.navigate(specialty ? { pathname: '/clinic-search', params: { specialty } } : '/clinic-search');
const goRequests = () => router.navigate('/clinic-requests');
const goNewRequest = () => router.push('/clinic-requests/new');
const openConsultation = (id: string) => router.push({ pathname: '/clinic-requests/[id]', params: { id } });

/** Stitch "Clinic Home Dashboard". */
export default function ClinicDashboardScreen() {
  const { profile } = useSession();
  const { value: clinic } = useAsyncValue(() =>
    supabase ? getMyClinicSummary(supabase) : Promise.resolve(null),
  );

  // Refreshed on focus so saving a specialist / sending a request updates the tiles.
  const { value: stats } = useFocusedValue(async () => {
    if (!supabase) return null;
    const [nearby, saved, consults] = await Promise.all([
      searchConsultants(supabase, {}),
      countSavedConsultants(supabase),
      listMyConsultations(supabase),
    ]);
    const active = consults.filter((c) => c.status === 'pending' || c.status === 'accepted').length;
    return { nearby: nearby.length, saved, active, upcoming: nextUpcomingConsultation(consults) };
  });

  const clinicName = clinic?.clinicName ?? profile?.full_name ?? 'Your clinic';
  const where = clinic?.city ? `near ${clinic.city}` : 'near you';
  const nearCity = stats ? `${stats.nearby} verified ${where}` : `Verified specialists ${where}`;
  const savedDetail = !stats?.saved
    ? 'No saved specialists'
    : `${stats.saved} ${stats.saved === 1 ? 'specialist' : 'specialists'}`;
  const consultsDetail = !stats?.active
    ? 'No active cases'
    : `${stats.active} active ${stats.active === 1 ? 'case' : 'cases'}`;
  const upcoming = stats?.upcoming ?? null;

  return (
    <ScreenContainer edges={['top']}>
      <AppHeader roleLabel="Clinic" />
      <ScrollView className="flex-1 px-page-margin" contentContainerClassName="gap-section pb-section pt-gutter-lg">
        {/* Greeting */}
        <View className="gap-gutter-xs">
          <Text className="font-label text-label-md text-light-on-surface-variant">Welcome back</Text>
          <Text className="font-headline text-display-lg-mobile text-light-on-surface">{clinicName}</Text>
        </View>

        {/* Primary action hero + secondary action */}
        <View className="flex-row gap-gutter-md">
          <Pressable
            onPress={() => goSearch()}
            accessibilityRole="button"
            className="flex-1 justify-between gap-gutter-lg rounded-lg bg-light-primary p-gutter-lg">
            <View className="h-10 w-10 items-center justify-center rounded-full bg-light-on-primary/15">
              <UserSearchIcon size={24} color="#FFFFFF" />
            </View>
            <View className="gap-gutter-xs">
              <Text className="font-headline text-title-md text-light-on-primary">Find Specialist</Text>
              <Text className="font-body text-body-sm text-light-on-primary/80">{nearCity}</Text>
            </View>
          </Pressable>
          <Pressable
            onPress={goNewRequest}
            accessibilityRole="button"
            className="flex-1 justify-between gap-gutter-lg rounded-lg border border-light-outline-variant/60 bg-light-surface-container-lowest p-gutter-lg">
            <View className="h-10 w-10 items-center justify-center rounded-full bg-light-primary-soft">
              <DocumentAddIcon size={24} color="#00391D" />
            </View>
            <View className="gap-gutter-xs">
              <Text className="font-headline text-title-md text-light-on-surface">New Request</Text>
              <Text className="font-body text-body-sm text-light-on-surface-variant">
                Share X-rays &amp; notes
              </Text>
            </View>
          </Pressable>
        </View>

        {/* Activity summary strip */}
        <View className="flex-row gap-gutter-md">
          <SummaryTile Icon={CalendarIcon} title="My Consults" detail={consultsDetail} onPress={goRequests} />
          <SummaryTile Icon={BookmarkIcon} title="Saved" detail={savedDetail} onPress={() => goSearch()} />
        </View>

        {/* Browse by specialty */}
        <View className="gap-gutter-md">
          <View className="flex-row items-center justify-between">
            <Text className="font-headline text-title-lg text-light-on-surface">Browse by Specialty</Text>
            <Pressable onPress={() => goSearch()} accessibilityRole="button" hitSlop={8}>
              <Text className="font-label text-label-md text-light-primary">View all</Text>
            </Pressable>
          </View>
          <View className="flex-row gap-gutter-sm">
            {SPECIALTIES.map(({ label, specialty, Icon }) => (
              <Pressable
                key={label}
                onPress={() => goSearch(specialty)}
                accessibilityRole="button"
                accessibilityLabel={specialty}
                className="flex-1 items-center gap-gutter-sm rounded-lg border border-light-outline-variant/50 bg-light-surface-container-lowest px-gutter-xs py-gutter-md">
                <View className="h-10 w-10 items-center justify-center rounded-full bg-light-primary-soft">
                  <Icon size={20} color={PRIMARY} />
                </View>
                <Text className="text-center font-label text-label-md text-light-on-surface">{label}</Text>
              </Pressable>
            ))}
          </View>
        </View>

        {/* Upcoming visit (empty until consultations exist) */}
        <View className="gap-gutter-md">
          <Text className="font-headline text-title-lg text-light-on-surface">Upcoming Visit</Text>
          {upcoming ? (
            <Pressable
              onPress={() => openConsultation(upcoming.id)}
              accessibilityRole="button"
              className="flex-row items-center justify-between gap-gutter-md rounded-lg border border-light-outline-variant/60 bg-light-surface-container-lowest p-gutter-lg">
              <View className="flex-1 gap-0.5">
                <Text className="font-title text-title-md text-light-on-surface">{upcoming.treatment}</Text>
                <Text className="font-body text-body-sm text-light-on-surface-variant">
                  {upcoming.consultant_name ?? upcoming.specialty}
                </Text>
                <Text className="font-mono text-mono-sm text-light-on-surface-variant">
                  {formatRelativeDay(new Date(upcoming.preferred_at))} · {MODE_LABEL[upcoming.mode]}
                </Text>
              </View>
              <AltArrowRightIcon size={20} color="#3F4941" />
            </Pressable>
          ) : (
            <Pressable
              onPress={() => goSearch()}
              accessibilityRole="button"
              className="flex-row items-center justify-between gap-gutter-md rounded-lg border border-dashed border-light-outline-variant bg-light-surface-container-lowest p-gutter-lg">
              <View className="flex-1 gap-0.5">
                <Text className="font-title text-title-md text-light-on-surface">No upcoming visits</Text>
                <Text className="font-body text-body-sm text-light-on-surface-variant">
                  Find a specialist to book your first consultation.
                </Text>
              </View>
              <AltArrowRightIcon size={20} color="#3F4941" />
            </Pressable>
          )}
        </View>
      </ScrollView>
    </ScreenContainer>
  );
}

function SummaryTile({
  Icon,
  title,
  detail,
  onPress,
}: {
  Icon: React.ComponentType<{ size?: number; color?: string }>;
  title: string;
  detail: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      className="flex-1 flex-row items-center gap-gutter-md rounded-lg border border-light-outline-variant/60 bg-light-surface-container-lowest p-gutter-md">
      <View className="h-9 w-9 items-center justify-center rounded-md bg-light-surface-container-low">
        <Icon size={20} color={PRIMARY} />
      </View>
      <View className="flex-1">
        <Text className="font-title text-title-sm text-light-on-surface">{title}</Text>
        <Text className="font-body text-body-sm text-light-on-surface-variant">{detail}</Text>
      </View>
    </Pressable>
  );
}
