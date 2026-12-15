import { afterEach, describe, expect, it, jest } from '@jest/globals';
import { fireEvent, waitFor } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';
import React from 'react';
import { Text } from 'react-native';
import * as shared from '@dc/shared';
import ConsultantAvailabilityScreen from '@/app/(consultant)/consultant-availability';
import { currentToastMessage, hideToast } from '@/components/ui';

let mockModes = ['Online case consultation'];

jest.mock('@/lib/supabase', () => ({ supabase: {}, isSupabaseConfigured: true }));
jest.mock('@dc/shared', () => ({
  ...(jest.requireActual('@dc/shared') as object),
  getMyConsultantProfile: jest.fn(async () => ({
    profile_id: 'me',
    consultation_modes: mockModes,
    current_city: 'Pune',
    travel_radius_km: 20,
  })),
  getMyAvailability: jest.fn(async () => ({
    hours: [{ id: 'mon', consultant_id: 'me', weekday: 1, start_minute: 1020, end_minute: 1200, created_at: '' }],
    timeOff: ['2099-12-24'],
  })),
  updateMyConsultantProfile: jest.fn(async () => ({})),
  deleteWeeklyHours: jest.fn(async () => {
    mockOrder.push('delete');
  }),
  addWeeklyHours: jest.fn(async () => {
    mockOrder.push('add');
  }),
}));

let mockOrder: string[] = [];

const update = shared.updateMyConsultantProfile as unknown as jest.Mock;
const add = shared.addWeeklyHours as unknown as jest.Mock;

const mount = () =>
  renderRouter(
    {
      'consultant-availability': ConsultantAvailabilityScreen,
      'consultant-dashboard': () => <Text>HOME</Text>,
    },
    { initialUrl: '/consultant-availability' },
  );

describe('Specialist Availability tab', () => {
  afterEach(() => {
    hideToast();
    update.mockClear();
    add.mockClear();
    mockOrder = [];
    mockModes = ['Online case consultation'];
  });

  it('shows modes, service location, weekly slots and days off', async () => {
    const view = await mount();
    await waitFor(() => expect(view.getByText('Every Mon')).toBeTruthy());
    expect(view.getByText('5:00 PM – 8:00 PM')).toBeTruthy();
    expect(view.getByText('Pune (Within 20 km)')).toBeTruthy();
    expect(view.getByText('Thu 24 Dec')).toBeTruthy();
    expect(view.getByLabelText('Online Consultation').props.accessibilityState).toMatchObject({ checked: true });
  });

  it('will not untick the last consultation mode', async () => {
    const view = await mount();
    await waitFor(() => expect(view.getByText('Every Mon')).toBeTruthy());
    await fireEvent.press(view.getByLabelText('Online Consultation'));
    expect(currentToastMessage()).toBe('Keep at least one mode');
    expect(update).not.toHaveBeenCalled();
  });

  it('saves a mode change', async () => {
    const view = await mount();
    await waitFor(() => expect(view.getByText('Every Mon')).toBeTruthy());
    await fireEvent.press(view.getByLabelText('On-site Visit (Clinic Visit)'));
    await waitFor(() =>
      expect(update).toHaveBeenCalledWith({}, { consultation_modes: ['Online case consultation', 'On-site clinic visit'] }),
    );
  });

  it('a just-deleted slot does not block adding a corrected one', async () => {
    const view = await mount();
    await waitFor(() => expect(view.getByText('Every Mon')).toBeTruthy());
    await fireEvent.press(view.getByLabelText('Delete Mon slot'));
    expect(view.queryByText('Every Mon')).toBeNull();

    await fireEvent.press(view.getByText('Add Time Slot'));
    await fireEvent.press(view.getByLabelText('Mon'));
    await fireEvent.press(view.getByLabelText('Start 5:00 PM'));
    await fireEvent.press(view.getByLabelText('End 9:00 PM'));
    await fireEvent.press(view.getByText('Save'));

    expect(view.queryByText('Mon already has a slot at this time')).toBeNull();
    await waitFor(() => expect(add).toHaveBeenCalledWith({}, [1], 1020, 1260));
    // The pending delete is committed first, so the server sees no overlap.
    expect(mockOrder).toEqual(['delete', 'add']);
  });
});
