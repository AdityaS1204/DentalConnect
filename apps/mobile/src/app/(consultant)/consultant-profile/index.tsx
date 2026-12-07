import { getMyConsultantProfile } from '@dc/shared';
import { PenNewSquareIcon } from '@solar-icons/react-native/linear/pen-new-square';
import { Logout2Icon } from '@solar-icons/react-native/linear/logout-2';
import { MapPointIcon } from '@solar-icons/react-native/linear/map-point';
import { MedicalKitIcon } from '@solar-icons/react-native/linear/medical-kit';
import { ShieldCheckIcon } from '@solar-icons/react-native/linear/shield-check';
import { UserIcon } from '@solar-icons/react-native/linear/user';
import { UserIdIcon } from '@solar-icons/react-native/linear/user-id';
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

const BASE = '/consultant-profile';

/** Stitch "Profile & Verification" (consultant). */
export default function ConsultantProfileScreen() {
  const { profile, signOut } = useSession();
  const { value: details, error: loadError } = useFocusedValue(() =>
    supabase ? getMyConsultantProfile(supabase) : Promise.resolve(null),
  );
  const { changePhoto, uploading, error: photoError } = useChangePhoto();
  const status = profile?.status ?? 'incomplete';

  return (
    <ScreenContainer edges={['top']}>
      <ContextualHeader
        title="My Profile"
        backLabel="Back to Consultant Home"
        onBack={() => router.navigate('/consultant-dashboard')}
        action={{
          label: 'Edit profile',
          icon: <PenNewSquareIcon size={22} color="#181D19" />,
          onPress: () => router.push(`${BASE}/professional`),
        }}
      />
      <ScrollView className="flex-1 px-page-margin" contentContainerClassName="gap-section pb-section pt-gutter-xl">
        <FormError message={photoError ?? loadError} />
        <IdentityCard
          name={profile?.full_name ?? 'Specialist'}
          avatarUrl={profile?.avatar_url}
          headline={details?.specialty}
          detail={details?.qualifications}
          status={status}
          onChangePhoto={() => void changePhoto()}
          uploading={uploading}
        />
        <RowGroup
          rows={[
            {
              key: 'professional',
              label: 'Professional Details',
              Icon: UserIdIcon,
              onPress: () => router.push(`${BASE}/professional`),
            },
            {
              key: 'services',
              label: 'Specializations & Services',
              Icon: MedicalKitIcon,
              onPress: () => router.push(`${BASE}/services`),
            },
            {
              key: 'documents',
              label: 'Verification Documents',
              Icon: ShieldCheckIcon,
              trailing: <StatusChip status={status} />,
              onPress: () => router.push(`${BASE}/documents`),
            },
            {
              key: 'locations',
              label: 'Clinic / Service Locations',
              Icon: MapPointIcon,
              onPress: () => router.push(`${BASE}/locations`),
            },
            {
              key: 'about',
              label: 'About Me',
              Icon: UserIcon,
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
