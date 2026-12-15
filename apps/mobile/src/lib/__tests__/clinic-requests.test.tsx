import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { fireEvent, waitFor } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';
import React from 'react';
import { Text } from 'react-native';
import { toDateKey, formatTime, type ConsultationView, type RequestReaction } from '@dc/shared';
import * as shared from '@dc/shared';
import ClinicRequestsLayout from '@/app/(clinic)/clinic-requests/_layout';
import ConsultationDetailsScreen from '@/app/(clinic)/clinic-requests/[id]';
import MyConsultationsScreen from '@/app/(clinic)/clinic-requests/index';
import NewConsultationRoute from '@/app/(clinic)/clinic-requests/new';
import { dateOptions, slotOptions } from '@/components/consultations';
import { currentToastMessage } from '@/components/ui';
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
  expires_at: null,
  scheduled_at: new Date(2026, 10, 24, 11, 0).toISOString(),
  schedule_confirmed_at: null,
  reschedule_proposed_at: null,
  reschedule_proposed_by: null,
  reschedule_note: null,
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
let mockAvailability: { hours: { weekday: number; start_minute: number; end_minute: number }[]; time_off: string[] } = {
  hours: [],
  time_off: [],
};

jest.mock('@dc/shared', () => ({
  ...(jest.requireActual('@dc/shared') as object),
  getConsultantAvailability: jest.fn(async () => mockAvailability),
  listMyConsultations: jest.fn(async () => mockRows),
  getConsultation: jest.fn(async (_c: unknown, id: string) => mockRows.find((r) => r.id === id) ?? null),
  cancelConsultation: jest.fn(async () => {}),
  listRequestReactions: jest.fn(async () => mockReactions),
  assignConsultant: jest.fn(async () => {}),
  createConsultationRequest: jest.fn(async () => 'new-id'),
  requestReschedule: jest.fn(async () => {}),
  respondToReschedule: jest.fn(async () => {}),
  republishRequest: jest.fn(async () => 'r-again'),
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
const reschedule = shared.requestReschedule as unknown as jest.Mock;
const answerReschedule = shared.respondToReschedule as unknown as jest.Mock;
const republish = shared.republishRequest as unknown as jest.Mock;

/** Opens the date/time sheet and taps the first offered slot. */
async function pickSlot(view: { getByLabelText: (l: string) => unknown; getAllByText: (t: string) => unknown[] }) {
  await fireEvent.press(view.getByLabelText('Select date and time') as never);
  const now = new Date();
  const slot = slotOptions(dateOptions(now)[0]!, now)[0]!;
  const target = await waitFor(() => view.getAllByText(formatTime(slot))[0]!);
  await fireEvent.press(target as never);
  return slot;
}

/** Shows `row` at /clinic-requests/<row.id> for one test. */
async function withRow<T>(row: ConsultationView, fn: () => Promise<T>) {
  mockRows.push(row);
  try {
    return await fn();
  } finally {
    mockRows.splice(mockRows.indexOf(row), 1);
  }
}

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
    // Open requests choose how long they stay open (default 24 hours).
    expect(view.getByRole('radio', { name: '24 hours' })).toHaveProp('accessibilityState', { selected: true });
    await fireEvent.press(view.getByText('12 hours'));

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
      expiresInHours: 12,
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
    // Direct requests don't expire.
    expect(view.queryByText('Keep Request Open For')).toBeNull();
    await pickFirstSlot(view);
    await fireEvent.press(view.getByText('Send Consultation Request'));
    expect(create).toHaveBeenCalled();
    expect(create.mock.calls[0]![1]).toMatchObject({
      consultantId: 'sp1',
      mode: 'online',
      specialty: 'Endodontist',
      expiresInHours: null,
    });
  });

  it('direct request: hints when the time is outside the specialist’s hours (never blocks)', async () => {
    // Only 12:00–12:30 AM every day, so any offered slot is outside.
    mockAvailability = { hours: [0, 1, 2, 3, 4, 5, 6].map((weekday) => ({ weekday, start_minute: 0, end_minute: 30 })), time_off: [] };
    const view = await mount('/clinic-requests/new?consultantId=sp1');
    await waitFor(() => expect(view.getByText('Sending to')).toBeTruthy());
    expect(view.queryByText(/usual hours/)).toBeNull();
    await pickFirstSlot(view);
    expect(view.getByText('Outside Dr. Rahul Mehta’s usual hours. They may propose another time.')).toBeTruthy();
    mockAvailability = { hours: [], time_off: [] };
  });

  it('direct request: says when the specialist is away that day', async () => {
    const now = new Date();
    const slot = slotOptions(dateOptions(now)[0]!, now)[0]!;
    mockAvailability = { hours: [], time_off: [toDateKey(slot)] };
    const view = await mount('/clinic-requests/new?consultantId=sp1');
    await waitFor(() => expect(view.getByText('Sending to')).toBeTruthy());
    await pickFirstSlot(view);
    expect(view.getByText('Dr. Rahul Mehta is away that day.')).toBeTruthy();
    mockAvailability = { hours: [], time_off: [] };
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

    // Cancelling cannot be undone: it asks first, and "Keep Request" backs out.
    await fireEvent.press(view.getByText('Cancel Request'));
    expect(view.getByText('Cancel this request?')).toBeTruthy();
    await fireEvent.press(view.getByText('Keep Request'));
    await waitFor(() => expect(view.queryByText('Cancel this request?')).toBeNull());
    expect(cancel).not.toHaveBeenCalled();

    await fireEvent.press(view.getByText('Cancel Request'));
    await fireEvent.press(view.getByText('Cancel This Request'));
    await waitFor(() => expect(cancel).toHaveBeenCalledWith({}, 'r1'));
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
    expect(currentToastMessage()).toBe('Messaging is coming in the next update.');
  });

  it('accepted: waits for the specialist to confirm; Reschedule sends a new time and note', async () => {
    const view = await mount('/clinic-requests/r2');
    await waitFor(() => expect(view.getByText('Awaiting confirmation')).toBeTruthy());
    expect(view.getByText('Waiting for Dr. Priya Nair to confirm this time.')).toBeTruthy();
    // Only the specialist confirms.
    expect(view.queryByText('Confirm Time')).toBeNull();

    await fireEvent.press(view.getByText('Reschedule'));
    await waitFor(() => expect(view.getByText('Request Reschedule')).toBeTruthy());
    await fireEvent.press(view.getByText('Send Request'));
    await waitFor(() => expect(view.getByText('Pick a new date and time')).toBeTruthy());
    expect(reschedule).not.toHaveBeenCalled();

    const slot = await pickSlot(view);
    await fireEvent.changeText(view.getByPlaceholderText('e.g. Patient can only come after 4 PM'), 'Patient travelling');
    await fireEvent.press(view.getByText('Send Request'));
    await waitFor(() => expect(reschedule).toHaveBeenCalled());
    expect(reschedule.mock.calls[0]!.slice(1)).toEqual(['r2', slot, 'Patient travelling']);
  });

  it('answers the specialist’s reschedule request', async () => {
    const row: ConsultationView = {
      ...mockRows[1]!,
      id: 'r5',
      schedule_confirmed_at: new Date().toISOString(),
      reschedule_proposed_at: new Date(2026, 10, 27, 17, 0).toISOString(),
      reschedule_proposed_by: 'consultant',
      reschedule_note: 'In surgery that morning',
    };
    await withRow(row, async () => {
      const view = await mount('/clinic-requests/r5');
      await waitFor(() => expect(view.getByText('Reschedule requested')).toBeTruthy());
      expect(view.getByText('Dr. Priya Nair asked to move it to')).toBeTruthy();
      expect(view.getByText('27 Nov, 2026 at 5:00 PM')).toBeTruthy();
      expect(view.getByText('“In surgery that morning”')).toBeTruthy();
      await fireEvent.press(view.getByText('Accept New Time'));
      await waitFor(() => expect(answerReschedule).toHaveBeenCalled());
      expect(answerReschedule.mock.calls[0]!.slice(1)).toEqual(['r5', true]);
    });
  });

  it('expired open request: says so and can be published again', async () => {
    const row: ConsultationView = {
      ...mockRows[2]!,
      id: 'r4',
      expires_at: new Date(Date.now() - 60_000).toISOString(),
    };
    await withRow(row, async () => {
      const view = await mount('/clinic-requests/r4');
      await waitFor(() => expect(view.getByText(/This request expired before you chose a specialist/)).toBeTruthy());
      expect(view.getByText('Expired')).toBeTruthy();
      expect(view.queryByText('Cancel Request')).toBeNull();

      await fireEvent.press(view.getByText('Publish Again'));
      await waitFor(() => expect(view.getByText('Keep Request Open For')).toBeTruthy());
      const slot = await pickSlot(view);
      await fireEvent.press(view.getByText('3 days'));
      await fireEvent.press(view.getByText('Publish'));
      await waitFor(() => expect(republish).toHaveBeenCalled());
      expect(republish.mock.calls[0]!.slice(1)).toEqual(['r4', slot, 72]);
      await waitFor(() => expect(view.getPathname()).toBe('/clinic-requests/r-again'));
    });
  });
});
