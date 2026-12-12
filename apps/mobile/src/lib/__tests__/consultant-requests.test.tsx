import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { fireEvent, waitFor } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';
import React from 'react';
import { Text } from 'react-native';
import { formatTime, type ConsultationView, type MyReaction } from '@dc/shared';
import * as shared from '@dc/shared';
import ConsultantRequestsLayout from '@/app/(consultant)/consultant-requests/_layout';
import RequestDetailsScreen from '@/app/(consultant)/consultant-requests/[id]';
import ConsultationRequestsScreen from '@/app/(consultant)/consultant-requests/index';
import { dateOptions, slotOptions } from '@/components/consultations';
import { currentToastMessage, hideToast, toastTiming } from '@/components/ui';
import { unhideRequest } from '@/lib/hidden-requests';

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
  expires_at: null,
  scheduled_at: new Date(2026, 10, 24, 11, 0).toISOString(),
  schedule_confirmed_at: null,
  reschedule_proposed_at: null,
  reschedule_proposed_by: null,
  reschedule_note: null,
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

let mockReactions: MyReaction[] = [];

jest.mock('@/lib/supabase', () => ({ supabase: {}, isSupabaseConfigured: true }));
jest.mock('@/lib/case-images', () => ({ fetchCaseAttachments: jest.fn(async () => []) }));
jest.mock('@dc/shared', () => ({
  ...(jest.requireActual('@dc/shared') as object),
  listMyConsultations: jest.fn(async () => mockMine),
  listOpenRequests: jest.fn(async () => mockOpen),
  getConsultation: jest.fn(async (_c: unknown, id: string) => [...mockMine, ...mockOpen].find((r) => r.id === id) ?? null),
  respondToConsultation: jest.fn(async (_c: unknown, _id: string, accept: boolean) => (accept ? 'accepted' : 'pending')),
  completeConsultation: jest.fn(async () => {}),
  listMyReactions: jest.fn(async () => mockReactions),
  getMyReaction: jest.fn(async (_c: unknown, id: string) => mockReactions.find((r) => r.id === id) ?? null),
  reactToRequest: jest.fn(async () => 'interested'),
  withdrawReaction: jest.fn(async () => {}),
  confirmSchedule: jest.fn(async () => {}),
  requestReschedule: jest.fn(async () => {}),
  withdrawReschedule: jest.fn(async () => {}),
}));

const respond = shared.respondToConsultation as unknown as jest.Mock;
const complete = shared.completeConsultation as unknown as jest.Mock;
const getOne = shared.getConsultation as unknown as jest.Mock;
const react = shared.reactToRequest as unknown as jest.Mock;
const withdraw = shared.withdrawReaction as unknown as jest.Mock;
const confirm = shared.confirmSchedule as unknown as jest.Mock;
const reschedule = shared.requestReschedule as unknown as jest.Mock;
const withdrawProposal = shared.withdrawReschedule as unknown as jest.Mock;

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
  react.mockClear();
  withdraw.mockClear();
  mockReactions = [];
  toastTiming.durationMs = 5000;
  hideToast();
  unhideRequest('o1');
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

  it('Interested tab lists responses; reacted cases leave New', async () => {
    mockReactions = [
      { ...mockOpen[0], reaction_status: 'interested', reacted_at: base.created_at },
      { ...mockOpen[0], id: 'f1', treatment: 'Implant Placement', reaction_status: 'filled', reacted_at: base.created_at },
    ];
    const view = await mount();
    await waitFor(() => expect(view.getByRole('tab', { name: 'New (1)' })).toBeTruthy());
    expect(view.queryByText('Flap Surgery')).toBeNull();
    await fireEvent.press(view.getByRole('tab', { name: 'Interested (1)' }));
    expect(view.getByText('Flap Surgery')).toBeTruthy();
    expect(view.getByText('Interest sent')).toBeTruthy();
    expect(view.getByText('Position filled')).toBeTruthy();
  });

  it('opens Request Details from a card', async () => {
    const view = await mount();
    await waitFor(() => expect(view.getByLabelText('Open Flap Surgery')).toBeTruthy());
    await fireEvent.press(view.getByLabelText('Open Flap Surgery'));
    expect(view.getPathname()).toBe('/consultant-requests/o1');
  });
});

