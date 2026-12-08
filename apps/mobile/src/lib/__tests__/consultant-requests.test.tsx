import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { fireEvent, waitFor } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';
import React from 'react';
import { Text } from 'react-native';
import type { ConsultationView } from '@dc/shared';
import * as shared from '@dc/shared';
import ConsultantRequestsLayout from '@/app/(consultant)/consultant-requests/_layout';
import RequestDetailsScreen from '@/app/(consultant)/consultant-requests/[id]';
import ConsultationRequestsScreen from '@/app/(consultant)/consultant-requests/index';

/** Stitch "Consultation Requests" + "Request Details" (specialist). */
const today = new Date();
const base: ConsultationView = {
  id: 'd1',
  clinic_id: 'cl1',
  consultant_id: 'me',
  is_open: false,
  specialty: 'Endodontist',
  treatment: 'Root Canal / Retreatment',
  description: 'Pain in 36 with previous restoration.',
  preferred_at: new Date(2026, 10, 24, 11, 0).toISOString(),
  mode: 'online',
  clinic_address: 'FC Road, Pune',
  status: 'pending',
  created_at: new Date(today.getFullYear(), today.getMonth(), today.getDate(), 10, 14).toISOString(),
  responded_at: null,
  photo_count: 0,
  xray_count: 0,
  clinic_name: 'Advance Dental Clinic',
  clinic_city: 'Pune',
  consultant_name: 'Dr. Me',
  consultant_avatar: null,
  consultant_specialty: 'Endodontist',
  viewer_role: 'consultant',
};
const mockMine: ConsultationView[] = [
  base,
  { ...base, id: 'a1', treatment: 'Implant Planning', specialty: 'Prosthodontist', status: 'accepted', mode: 'onsite', clinic_name: 'Smile Dental Clinic' },
  { ...base, id: 'c1', treatment: 'Trauma Management', status: 'completed', clinic_name: 'Apex Dental Clinic' },
];
const mockOpen: ConsultationView[] = [
  {
    ...base,
    id: 'o1',
    is_open: true,
    consultant_id: null,
    treatment: 'Flap Surgery',
    specialty: 'Periodontist',
    clinic_name: 'City Dental Care',
    mode: 'onsite',
    created_at: new Date(today.getFullYear(), today.getMonth(), today.getDate(), 11, 0).toISOString(),
  },
];

jest.mock('@/lib/supabase', () => ({ supabase: {}, isSupabaseConfigured: true }));
jest.mock('@/lib/case-images', () => ({ fetchCaseAttachments: jest.fn(async () => []) }));
jest.mock('@dc/shared', () => ({
  ...(jest.requireActual('@dc/shared') as object),
  listMyConsultations: jest.fn(async () => mockMine),
  listOpenRequests: jest.fn(async () => mockOpen),
  getConsultation: jest.fn(async (_c: unknown, id: string) => [...mockMine, ...mockOpen].find((r) => r.id === id) ?? null),
  respondToConsultation: jest.fn(async (_c: unknown, _id: string, accept: boolean) => (accept ? 'accepted' : 'pending')),
  completeConsultation: jest.fn(async () => {}),
}));

const respond = shared.respondToConsultation as unknown as jest.Mock;
const complete = shared.completeConsultation as unknown as jest.Mock;
const getOne = shared.getConsultation as unknown as jest.Mock;

const stub = (label: string) => {
  const Screen = () => <Text>{label}</Text>;
  Screen.displayName = label;
  return Screen;
};

const mount = (initialUrl = '/consultant-requests') =>
  renderRouter(
    {
      'consultant-dashboard': stub('HOME'),
      'consultant-requests/_layout': ConsultantRequestsLayout,
      'consultant-requests/index': ConsultationRequestsScreen,
      'consultant-requests/[id]': RequestDetailsScreen,
    },
    { initialUrl },
  );

beforeEach(() => {
  respond.mockClear();
  complete.mockClear();
});

describe('Consultation Requests (specialist)', () => {
  it('New tab merges open requests nearby and direct requests, newest first', async () => {
    const view = await mount();
    await waitFor(() => expect(view.getByRole('tab', { name: 'New (2)' })).toBeTruthy());
    const titles = view.getAllByLabelText(/^Open /).map((n) => n.props.accessibilityLabel);
    expect(titles).toEqual(['Open Flap Surgery', 'Open Root Canal / Retreatment']);
    expect(view.getByText('City Dental Care')).toBeTruthy();
    expect(view.getByText('Received: Today, 10:14 AM')).toBeTruthy();
    expect(view.getAllByText('New')).toHaveLength(2);

    await fireEvent.press(view.getByRole('tab', { name: 'Accepted' }));
    expect(view.getByText('Implant Planning')).toBeTruthy();
    expect(view.queryByText('Flap Surgery')).toBeNull();

    await fireEvent.press(view.getByRole('tab', { name: 'Completed' }));
    expect(view.getByText('Trauma Management')).toBeTruthy();
  });

  it('opens Request Details from a card', async () => {
    const view = await mount();
    await waitFor(() => expect(view.getByLabelText('Open Flap Surgery')).toBeTruthy());
    await fireEvent.press(view.getByLabelText('Open Flap Surgery'));
    expect(view.getPathname()).toBe('/consultant-requests/o1');
  });
});

describe('Request Details (specialist)', () => {
  it('open request: explains first-to-accept, shows the clinic address for on-site, accepts', async () => {
    const view = await mount('/consultant-requests/o1');
    await waitFor(() => expect(view.getByText('Request Details')).toBeTruthy());
    await waitFor(() => expect(view.getByText('Flap Surgery')).toBeTruthy());
    expect(view.getByText(/The first specialist to accept takes the case/)).toBeTruthy();
    expect(view.getByText('On-site (Clinic Visit)')).toBeTruthy();
    expect(view.getByText('FC Road, Pune')).toBeTruthy();

    await fireEvent.press(view.getByText('Accept Case'));
    await waitFor(() => expect(respond).toHaveBeenCalledWith({}, 'o1', true));
  });

  it('online direct request hides the address until accepted; Decline goes back', async () => {
    const view = await mount('/consultant-requests/d1');
    await waitFor(() => expect(view.getByText('Online Consultation')).toBeTruthy());
    expect(view.queryByText('FC Road, Pune')).toBeNull();
    expect(view.queryByText(/first specialist to accept/)).toBeNull();

    await fireEvent.press(view.getByText('Decline'));
    await waitFor(() => expect(respond).toHaveBeenCalledWith({}, 'd1', false));
  });

  it('shows the server error when someone else accepted first', async () => {
    respond.mockRejectedValueOnce(new Error('Another specialist has already accepted this request') as never);
    const view = await mount('/consultant-requests/o1');
    await waitFor(() => expect(view.getByText('Accept Case')).toBeTruthy());
    getOne.mockResolvedValueOnce(null as never);
    await fireEvent.press(view.getByText('Accept Case'));
    await waitFor(() => expect(view.getByText('Request no longer available')).toBeTruthy());
  });

  it('accepted case can be marked completed', async () => {
    const view = await mount('/consultant-requests/a1');
    await waitFor(() => expect(view.getByText('Mark as Completed')).toBeTruthy());
    expect(view.getAllByText('Smile Dental Clinic')).toHaveLength(2); // header + location
    expect(view.queryByText('Accept Case')).toBeNull();
    await fireEvent.press(view.getByText('Mark as Completed'));
    await waitFor(() => expect(complete).toHaveBeenCalledWith({}, 'a1'));
  });
});
