import { describe, expect, it, jest } from '@jest/globals';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import React from 'react';
import ClinicRegisterScreen from '../clinic-register';

// jest.mock calls are hoisted above imports by babel, so these take effect
// before ../clinic-register (and its @/lib/supabase + expo-router deps) load.
jest.mock('expo-router', () => ({
  router: { back: jest.fn(), push: jest.fn(), replace: jest.fn() },
}));
// Avoid loading the expo-sqlite shim / real client in tests.
jest.mock('@/lib/supabase', () => ({ supabase: null, isSupabaseConfigured: false }));

describe('ClinicRegisterScreen', () => {
  it('shows a validation error and stays on step 1 when email is invalid', async () => {
    const { getByText, getByPlaceholderText } = await render(<ClinicRegisterScreen />);
    expect(getByText(/Step 1 of 3/)).toBeTruthy();

    await act(async () => {
      fireEvent.changeText(getByPlaceholderText('clinic@example.com'), 'not-an-email');
    });
    await act(async () => {
      fireEvent.press(getByText('Continue'));
    });

    await waitFor(() => {
      expect(getByText('Enter a valid email address')).toBeTruthy();
    });
    // Did not advance to step 2.
    expect(getByText(/Step 1 of 3/)).toBeTruthy();
  });
});
