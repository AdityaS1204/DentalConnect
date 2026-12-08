import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { fireEvent, waitFor } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';
import React from 'react';
import { Text } from 'react-native';
import { formatTime, type ConsultationView, type RequestReaction } from '@dc/shared';
import * as shared from '@dc/shared';
import ClinicRequestsLayout from '@/app/(clinic)/clinic-requests/_layout';
import ConsultationDetailsScreen from '@/app/(clinic)/clinic-requests/[id]';
import MyConsultationsScreen from '@/app/(clinic)/clinic-requests/index';
import NewConsultationRoute from '@/app/(clinic)/clinic-requests/new';
import { dateOptions, slotOptions } from '@/components/consultations';
import * as caseImages from '@/lib/case-images';

/** Stitch "My Consultation Requests", "Consultation Request Form", "Consultation Details" (clinic). */
const base: ConsultationView = {
  id: 'r1',
  clinic_id: 'cl',
  consultant_id: 'sp1',
  is_open: false,
  specialty: 'Endodontist',
  treatment: 'Root Canal / Retreatment',
  description: 'Pain in 36 with previous restoration.',
  preferred_at: new Date(2026, 10, 24, 11, 0).toISOString(),
  mode: 'online',
  clinic_address: 'Advance Dental Clinic, FC Road, Pune',
  status: 'pending',
  created_at: new Date(2026, 10, 20, 10, 0).toISOString(),
  responded_at: null,
  photo_count: 0,
  xray_count: 0,
  clinic_name: 'Advance Dental Clinic',
  clinic_city: 'Pune',
  consultant_name: 'Dr. Rahul Mehta',
  consultant_avatar: null,
  consultant_specialty: 'Endodontist',
  viewer_role: 'clinic',
};
const mockRows: ConsultationView[] = [
  base,
  {
    ...base,
    id: 'r2',
    treatment: 'Flap Surgery',
    specialty: 'Periodontist',
    status: 'accepted',
    mode: 'onsite',
    consultant_name: 'Dr. Priya Nair',
    consultant_specialty: 'Periodontist',
  },
  {
    ...base,
    id: 'r3',
    treatment: 'Implant Planning',
    specialty: 'Prosthodontist',
    is_open: true,
    consultant_id: null,
    consultant_name: null,
    consultant_specialty: null,
  },
];

let mockReactions: RequestReaction[] = [];

jest.mock('@/lib/supabase', () => ({ supabase: {}, isSupabaseConfigured: true }));
jest.mock('@/lib/case-images', () => ({
  pickCaseImages: jest.fn(async () => ({
    images: [{ uri: 'file:///x1.jpg', mimeType: 'image/jpeg' }],
    skipped: null,
  })),
  uploadCaseImages: jest.fn(async (imgs: unknown[]) => imgs.map((_, i) => `cases/cl/${i}.jpg`)),
  fetchCaseAttachments: jest.fn(async () => []),
}));
jest.mock('@dc/shared', () => ({
  ...(jest.requireActual('@dc/shared') as object),
  listMyConsultations: jest.fn(async () => mockRows),
  getConsultation: jest.fn(async (_c: unknown, id: string) => mockRows.find((r) => r.id === id) ?? null),
  cancelConsultation: jest.fn(async () => {}),
  listRequestReactions: jest.fn(async () => mockReactions),
  assignConsultant: jest.fn(async () => {}),
  createConsultationRequest: jest.fn(async () => 'new-id'),
  getMyClinicProfile: jest.fn(async () => ({
    clinic_name: 'Advance Dental Clinic',
    address: 'FC Road',
    city: 'Pune',
  })),
  getConsultantPublic: jest.fn(async () => ({
    id: 'sp1',
    full_name: 'Dr. Rahul Mehta',
    avatar_url: null,
    specialty: 'Endodontist',
    consultation_modes: ['Online case consultation'],
  })),
}));

const create = shared.createConsultationRequest as unknown as jest.Mock;
const cancel = shared.cancelConsultation as unknown as jest.Mock;
const assign = shared.assignConsultant as unknown as jest.Mock;
const upload = caseImages.uploadCaseImages as unknown as jest.Mock;

const stub = (label: string) => {
  const Screen = () => <Text>{label}</Text>;
  Screen.displayName = label;
  return Screen;
};

const mount = (initialUrl = '/clinic-requests') =>
  renderRouter(
    {
      'clinic-dashboard': stub('HOME'),
      'clinic-requests/_layout': ClinicRequestsLayout,
      'clinic-requests/index': MyConsultationsScreen,
      'clinic-requests/new': NewConsultationRoute,
      'clinic-requests/[id]': ConsultationDetailsScreen,
      'clinic-search/[id]': stub('PROFILE'),
    },
    { initialUrl },
  );

beforeEach(() => {
  create.mockClear();
  cancel.mockClear();
  assign.mockClear();
  mockReactions = [];
  upload.mockClear();
});

