import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, fireEvent, waitFor } from '@testing-library/react-native';
import { useLocalSearchParams } from 'expo-router';
import { renderRouter } from 'expo-router/testing-library';
import React from 'react';
import { Text } from 'react-native';
import ClinicLayout from '@/app/(clinic)/_layout';
import ClinicDashboardScreen from '@/app/(clinic)/clinic-dashboard';
import ConsultantLayout from '@/app/(consultant)/_layout';
import ConsultantDashboardScreen from '@/app/(consultant)/consultant-dashboard';

/**
 * Renders the real clinic / consultant tab shells and Home dashboards (Stitch
 * "Clinic Home Dashboard" / "Consultant Home Dashboard") through the router.
 */
const mockProfile: { full_name: string; role: string; status: string; mobile: string } = {
  full_name: 'Dr. Vikas Singh',
  role: 'consultant',
  status: 'verified',
  mobile: '9876543210',
};
const mockSignOut = jest.fn(async () => {});

jest.mock('@/lib/supabase', () => ({ supabase: {}, isSupabaseConfigured: true }));
// jest-expo's native stub for expo-notifications can't serve the last tap response.
jest.mock('@/lib/notifications', () => ({
  NotificationTapHandler: () => null,
  setAppBadge: async () => {},
  notificationHref: () => null,
}));
jest.mock('@/lib/auth-context', () => ({
  useSession: () => ({ profile: mockProfile, signOut: mockSignOut }),
}));
jest.mock('@/lib/use-available-now', () => ({
  useAvailableNow: () => ({ active: false, expiresAt: null, isLoading: false, busy: false, error: null, toggle: jest.fn() }),
}));
jest.mock('@dc/shared', () => ({
  ...(jest.requireActual('@dc/shared') as object),
  getMyClinicSummary: jest.fn(async () => ({ clinicName: 'Advance Dental Clinic', city: 'Pune' })),
  getMyConsultantSummary: jest.fn(async () => ({ specialty: 'Endodontist', city: 'Pune' })),
  searchConsultants: jest.fn(async () => [{ id: 'a' }, { id: 'b' }, { id: 'c' }]),
  countSavedConsultants: jest.fn(async () => 2),
  listMyConsultations: jest.fn(async () => []),
  listOpenRequests: jest.fn(async () => []),
  listMyReactions: jest.fn(async () => []),
}));

function SearchStub() {
  const { specialty } = useLocalSearchParams<{ specialty?: string }>();
  return <Text>{`SEARCH:${specialty ?? 'all'}`}</Text>;
}

const stub = (label: string) => {
  const Screen = () => <Text>{label}</Text>;
  Screen.displayName = label;
  return Screen;
};

describe('clinic home shell', () => {
  beforeEach(() => {
    mockProfile.role = 'clinic';
    mockProfile.full_name = 'Owner Name';
  });

  const mount = () =>
    renderRouter(
      {
        '(clinic)/_layout': ClinicLayout,
        '(clinic)/clinic-dashboard': ClinicDashboardScreen,
        '(clinic)/clinic-search': SearchStub,
        '(clinic)/clinic-requests': stub('REQUESTS'),
        '(clinic)/clinic-profile': stub('PROFILE'),
      },
      { initialUrl: '/clinic-dashboard' },
    );

  it('shows the clinic name and city from the clinic profile', async () => {
    const view = await mount();
    await waitFor(() => expect(view.getByText('Advance Dental Clinic')).toBeTruthy());
    await waitFor(() => expect(view.getByText('3 verified near Pune')).toBeTruthy());
    expect(view.getByText('2 specialists')).toBeTruthy();
    expect(view.getByText('No upcoming visits')).toBeTruthy();
  });

  it('renders the four Stitch tabs and switches to Requests', async () => {
    const view = await mount();
    for (const tab of ['Home', 'Search', 'Requests', 'Profile']) {
      expect(view.getAllByText(tab).length).toBeGreaterThan(0);
    }
    await act(async () => fireEvent.press(view.getAllByText('Requests').at(-1)!));
    expect(view.getPathname()).toBe('/clinic-requests');
  });

  it('a specialty shortcut opens search filtered by that specialty', async () => {
    const view = await mount();
    await act(async () => fireEvent.press(view.getByLabelText('Periodontist')));
    expect(view.getPathname()).toBe('/clinic-search');
    expect(view.getByText('SEARCH:Periodontist')).toBeTruthy();
  });
});

describe('consultant home shell', () => {
  beforeEach(() => {
    mockProfile.role = 'consultant';
    mockProfile.full_name = 'Dr. Vikas Singh';
  });

  const mount = () =>
    renderRouter(
      {
        '(consultant)/_layout': ConsultantLayout,
        '(consultant)/consultant-dashboard': ConsultantDashboardScreen,
        '(consultant)/consultant-requests': stub('REQUESTS'),
        '(consultant)/consultant-availability': stub('AVAILABILITY'),
        '(consultant)/consultant-profile': stub('PROFILE'),
      },
      { initialUrl: '/consultant-dashboard' },
    );

  it('shows name, verified badge, specialty/city, initials and zeroed KPIs', async () => {
    const view = await mount();
    expect(view.getByText('Dr. Vikas Singh')).toBeTruthy();
    expect(view.getByLabelText('Verified')).toBeTruthy();
    expect(view.getByText('VS')).toBeTruthy();
    await waitFor(() => expect(view.getByText('Endodontist · Pune')).toBeTruthy());
    expect(view.getByText('New Requests')).toBeTruthy();
    expect(view.getAllByText('0')).toHaveLength(3);
  });

  it('"View Consultation Requests" and "My Availability" navigate to their tabs', async () => {
    const view = await mount();
    await act(async () => fireEvent.press(view.getByText('View Consultation Requests')));
    expect(view.getPathname()).toBe('/consultant-requests');

    await act(async () => fireEvent.press(view.getAllByText('Home').at(-1)!));
    await act(async () => fireEvent.press(view.getByText('My Availability')));
    expect(view.getPathname()).toBe('/consultant-availability');
  });
});