describe('Request Details (specialist)', () => {
  it('open request: explains the clinic chooses, shows the on-site address, sends interest', async () => {
    const view = await mount('/consultant-requests/o1');
    await waitFor(() => expect(view.getByText('Request Details')).toBeTruthy());
    await waitFor(() => expect(view.getByText('Flap Surgery')).toBeTruthy());
    expect(view.getByText(/Open request — not specific to you/)).toBeTruthy();
    expect(view.getByText('On-site (Clinic Visit)')).toBeTruthy();
    expect(view.getByText('FC Road, Pune')).toBeTruthy();
    expect(view.queryByText('Accept Case')).toBeNull();

    await fireEvent.press(view.getByText("I'm Interested"));
    await waitFor(() => expect(react).toHaveBeenCalledWith({}, 'o1'));
  });

  it('Not Interested hides the open request at once and tells the server after the undo window', async () => {
    toastTiming.durationMs = 50;
    const view = await mount('/consultant-requests/o1');
    await waitFor(() => expect(view.getByText('Not Interested')).toBeTruthy());
    await fireEvent.press(view.getByText('Not Interested'));
    expect(currentToastMessage()).toBe('Request hidden');
    expect(respond).not.toHaveBeenCalled();
    await waitFor(() => expect(view.getPathname()).toBe('/consultant-requests'));
    expect(view.queryByText('Flap Surgery')).toBeNull();
    await waitFor(() => expect(respond).toHaveBeenCalledWith({}, 'o1', false));
  });

  it('after showing interest: waiting message and Withdraw Interest', async () => {
    mockReactions = [{ ...mockOpen[0], reaction_status: 'interested', reacted_at: base.created_at }];
    const view = await mount('/consultant-requests/o1');
    await waitFor(() => expect(view.getByText(/Interest sent\. City Dental Care is reviewing/)).toBeTruthy());
    expect(view.getByText('Interest sent')).toBeTruthy(); // status pill
    expect(view.queryByText("I'm Interested")).toBeNull();
    toastTiming.durationMs = 50;
    await fireEvent.press(view.getByText('Withdraw Interest'));
    // Shown as withdrawn straight away; the server hears once Undo has passed.
    expect(currentToastMessage()).toBe('Interest withdrawn');
    expect(view.getByText("I'm Interested")).toBeTruthy();
    expect(withdraw).not.toHaveBeenCalled();
    await waitFor(() => expect(withdraw).toHaveBeenCalledWith({}, 'o1'));
  });

  it('a case that went to someone else reads as "Position filled", with no actions', async () => {
    mockReactions = [
      { ...mockOpen[0], id: 'f1', status: 'accepted', reaction_status: 'filled', reacted_at: base.created_at },
    ];
    const view = await mount('/consultant-requests/f1');
    await waitFor(() => expect(view.getByText(/went with another specialist for this case/)).toBeTruthy());
    expect(view.getByText('Position filled')).toBeTruthy();
    expect(view.queryByText('Mark as Completed')).toBeNull();
    expect(view.queryByText("I'm Interested")).toBeNull();
  });

  it('online direct request hides the address until accepted; Decline goes back', async () => {
    const view = await mount('/consultant-requests/d1');
    await waitFor(() => expect(view.getByText('Online Consultation')).toBeTruthy());
    expect(view.queryByText('FC Road, Pune')).toBeNull();
    expect(view.queryByText(/first specialist to accept/)).toBeNull();

    await fireEvent.press(view.getByText('Decline'));
    expect(view.getByText('Decline this case?')).toBeTruthy();
    expect(respond).not.toHaveBeenCalled();
    await fireEvent.press(view.getByText('Decline Case'));
    await waitFor(() => expect(respond).toHaveBeenCalledWith({}, 'd1', false));
  });

  it('shows "no longer available" when the request closed before I reacted', async () => {
    react.mockRejectedValueOnce(new Error('This request is no longer open') as never);
    const view = await mount('/consultant-requests/o1');
    await waitFor(() => expect(view.getByText("I'm Interested")).toBeTruthy());
    getOne.mockResolvedValueOnce(null as never);
    await fireEvent.press(view.getByText("I'm Interested"));
    await waitFor(() => expect(view.getByText('Request no longer available')).toBeTruthy());
  });

  it('accepted case can be marked completed', async () => {
    const view = await mount('/consultant-requests/a1');
    await waitFor(() => expect(view.getByText('Mark as Completed')).toBeTruthy());
    expect(view.getAllByText('Smile Dental Clinic')).toHaveLength(2); // header + location
    expect(view.queryByText('Accept Case')).toBeNull();
    await fireEvent.press(view.getByText('Mark as Completed'));
    expect(view.getByText('Mark as completed?')).toBeTruthy();
    await fireEvent.press(view.getByText('Mark Completed'));
    await waitFor(() => expect(complete).toHaveBeenCalledWith({}, 'a1'));
  });

  it('accepted case awaiting confirmation: Confirm Time, or propose another time', async () => {
    const view = await mount('/consultant-requests/a1');
    await waitFor(() => expect(view.getByText('Awaiting confirmation')).toBeTruthy());
    expect(view.getByText(/This is the clinic’s preferred time/)).toBeTruthy();
    await fireEvent.press(view.getByText('Confirm Time'));
    await waitFor(() => expect(confirm).toHaveBeenCalledWith({}, 'a1'));

    await fireEvent.press(view.getByText('Propose Another Time'));
    await waitFor(() => expect(view.getByText('Send to Clinic')).toBeTruthy());
    await fireEvent.press(view.getByLabelText('Select date and time'));
    const now = new Date();
    const slot = slotOptions(dateOptions(now)[0]!, now)[0]!;
    await fireEvent.press(await waitFor(() => view.getAllByText(formatTime(slot))[0]!));
    await fireEvent.press(view.getByText('Send to Clinic'));
    await waitFor(() => expect(reschedule).toHaveBeenCalledWith({}, 'a1', slot, ''));
  });

  it('my own reschedule request waits for the clinic and can be withdrawn', async () => {
    const row: ConsultationView = {
      ...mockMine[1]!,
      id: 'a2',
      schedule_confirmed_at: new Date().toISOString(),
      reschedule_proposed_at: new Date(2026, 10, 28, 10, 0).toISOString(),
      reschedule_proposed_by: 'consultant',
    };
    mockMine.push(row);
    try {
      const view = await mount('/consultant-requests/a2');
      await waitFor(() => expect(view.getByText('You asked to move it to')).toBeTruthy());
      expect(view.getByText(/Waiting for Smile Dental Clinic to answer/)).toBeTruthy();
      expect(view.queryByText('Accept New Time')).toBeNull();
      await fireEvent.press(view.getByText('Withdraw Request'));
      await waitFor(() => expect(withdrawProposal).toHaveBeenCalledWith({}, 'a2'));
    } finally {
      mockMine.pop();
    }
  });

  it('interest on a request that expired reads as "Request expired", with no actions', async () => {
    mockReactions = [
      { ...mockOpen[0]!, id: 'x1', status: 'expired', reaction_status: 'expired', reacted_at: base.created_at },
    ];
    const view = await mount('/consultant-requests/x1');
    await waitFor(() => expect(view.getByText(/This request expired before City Dental Care chose a specialist/)).toBeTruthy());
    expect(view.getByText('Request expired')).toBeTruthy();
    expect(view.queryByText('Withdraw Interest')).toBeNull();
    expect(view.queryByText("I'm Interested")).toBeNull();
  });
});
