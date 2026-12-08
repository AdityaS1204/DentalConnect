import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import * as Location from 'expo-location';
import * as shared from '@dc/shared';
import { useAvailableNow } from '../use-available-now';

jest.mock('@/lib/supabase', () => ({ supabase: {}, isSupabaseConfigured: true }));
jest.mock('expo-location', () => ({
  Accuracy: { Balanced: 3 },
  requestForegroundPermissionsAsync: jest.fn(async () => ({ status: 'granted' })),
  getCurrentPositionAsync: jest.fn(async () => ({ coords: { latitude: 18.52, longitude: 73.85 } })),
}));

const mockLater = new Date(Date.now() + 4 * 3600 * 1000).toISOString();
let mockPresence: { available: boolean; expires_at: string | null } | null = null;

jest.mock('@dc/shared', () => ({
  ...(jest.requireActual('@dc/shared') as object),
  getMyPresence: jest.fn(async () => mockPresence),
  setAvailableNow: jest.fn(async (_c: unknown, pos: unknown) =>
    pos ? { available: true, expires_at: mockLater } : { available: false, expires_at: null },
  ),
}));

const setAvailable = shared.setAvailableNow as unknown as jest.Mock;
const requestPerm = Location.requestForegroundPermissionsAsync as unknown as jest.Mock<
  () => Promise<{ status: string }>
>;

beforeEach(() => {
  mockPresence = null;
  setAvailable.mockClear();
  requestPerm.mockResolvedValue({ status: 'granted' });
});

describe('useAvailableNow', () => {
  it('loads the current state (off by default)', async () => {
    const { result } = await renderHook(() => useAvailableNow());
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.active).toBe(false);
  });

  it('restores an unexpired "on" state', async () => {
    mockPresence = { available: true, expires_at: mockLater };
    const { result } = await renderHook(() => useAvailableNow());
    await waitFor(() => expect(result.current.active).toBe(true));
    expect(result.current.expiresAt?.toISOString()).toBe(mockLater);
  });

  it('turning on sends the current position', async () => {
    const { result } = await renderHook(() => useAvailableNow());
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    await act(async () => result.current.toggle(true));
    expect(setAvailable).toHaveBeenCalledWith({}, { latitude: 18.52, longitude: 73.85 });
    expect(result.current.active).toBe(true);
  });

  it('turning off clears presence', async () => {
    mockPresence = { available: true, expires_at: mockLater };
    const { result } = await renderHook(() => useAvailableNow());
    await waitFor(() => expect(result.current.active).toBe(true));
    await act(async () => result.current.toggle(false));
    expect(setAvailable).toHaveBeenCalledWith({}, null);
    expect(result.current.active).toBe(false);
  });

  it('explains and stays off when location permission is denied', async () => {
    requestPerm.mockResolvedValue({ status: 'denied' });
    const { result } = await renderHook(() => useAvailableNow());
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    await act(async () => result.current.toggle(true));
    expect(setAvailable).not.toHaveBeenCalled();
    expect(result.current.active).toBe(false);
    expect(result.current.error).toMatch(/location permission/i);
  });
});
