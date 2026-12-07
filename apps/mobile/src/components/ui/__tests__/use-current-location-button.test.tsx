import { describe, expect, it, jest } from '@jest/globals';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import React from 'react';
import { UseCurrentLocationButton } from '../use-current-location-button';

jest.mock('expo-location', () => ({
  Accuracy: { Balanced: 3 },
  requestForegroundPermissionsAsync: jest.fn(async () => ({ status: 'granted' })),
  getCurrentPositionAsync: jest.fn(async () => ({
    coords: { latitude: 18.52, longitude: 73.85 },
  })),
  reverseGeocodeAsync: jest.fn(async () => [
    {
      street: 'FC Road',
      district: 'Shivajinagar',
      city: 'Pune',
      region: 'Maharashtra',
      postalCode: '411005',
    },
  ]),
}));

// eslint-disable-next-line @typescript-eslint/no-require-imports
const Location = require('expo-location') as any;

describe('UseCurrentLocationButton', () => {
  it('reverse-geocodes and returns mapped fields on press', async () => {
    const onResolved = jest.fn();
    const { getByText } = await render(<UseCurrentLocationButton onResolved={onResolved} />);

    await act(async () => {
      fireEvent.press(getByText('Use my current location'));
    });

    await waitFor(() => expect(onResolved).toHaveBeenCalled());
    expect(onResolved).toHaveBeenCalledWith(
      expect.objectContaining({
        city: 'Pune',
        state: 'Maharashtra',
        pin: '411005',
        latitude: 18.52,
        longitude: 73.85,
      }),
    );
  });

  it('shows an error and does not resolve when permission is denied', async () => {
    Location.requestForegroundPermissionsAsync.mockResolvedValueOnce({ status: 'denied' });
    const onResolved = jest.fn();
    const { getByText } = await render(<UseCurrentLocationButton onResolved={onResolved} />);

    await act(async () => {
      fireEvent.press(getByText('Use my current location'));
    });

    await waitFor(() => expect(getByText(/permission denied/i)).toBeTruthy());
    expect(onResolved).not.toHaveBeenCalled();
  });
});
