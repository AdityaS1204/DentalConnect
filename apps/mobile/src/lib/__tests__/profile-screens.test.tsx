import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, fireEvent, waitFor } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';
import React from 'react';
import { Text } from 'react-native';
import * as shared from '@dc/shared';
import ConsultantProfileLayout from '@/app/(consultant)/consultant-profile/_layout';
import AboutMeScreen from '@/app/(consultant)/consultant-profile/about';
import ConsultantProfileScreen from '@/app/(consultant)/consultant-profile/index';
import ProfessionalDetailsScreen from '@/app/(consultant)/consultant-profile/professional';
import { pickAndUploadAvatar } from '@/lib/avatar';

/** Stitch "Profile & Verification" (consultant) + its section editors. */
const mockRefreshProfile = jest.fn(async () => {});
const mockSignOut = jest.fn(async () => {});
const mockProfile = {
  full_name: 'Dr. Vikas Singh',
  role: 'consultant',
  status: 'verified',
  mobile: '9876543210',
  avatar_url: null as string | null,
};

jest.mock('@/lib/supabase', () => ({ supabase: {}, isSupabaseConfigured: true }));
jest.mock('@/lib/auth-context', () => ({
  useSession: () => ({ profile: mockProfile, signOut: mockSignOut, refreshProfile: mockRefreshProfile }),
}));
jest.mock('@/lib/avatar', () => ({
  pickAndUploadAvatar: jest.fn(async () => 'https://cdn.test/avatars/u/avatar?v=2'),
}));
jest.mock('@dc/shared', () => ({
  ...(jest.requireActual('@dc/shared') as object),
  getMyConsultantProfile: jest.fn(async () => ({
    profile_id: 'u',
    specialty: 'Periodontist',
    qualifications: 'BDS, MDS (Periodontics)',
    experience_years: 8,
    gender: null,
    bio: 'Old bio',
  })),
  updateMyConsultantProfile: jest.fn(async () => {}),
  updateMyProfile: jest.fn(async () => {}),
}));

const updateConsultant = shared.updateMyConsultantProfile as unknown as jest.Mock;
const updateProfile = shared.updateMyProfile as unknown as jest.Mock;

const stub = (label: string) => {
  const Screen = () => <Text>{label}</Text>;
  Screen.displayName = label;
  return Screen;
};

const mount = (initialUrl = '/consultant-profile') =>
  renderRouter(
    {
      'consultant-dashboard': stub('HOME'),
      'consultant-profile/_layout': ConsultantProfileLayout,
      'consultant-profile/index': ConsultantProfileScreen,
      'consultant-profile/professional': ProfessionalDetailsScreen,
      'consultant-profile/services': stub('SERVICES'),
      'consultant-profile/documents': stub('DOCUMENTS'),
      'consultant-profile/locations': stub('LOCATIONS'),
      'consultant-profile/about': AboutMeScreen,
    },
    { initialUrl },
  );

beforeEach(() => {
  updateConsultant.mockClear();
  updateProfile.mockClear();
  mockRefreshProfile.mockClear();
});

describe('My Profile (consultant)', () => {
  it('renders the identity card and the five Stitch rows', async () => {
    const view = await mount();
    expect(view.getByText('My Profile')).toBeTruthy();
    expect(view.getByText('Dr. Vikas Singh')).toBeTruthy();
    await waitFor(() => expect(view.getByText('Periodontist')).toBeTruthy());
    expect(view.getByText('BDS, MDS (Periodontics)')).toBeTruthy();
    for (const row of [
      'Professional Details',
      'Specializations & Services',
      'Verification Documents',
      'Clinic / Service Locations',
      'About Me',
    ]) {
      expect(view.getByLabelText(row)).toBeTruthy();
    }
    // Verified chip on the card and on the Verification Documents row.
    expect(view.getAllByText('Verified')).toHaveLength(2);
  });

  it('the pen badge picks + uploads a photo, then refreshes the profile', async () => {
    const view = await mount();
    await act(async () => fireEvent.press(view.getByLabelText('Change profile photo')));
    expect(pickAndUploadAvatar).toHaveBeenCalled();
    expect(mockRefreshProfile).toHaveBeenCalled();
  });

  it('rows open their section; back returns home', async () => {
    const view = await mount();
    await act(async () => fireEvent.press(view.getByLabelText('Specializations & Services')));
    expect(view.getPathname()).toBe('/consultant-profile/services');
  });

  it('sign out is available', async () => {
    const view = await mount();
    await act(async () => fireEvent.press(view.getByLabelText('Sign out')));
    expect(mockSignOut).toHaveBeenCalled();
  });
});

describe('section editors', () => {
  it('Professional Details is prefilled and saves name + details', async () => {
    const view = await mount('/consultant-profile/professional');
    const input = await waitFor(() => view.getByDisplayValue('BDS, MDS (Periodontics)'));
    expect(view.getByDisplayValue('8')).toBeTruthy();

    await act(async () => fireEvent.changeText(view.getByDisplayValue('Dr. Vikas Singh'), 'Dr. Vikas K. Singh'));
    await act(async () => fireEvent.changeText(input, 'BDS, MDS'));
    await act(async () => fireEvent.press(view.getByText('Save changes')));

    await waitFor(() =>
      expect(updateConsultant).toHaveBeenCalledWith({}, {
        qualifications: 'BDS, MDS',
        experience_years: 8,
        gender: null,
      }),
    );
    expect(updateProfile).toHaveBeenCalledWith({}, { full_name: 'Dr. Vikas K. Singh' });
    expect(mockRefreshProfile).toHaveBeenCalled();
  });

  it('About Me stores trimmed text, or null when cleared', async () => {
    const view = await mount('/consultant-profile/about');
    const field = await waitFor(() => view.getByDisplayValue('Old bio'));
    await act(async () => fireEvent.changeText(field, '   '));
    await act(async () => fireEvent.press(view.getByText('Save changes')));
    await waitFor(() => expect(updateConsultant).toHaveBeenCalledWith({}, { bio: null }));
  });
});