describe('My Consultations', () => {
  it('lists requests with Stitch status chips and filters by tab', async () => {
    const view = await mount();
    await waitFor(() => expect(view.getByText('Root Canal / Retreatment')).toBeTruthy());
    expect(view.getByText('Dr. Rahul Mehta')).toBeTruthy();
    expect(view.getAllByText('Pending')).toHaveLength(3); // tab + 2 chips
    expect(view.getByText('Open request · Prosthodontist')).toBeTruthy();
    expect(view.getAllByText('24 Nov, 2026 · Online')).toHaveLength(2);

    await fireEvent.press(view.getByRole('tab', { name: 'Accepted' }));
    expect(view.queryByText('Root Canal / Retreatment')).toBeNull();
    expect(view.getByText('Flap Surgery')).toBeTruthy();

    await fireEvent.press(view.getByRole('tab', { name: 'Completed' }));
    expect(view.getByText('No completed consultations')).toBeTruthy();
  });

  it('"+" opens the request form and a card opens details', async () => {
    const view = await mount();
    await waitFor(() => expect(view.getByLabelText('Open Flap Surgery')).toBeTruthy());
    await fireEvent.press(view.getByLabelText('Open Flap Surgery'));
    expect(view.getPathname()).toBe('/clinic-requests/r2');
  });
});

describe('New Consultation Request', () => {
  const pickFirstSlot = async (view: Awaited<ReturnType<typeof mount>>) => {
    await fireEvent.press(view.getByLabelText('Select date and time'));
    const now = new Date();
    const slot = slotOptions(dateOptions(now)[0]!, now)[0]!;
    const target = await waitFor(() => view.getAllByText(formatTime(slot))[0]!);
    await fireEvent.press(target);
    return slot;
  };

  it('open request: validates, uploads images, sends, and opens the new request', async () => {
    const view = await mount('/clinic-requests/new');
    await waitFor(() => expect(view.getByText('Send Consultation Request')).toBeTruthy());
    expect(view.getByText(/Sent to verified specialists near your clinic/)).toBeTruthy();
    // Address is prefilled from the clinic profile.
    expect(view.getByDisplayValue('Advance Dental Clinic, FC Road, Pune')).toBeTruthy();

    await fireEvent.press(view.getByText('Send Consultation Request'));
    await waitFor(() => expect(view.getByText('Select the required treatment')).toBeTruthy());
    expect(create).not.toHaveBeenCalled();

    await fireEvent.press(view.getByText('Select treatment or specialty'));
    await fireEvent.press(view.getByText('Periodontics — Flap Surgery'));
    await fireEvent.changeText(
      view.getByPlaceholderText('Describe chief complaint, tooth number, and clinical findings...'),
      'Pockets 5-7 mm in 36, 37 after SRP.',
    );
    const slot = await pickFirstSlot(view);
    const addXrays = view.getByLabelText('Add X-rays');
    await fireEvent.press(addXrays);
    await waitFor(() => expect(view.getByText('1 of 10 added')).toBeTruthy());
    await fireEvent.press(view.getByRole('radio', { name: 'Online' }));

    await fireEvent.press(view.getByText('Send Consultation Request'));
    expect(create).toHaveBeenCalled();
    expect(create.mock.calls[0]![1]).toEqual({
      specialty: 'Periodontist',
      treatment: 'Flap Surgery',
      description: 'Pockets 5-7 mm in 36, 37 after SRP.',
      preferredAt: slot,
      mode: 'online',
      clinicAddress: 'Advance Dental Clinic, FC Road, Pune',
      consultantId: null,
      photoKeys: [],
      xrayKeys: ['cases/cl/0.jpg'],
    });
    expect(view.getPathname()).toBe('/clinic-requests/new-id');
  });

  it('direct request: only the specialist’s specialty and modes', async () => {
    const view = await mount('/clinic-requests/new?consultantId=sp1');
    await waitFor(() => expect(view.getByText('Sending to')).toBeTruthy());
    expect(view.getByText('Dr. Rahul Mehta · Endodontist')).toBeTruthy();
    // Single matching treatment is preselected; On-site is unavailable.
    expect(view.getByText('Endodontics — Root Canal / Retreatment')).toBeTruthy();
    expect(view.getByRole('radio', { name: 'On-site' })).toBeDisabled();
    expect(view.getByRole('radio', { name: 'Online' })).toHaveProp('accessibilityState', {
      selected: true,
      disabled: false,
    });

    await fireEvent.changeText(
      view.getByPlaceholderText('Describe chief complaint, tooth number, and clinical findings...'),
      'Pain in 36 with previous restoration.',
    );
    await pickFirstSlot(view);
    await fireEvent.press(view.getByText('Send Consultation Request'));
    expect(create).toHaveBeenCalled();
    expect(create.mock.calls[0]![1]).toMatchObject({ consultantId: 'sp1', mode: 'online', specialty: 'Endodontist' });
  });

  it('shows the server error and stays on the form', async () => {
    create.mockRejectedValueOnce(new Error('Only verified clinics can send consultation requests') as never);
    const view = await mount('/clinic-requests/new?consultantId=sp1');
    await waitFor(() => expect(view.getByText('Sending to')).toBeTruthy());
    await fireEvent.changeText(
      view.getByPlaceholderText('Describe chief complaint, tooth number, and clinical findings...'),
      'Pain in 36 with previous restoration.',
    );
    await pickFirstSlot(view);
    await fireEvent.press(view.getByText('Send Consultation Request'));
    expect(view.getByText('Only verified clinics can send consultation requests')).toBeTruthy();
    expect(view.getPathname()).toBe('/clinic-requests/new');
  });
});

