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
// The screen reads refreshProfile from the session context.
jest.mock('@/lib/auth-context', () => ({
  useSession: () => ({ refreshProfile: jest.fn() }),
}));

describe('ClinicRegisterScreen', () => {
  it('surfaces a field validation error when submitting an invalid email', async () => {
    const { getByText, getByPlaceholderText } = await render(<ClinicRegisterScreen />);

    await act(async () => {
      fireEvent.changeText(getByPlaceholderText('clinic@example.in'), 'not-an-email');
    });
    await act(async () => {
      fireEvent.press(getByText('Complete clinic setup'));
    });

    await waitFor(() => {
      expect(getByText('Enter a valid email address')).toBeTruthy();
    });
  });
});
