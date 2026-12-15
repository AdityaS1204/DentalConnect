import { describe, expect, it, jest } from '@jest/globals';
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import React from 'react';
import { HoursSheet } from '../hours-sheet';

// The UI barrel reaches the Supabase client (expo-sqlite storage); keep it out of tests.
jest.mock('@/lib/supabase', () => ({ supabase: null, isSupabaseConfigured: false }));

const monEvening = {
  id: 'mon',
  consultant_id: 's1',
  weekday: 1,
  start_minute: 1020,
  end_minute: 1200,
  created_at: '',
};

const setup = async (existing = [monEvening]) => {
  const onSave = jest.fn(async (_days: number[], _start: number, _end: number) => {});
  const view = await render(
    <HoursSheet visible existing={existing} onClose={() => {}} onSave={onSave} />,
  );
  return { view, onSave };
};

describe('HoursSheet', () => {
  it('rejects an end time before the start', async () => {
    const { view, onSave } = await setup([]);
    await fireEvent.press(view.getByLabelText('Mon'));
    await fireEvent.press(view.getByLabelText('Start 8:00 PM'));
    await fireEvent.press(view.getByLabelText('End 5:00 PM'));
    await fireEvent.press(view.getByText('Save'));
    expect(view.getByText('End must be after start')).toBeTruthy();
    expect(onSave).not.toHaveBeenCalled();
  });

  it('rejects a slot that overlaps an existing one on the same day', async () => {
    const { view, onSave } = await setup();
    await fireEvent.press(view.getByLabelText('Mon'));
    await fireEvent.press(view.getByLabelText('Start 6:00 PM'));
    await fireEvent.press(view.getByLabelText('End 9:00 PM'));
    await fireEvent.press(view.getByText('Save'));
    expect(view.getByText('Mon already has a slot at this time')).toBeTruthy();
    expect(onSave).not.toHaveBeenCalled();
  });

  it('asks for at least one day', async () => {
    const { view, onSave } = await setup([]);
    await fireEvent.press(view.getByText('Save'));
    expect(view.getByText('Pick at least one day')).toBeTruthy();
    expect(onSave).not.toHaveBeenCalled();
  });

  it('saves several days at once', async () => {
    const { view, onSave } = await setup([]);
    await fireEvent.press(view.getByLabelText('Mon'));
    await fireEvent.press(view.getByLabelText('Wed'));
    await fireEvent.press(view.getByLabelText('Start 5:00 PM'));
    await fireEvent.press(view.getByLabelText('End 8:00 PM'));
    await fireEvent.press(view.getByText('Save'));
    await waitFor(() => expect(onSave).toHaveBeenCalledWith([1, 3], 1020, 1200));
  });

  it('editing a slot ignores its own old time', async () => {
    const onSave = jest.fn(async (_d: number[], _s: number, _e: number) => {});
    const view = await render(
      <HoursSheet
        visible
        initial={{ id: 'mon', weekday: 1, start: 1020, end: 1200 }}
        existing={[monEvening]}
        onClose={() => {}}
        onSave={onSave}
      />,
    );
    await fireEvent.press(view.getByLabelText('End 9:00 PM'));
    await fireEvent.press(view.getByText('Save'));
    await waitFor(() => expect(onSave).toHaveBeenCalledWith([1], 1020, 1260));
  });
});
