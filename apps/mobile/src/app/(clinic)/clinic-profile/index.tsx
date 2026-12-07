import { getMyClinicProfile } from '@dc/shared';
import { HospitalIcon } from '@solar-icons/react-native/linear/hospital';
import { InfoCircleIcon } from '@solar-icons/react-native/linear/info-circle';
import { Logout2Icon } from '@solar-icons/react-native/linear/logout-2';
import { MapPointIcon } from '@solar-icons/react-native/linear/map-point';
import { MedicalKitIcon } from '@solar-icons/react-native/linear/medical-kit';
import { PenNewSquareIcon } from '@solar-icons/react-native/linear/pen-new-square';
import { ShieldCheckIcon } from '@solar-icons/react-native/linear/shield-check';
import { router } from 'expo-router';
import React from 'react';
import { ScrollView } from 'react-native';
import {
  ContextualHeader,
  IdentityCard,
  RowGroup,
  StatusChip,
  useChangePhoto,
  useFocusedValue,
} from '@/components/profile';
import { FormError, ScreenContainer } from '@/components/ui';
import { useSession } from '@/lib/auth-context';
import { supabase } from '@/lib/supabase';

const BASE = '/clinic-profile';

/** Stitch "Profile & Verification", adapted for clinics (same layout, clinic sections). */
export default function ClinicProfileScreen() {
  const { profile, signOut } = useSession();
  const { value: clinic, error: loadError } = useFocusedValue(() =>
    supabase ? getMyClinicProfile(supabase) : Promise.resolve(null),
  );
  const { changePhoto, uploading, error: photoError } = useChangePhoto();
  const status = profile?.status ?? 'incomplete';

  return (
    <ScreenContainer edges={['top']}>
      <ContextualHeader
        title="My Profile"
        backLabel="Back to Clinic Home"
        onBack={() => router.navigate('/clinic-dashboard')}
        action={{
          label: 'Edit profile',
          icon: <PenNewSquareIcon size={22} color="#181D19" />,
          onPress: () => router.push(`${BASE}/details`),
        }}
      />
      <ScrollView className="flex-1 px-page-margin" contentContainerClassName="gap-section pb-section pt-gutter-xl">
        <FormError message={photoError ?? loadError} />
        <IdentityCard
          name={clinic?.clinic_name ?? profile?.full_name ?? 'Your clinic'}
          avatarUrl={profile?.avatar_url}
          headline={clinic?.city}
          detail={clinic?.owner_dentist_name}
          status={status}
          onChangePhoto={() => void changePhoto()}
          uploading={uploading}
        />
        <RowGroup
          rows={[
            {
              key: 'details',
              label: 'Clinic Details',
              Icon: HospitalIcon,
              onPress: () => router.push(`${BASE}/details`),
            },
            {
              key: 'equipment',
              label: 'Equipment & Facilities',
              Icon: MedicalKitIcon,
              onPress: () => router.push(`${BASE}/equipment`),
            },
            {
              key: 'documents',
              label: 'Verification Documents',
              Icon: ShieldCheckIcon,
              trailing: <StatusChip status={status} />,
              onPress: () => router.push(`${BASE}/documents`),
            },
            {
              key: 'location',
              label: 'Clinic Location',
              Icon: MapPointIcon,
              onPress: () => router.push(`${BASE}/location`),
            },
            {
              key: 'about',
              label: 'About the Clinic',
              Icon: InfoCircleIcon,
              onPress: () => router.push(`${BASE}/about`),
            },
          ]}
        />
        <RowGroup
          rows={[
            { key: 'signout', label: 'Sign out', Icon: Logout2Icon, danger: true, onPress: () => void signOut() },
          ]}
        />
      </ScrollView>
    </ScreenContainer>
  );
}
