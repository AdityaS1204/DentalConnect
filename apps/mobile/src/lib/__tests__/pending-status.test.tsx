import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, render, screen } from '@testing-library/react-native';
import React from 'react';
import { AppState } from 'react-native';
import type { ProfileRow } from '@dc/shared';
import PendingStatusScreen from '@/app/(pending)/status';

/** Status screen for accounts that aren't verified (pending, rejected, suspended, more docs). */
let mockProfile: Partial<ProfileRow> | null = null;
const mockRefresh = jest.fn(async () => {});

jest.mock('@/lib/supabase', () => ({ supabase: {}, isSupabaseConfigured: true }));
jest.mock('@/lib/auth-context', () => ({
  useSession: () => ({ profile: mockProfile, signOut: jest.fn(), refreshProfile: mockRefresh }),
}));
jest.mock('@/components/ui', () => {
  const { Text } = jest.requireActual('react-native') as typeof import('react-native');
  return {
    ScreenContainer: ({ children }: { children: React.ReactNode }) => <>{children}</>,
    FormError: ({ message }: { message: string | null }) => (message ? <Text>{message}</Text> : null),
    Button: ({ label }: { label: string }) => <Text>{label}</Text>,
    DocumentUploadField: ({ label }: { label: string }) => <Text>{label}</Text>,
  };
});

const base = { full_name: 'Dr. P', role: 'consultant' as const, review_note: null };

let appStateHandler: ((s: string) => void) | null = null;
beforeEach(() => {
  mockRefresh.mockClear();
  jest.spyOn(AppState, 'addEventListener').mockImplementation(((_e: string, h: (s: string) => void) => {
    appStateHandler = h;
    return { remove: jest.fn() };
  }) as never);
});

describe('Pending status screen', () => {
  it('suspended: says so and shows the team note', async () => {
    mockProfile = { ...base, status: 'suspended', review_note: 'Fake credentials reported' };
    await render(<PendingStatusScreen />);
    expect(screen.getByText('Account suspended')).toBeTruthy();
    expect(screen.getByText('Note from our team')).toBeTruthy();
    expect(screen.getByText('Fake credentials reported')).toBeTruthy();
    expect(screen.queryByText('Upload DCI registration')).toBeNull();
  });

  it('more documents needed: shows the note and lets them upload again', async () => {
    mockProfile = { ...base, status: 'incomplete', review_note: 'DCI scan is blurry' };
    await render(<PendingStatusScreen />);
    expect(screen.getByText('More documents needed')).toBeTruthy();
    expect(screen.getByText('DCI scan is blurry')).toBeTruthy();
    expect(screen.getByText('Upload DCI registration')).toBeTruthy();
  });

  it('first-time incomplete: no note, original copy', async () => {
    mockProfile = { ...base, status: 'incomplete' };
    await render(<PendingStatusScreen />);
    expect(screen.getByText('Verify your credentials')).toBeTruthy();
    expect(screen.queryByText('Note from our team')).toBeNull();
  });

  it('rejected: shows the reason', async () => {
    mockProfile = { ...base, status: 'rejected', review_note: 'Registration number does not match' };
    await render(<PendingStatusScreen />);
    expect(screen.getByText('Application not approved')).toBeTruthy();
    expect(screen.getByText('Registration number does not match')).toBeTruthy();
  });

  it('re-checks the account when the app comes back', async () => {
    mockProfile = { ...base, status: 'pending' };
    await render(<PendingStatusScreen />);
    expect(screen.getByText('Under review')).toBeTruthy();
    await act(async () => appStateHandler!('active'));
    expect(mockRefresh).toHaveBeenCalledTimes(1);
  });
});