describe('Consultation Details (clinic)', () => {
  it('pending direct request: logistics, description, cancel', async () => {
    const view = await mount('/clinic-requests/r1');
    await waitFor(() => expect(view.getByText('Consultation Details')).toBeTruthy());
    await waitFor(() => expect(view.getByText('Dr. Rahul Mehta · Endodontist')).toBeTruthy());
    expect(view.getByText('24 Nov, 2026 at 11:00 AM')).toBeTruthy();
    expect(view.getByText('Online Consultation')).toBeTruthy();
    expect(view.getByText('Case Description')).toBeTruthy();
    expect(view.getByText('Pain in 36 with previous restoration.')).toBeTruthy();

    await fireEvent.press(view.getByText('Cancel Request'));
    expect(cancel).toHaveBeenCalledWith({}, 'r1');
  });

  it('open request with no interest yet explains specialists have been told', async () => {
    const view = await mount('/clinic-requests/r3');
    await waitFor(() => expect(view.getByText('Open request · Prosthodontist')).toBeTruthy());
    expect(view.getByText(/Review them below and select one/)).toBeTruthy();
    await waitFor(() => expect(view.getByText('No one yet')).toBeTruthy());
  });

  it('open request: lists interested specialists and selects one after confirming', async () => {
    mockReactions = [
      {
        id: 'sp9',
        full_name: 'Dr. Kavya Rao',
        avatar_url: null,
        specialty: 'Prosthodontist',
        qualifications: 'MDS Prosthodontics',
        experience_years: 7,
        consultation_modes: ['On-site clinic visit'],
        current_city: 'Pune',
        distance_km: 3.2,
        available_now: false,
        nearby_now: false,
        is_saved: false,
        services: [],
        bio: null,
        travel_radius_km: 20,
        in_service_area: true,
        reaction_status: 'interested',
        reacted_at: base.created_at,
      },
    ];
    const view = await mount('/clinic-requests/r3');
    await waitFor(() => expect(view.getByText('Interested Specialists (1)')).toBeTruthy());
    expect(view.getByText('Dr. Kavya Rao')).toBeTruthy();
    expect(view.getByText('Prosthodontist · 3.2 km · 7 yrs exp')).toBeTruthy();
    expect(view.getByText('MDS Prosthodontics')).toBeTruthy();

    await fireEvent.press(view.getByLabelText('Select Dr. Kavya Rao'));
    expect(view.getByText(/Give this case to Dr. Kavya Rao\?/)).toBeTruthy();
    expect(assign).not.toHaveBeenCalled();
    await fireEvent.press(view.getByLabelText('Confirm Dr. Kavya Rao'));
    await waitFor(() => expect(assign).toHaveBeenCalledWith({}, 'r3', 'sp9'));
  });

  it('View Profile opens the specialist profile', async () => {
    mockReactions = [
      {
        id: 'sp9', full_name: 'Dr. Kavya Rao', avatar_url: null, specialty: 'Prosthodontist', qualifications: null,
        experience_years: null, consultation_modes: [], current_city: 'Pune', distance_km: null, available_now: false,
        nearby_now: false, is_saved: false, services: [], bio: null, travel_radius_km: null, in_service_area: true,
        reaction_status: 'interested', reacted_at: base.created_at,
      },
    ];
    const view = await mount('/clinic-requests/r3');
    await waitFor(() => expect(view.getByLabelText("View Dr. Kavya Rao's profile")).toBeTruthy());
    await fireEvent.press(view.getByLabelText("View Dr. Kavya Rao's profile"));
    expect(view.getPathname()).toBe('/clinic-search/sp9');
  });

  it('accepted: Message / Reschedule bar (coming next)', async () => {
    const view = await mount('/clinic-requests/r2');
    await waitFor(() => expect(view.getByText('Reschedule')).toBeTruthy());
    expect(view.getByText('On-site (Clinic Visit)')).toBeTruthy();
    expect(view.getByText('FC Road', { exact: false })).toBeTruthy();
    expect(view.queryByText('Cancel Request')).toBeNull();
    await fireEvent.press(view.getByText('Message'));
    expect(view.getByText('Messaging is coming in the next update.')).toBeTruthy();
  });
});
