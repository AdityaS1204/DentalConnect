import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, fireEvent, waitFor } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';
import React from 'react';
import { Text } from 'react-native';
import * as shared from '@dc/shared';
import ClinicSearchLayout from '@/app/(clinic)/clinic-search/_layout';
import ConsultantPublicProfileRoute from '@/app/(clinic)/clinic-search/[id]';
import FindConsultantRoute from '@/app/(clinic)/clinic-search/index';

/** Stitch "Search & Filter Consultants" + "Consultant Profile" (clinic side). */
const mockRows = [
  {
    id: 'c1',
    full_name: 'Dr. Rahul Mehta',
    avatar_url: null,
    specialty: 'Endodontist',
    qualifications: 'BDS, MDS (Endodontics)',
    experience_years: 8,
    consultation_modes: ['Online case consultation', 'On-site clinic visit'],
    current_city: 'Pune',
    distance_km: 3.2,
    available_now: false,
    nearby_now: false,
    is_saved: false,
  },
  {
    id: 'c2',
    full_name: 'Dr. Priya Nair',
    avatar_url: null,
    specialty: 'Periodontist',
    qualifications: 'BDS, MDS',
    experience_years: 10,
    consultation_modes: ['Online case consultation'],
    current_city: 'Pune',
    distance_km: null,
    available_now: true,
    nearby_now: true,
    is_saved: true,
  },
];

jest.mock('@/lib/supabase', () => ({ supabase: {}, isSupabaseConfigured: true }));
let mockAvailability: { hours: { weekday: number; start_minute: number; end_minute: number }[]; time_off: string[] } = {
  hours: [],
  time_off: [],
};

jest.mock('@dc/shared', () => ({
  ...(jest.requireActual('@dc/shared') as object),
  getConsultantAvailability: jest.fn(async () => mockAvailability),
  getMyClinicSummary: jest.fn(async () => ({ clinicName: 'Advance Dental', city: 'Pune' })),
  searchConsultants: jest.fn(async () => mockRows),
  getConsultantPublic: jest.fn(async () => ({
    ...mockRows[0],
    services: ['Root canal treatment', 'Re-RCT'],
    bio: 'Microscopic RCT specialist.',
    travel_radius_km: 20,
  })),
  saveConsultant: jest.fn(async () => {}),
  unsaveConsultant: jest.fn(async () => {}),
}));

const search = shared.searchConsultants as unknown as jest.Mock;
const save = shared.saveConsultant as unknown as jest.Mock;
const unsave = shared.unsaveConsultant as unknown as jest.Mock;

const stub = (label: string) => {
  const Screen = () => <Text>{label}</Text>;
  Screen.displayName = label;
  return Screen;
};

const mount = (initialUrl = '/clinic-search') =>
  renderRouter(
    {
      'clinic-dashboard': stub('HOME'),
      'clinic-search/_layout': ClinicSearchLayout,
      'clinic-search/index': FindConsultantRoute,
      'clinic-search/[id]': ConsultantPublicProfileRoute,
      'clinic-requests/new': stub('NEW REQUEST'),
    },
    { initialUrl },
  );

beforeEach(() => {
  search.mockClear();
  save.mockClear();
  unsave.mockClear();
});

