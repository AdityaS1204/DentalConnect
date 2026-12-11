import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { render } from '@testing-library/react-native';
import React from 'react';

const mockPush = jest.fn();
jest.mock('expo-router', () => ({ router: { push: (...a: unknown[]) => mockPush(...a) } }));

let mockResponse: unknown = null;
const mockN = {
  DEFAULT_ACTION_IDENTIFIER: 'expo.modules.notifications.actions.DEFAULT',
  AndroidImportance: { HIGH: 6 },
  useLastNotificationResponse: () => mockResponse,
  clearLastNotificationResponse: jest.fn(),
  setNotificationChannelAsync: jest.fn(async () => null),
  getPermissionsAsync: jest.fn<() => Promise<{ granted: boolean; canAskAgain?: boolean }>>(),
  requestPermissionsAsync: jest.fn<() => Promise<{ granted: boolean }>>(),
  getExpoPushTokenAsync: jest.fn(async (_opts: unknown) => ({ data: 'ExponentPushToken[dev]' })),
  addPushTokenListener: jest.fn(() => ({ remove: jest.fn() })),
  setNotificationHandler: jest.fn(),
};
jest.mock('expo-notifications', () => mockN);

// jest-expo reports Expo Go; tests run as a development build unless they say otherwise.
let mockExpoGo = false;
jest.mock('expo', () => ({ isRunningInExpoGo: () => mockExpoGo }));

let mockProjectId: string | undefined = 'proj-1';
jest.mock('expo-constants', () => ({
  __esModule: true,
  default: {
    get expoConfig() {
      return { extra: { eas: { projectId: mockProjectId } } };
    },
    easConfig: null,
  },
}));

const mockRegister = jest.fn(async (..._a: unknown[]) => undefined);
const mockUnregister = jest.fn(async (..._a: unknown[]) => undefined);
jest.mock('@dc/shared', () => ({
  registerPushToken: (...a: unknown[]) => mockRegister(...a),
  unregisterPushToken: (...a: unknown[]) => mockUnregister(...a),
}));
jest.mock('@/lib/supabase', () => ({ supabase: {} }));

// Loaded after the mock objects above exist (imports would be hoisted above them).
// eslint-disable-next-line @typescript-eslint/no-require-imports
const notifications = require('@/lib/notifications') as typeof import('@/lib/notifications');
const { NotificationTapHandler, notificationHref, registerDevice, unregisterDevice, usePushRegistration } =
  notifications;

function PushProbe() {
  usePushRegistration(true);
  return null;
}

const tap = (id: string, data: unknown, action = mockN.DEFAULT_ACTION_IDENTIFIER) => ({
  actionIdentifier: action,
  notification: { request: { identifier: id, content: { data } } },
});

beforeEach(() => {
  jest.clearAllMocks();
  mockResponse = null;
  mockProjectId = 'proj-1';
  mockExpoGo = false;
  mockN.getPermissionsAsync.mockResolvedValue({ granted: true, canAskAgain: true });
});

describe('notificationHref', () => {
  it('accepts in-app paths', () => {
    expect(notificationHref({ url: '/clinic-requests/0b5c-12' })).toBe('/clinic-requests/0b5c-12');
    expect(notificationHref({ url: '/consultant-requests/abc' })).toBe('/consultant-requests/abc');
  });

  it('rejects anything else', () => {
    for (const url of ['https://evil.example', '//evil.example', 'dentalconnect://x', '/a/../b', '/a?b=1', '', 5]) {
      expect(notificationHref({ url })).toBeNull();
    }
    expect(notificationHref(null)).toBeNull();
    expect(notificationHref('x')).toBeNull();
  });
});

describe('NotificationTapHandler', () => {
  it('opens the consultation a tapped notification points at, once', async () => {
    mockResponse = tap('n1', { url: '/clinic-requests/r1' });
    const view = await render(<NotificationTapHandler />);
    expect(mockPush).toHaveBeenCalledWith('/clinic-requests/r1');
    expect(mockN.clearLastNotificationResponse).toHaveBeenCalled();
    await view.rerender(<NotificationTapHandler />);
    expect(mockPush).toHaveBeenCalledTimes(1);
  });

  it('ignores non-default actions and unsafe urls', async () => {
    mockResponse = tap('n2', { url: '/clinic-requests/r1' }, 'other');
    await render(<NotificationTapHandler />);
    mockResponse = tap('n3', { url: 'https://evil.example' });
    await render(<NotificationTapHandler />);
    expect(mockPush).not.toHaveBeenCalled();
  });
});

describe('registerDevice / unregisterDevice', () => {
  const client = {} as never;

  it('registers the Expo token for this platform, then unregisters it', async () => {
    await expect(registerDevice(client)).resolves.toBe('ExponentPushToken[dev]');
    expect(mockN.getExpoPushTokenAsync).toHaveBeenCalledWith({ projectId: 'proj-1' });
    expect(mockRegister).toHaveBeenCalledWith(client, 'ExponentPushToken[dev]', 'ios');
    await unregisterDevice(client);
    expect(mockUnregister).toHaveBeenCalledWith(client, 'ExponentPushToken[dev]');
    await unregisterDevice(client);
    expect(mockUnregister).toHaveBeenCalledTimes(1);
  });

  it('asks permission when allowed and stops if denied', async () => {
    mockN.getPermissionsAsync.mockResolvedValue({ granted: false, canAskAgain: true });
    mockN.requestPermissionsAsync.mockResolvedValue({ granted: false });
    await expect(registerDevice(client)).resolves.toBeNull();
    expect(mockN.requestPermissionsAsync).toHaveBeenCalled();
    expect(mockRegister).not.toHaveBeenCalled();
  });

  it('skips push entirely in Expo Go (its push APIs throw on Android)', async () => {
    mockExpoGo = true;
    await expect(registerDevice(client)).resolves.toBeNull();
    expect(mockN.getPermissionsAsync).not.toHaveBeenCalled();
    expect(mockN.setNotificationChannelAsync).not.toHaveBeenCalled();
    expect(mockN.getExpoPushTokenAsync).not.toHaveBeenCalled();
    expect(mockRegister).not.toHaveBeenCalled();
  });

  it('skips without an EAS projectId', async () => {
    mockProjectId = undefined;
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    await expect(registerDevice(client)).resolves.toBeNull();
    expect(mockN.getExpoPushTokenAsync).not.toHaveBeenCalled();
    warn.mockRestore();
  });
});

describe('usePushRegistration', () => {
  it('listens for token changes in a development build', async () => {
    await render(<PushProbe />);
    expect(mockN.addPushTokenListener).toHaveBeenCalledTimes(1);
  });

  it('does nothing in Expo Go instead of crashing', async () => {
    mockExpoGo = true;
    await render(<PushProbe />);
    expect(mockN.addPushTokenListener).not.toHaveBeenCalled();
    expect(mockN.getPermissionsAsync).not.toHaveBeenCalled();
  });
});