describe('Find a Consultant', () => {
  it('lists results nearest-first with Stitch card details', async () => {
    const view = await mount();
    await waitFor(() => expect(view.getByText('2 Consultants Found')).toBeTruthy());
    expect(view.getByText('Sorted by Nearest')).toBeTruthy();
    expect(view.getByText('Endodontist · 3.2 km · 8 yrs exp')).toBeTruthy();
    // City-matched specialist (no coordinates) shows the city instead of a distance.
    expect(view.getByText('Periodontist · Pune · 10 yrs exp')).toBeTruthy();
    expect(view.getByText('Nearby now')).toBeTruthy();
    expect(view.getAllByText('Online')).toHaveLength(2);
    expect(view.getAllByText('On-site')).toHaveLength(1);
    expect(view.getByText('Pune · 35 km')).toBeTruthy();
  });

  it('applies the specialty from the Home shortcut', async () => {
    const view = await mount('/clinic-search?specialty=Periodontist');
    await waitFor(() => expect(search).toHaveBeenCalled());
    expect(search.mock.calls[0]![1]).toMatchObject({ specialty: 'Periodontist', radiusKm: 35 });
    expect(view.getByLabelText('Periodontist')).toBeTruthy();
  });

  it('"Available now" filter re-queries with availableOnly', async () => {
    const view = await mount();
    await waitFor(() => expect(search).toHaveBeenCalled());
    await act(async () => fireEvent.press(view.getByLabelText('Available now')));
    await waitFor(() =>
      expect(search.mock.calls.at(-1)![1]).toMatchObject({ availableOnly: true }),
    );
  });

  it('bookmark toggles saved state optimistically', async () => {
    const view = await mount();
    await waitFor(() => expect(view.getByLabelText('Bookmark Dr. Rahul Mehta')).toBeTruthy());
    await act(async () => fireEvent.press(view.getByLabelText('Bookmark Dr. Rahul Mehta')));
    expect(save).toHaveBeenCalledWith({}, 'c1');
    expect(view.getByLabelText('Bookmarked Dr. Rahul Mehta')).toBeTruthy();

    await act(async () => fireEvent.press(view.getByLabelText('Bookmarked Dr. Priya Nair')));
    expect(unsave).toHaveBeenCalledWith({}, 'c2');
  });

  it('shows an empty state', async () => {
    search.mockResolvedValueOnce([] as never);
    const view = await mount();
    await waitFor(() => expect(view.getByText('No specialists found')).toBeTruthy());
  });

  it('opens the specialist profile', async () => {
    const view = await mount();
    await waitFor(() => expect(view.getByLabelText('Open Dr. Rahul Mehta')).toBeTruthy());
    await act(async () => fireEvent.press(view.getByLabelText('Open Dr. Rahul Mehta')));
    expect(view.getPathname()).toBe('/clinic-search/c1');
  });
});

describe('Consultant Profile', () => {
  it('renders the hero, About tab and switches to Services', async () => {
    const view = await mount('/clinic-search/c1');
    await waitFor(() => expect(view.getByText('Dr. Rahul Mehta')).toBeTruthy());
    expect(view.getByText('BDS, MDS (Endodontics) · 8 yrs exp')).toBeTruthy();
    expect(view.getByText('3.2 km away')).toBeTruthy();
    expect(view.getByText('Clinical Focus')).toBeTruthy();
    expect(view.getByText('Microscopic RCT specialist.')).toBeTruthy();
    expect(view.getByText('Primary practice hub')).toBeTruthy();
    expect(view.getByText('Travels up to 20 km')).toBeTruthy();

    await act(async () => fireEvent.press(view.getByText('Services')));
    expect(view.getByText('Root canal treatment')).toBeTruthy();
    expect(view.getByText('Re-RCT')).toBeTruthy();
  });

  it('About shows weekly hours and days off', async () => {
    mockAvailability = {
      hours: [
        { weekday: 3, start_minute: 1020, end_minute: 1200 },
        { weekday: 1, start_minute: 1020, end_minute: 1200 },
      ],
      time_off: ['2099-12-24'],
    };
    const view = await mount('/clinic-search/c1');
    await waitFor(() => expect(view.getByText('Availability')).toBeTruthy());
    expect(view.getByText('Mon, Wed')).toBeTruthy();
    expect(view.getByText('5:00 PM – 8:00 PM')).toBeTruthy();
    expect(view.getByText(/^Away: .* 24 Dec$/)).toBeTruthy();
    mockAvailability = { hours: [], time_off: [] };
  });

  it('hides Availability when the specialist set none', async () => {
    const view = await mount('/clinic-search/c1');
    await waitFor(() => expect(view.getByText('Clinical Focus')).toBeTruthy());
    expect(view.queryByText('Availability')).toBeNull();
  });

  it('Save in the action bar bookmarks the specialist', async () => {
    const view = await mount('/clinic-search/c1');
    await waitFor(() => expect(view.getByLabelText('Save')).toBeTruthy());
    await act(async () => fireEvent.press(view.getByLabelText('Save')));
    expect(save).toHaveBeenCalledWith({}, 'c1');
    expect(view.getByText('Saved')).toBeTruthy();
  });

  it('Request Consultation opens a direct request form for this specialist', async () => {
    const view = await mount('/clinic-search/c1');
    await waitFor(() => expect(view.getByText('Request Consultation')).toBeTruthy());
    await act(async () => fireEvent.press(view.getByText('Request Consultation')));
    expect(view.getPathname()).toBe('/clinic-requests/new');
    expect(view.getSearchParams()).toMatchObject({ consultantId: 'c1' });
  });
});
