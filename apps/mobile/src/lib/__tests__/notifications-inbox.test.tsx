import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';
import React from 'react';
import { Text } from 'react-native';
import type { InboxNotification } from '@dc/shared';
import * as shared from '@dc/shared';
import * as Notifications from 'expo-notifications';
import NotificationsScreen from '@/app/notifications';
import { NotificationBell } from '@/components/notifications';

/** Header bell badge + the in-app inbox screen. */
const minutesAgo = (m: number) => new Date(Date.now() - m * 60_000).toISOString();
const n = (id: number, over: Partial<InboxNotification> = {}): InboxNotification => ({
  id,
  kind: 'consultation.new',
  title: `Title ${id}`,
  body: `Body ${id}`,
  data: { url: `/case/c${id}`, consultation_id: `c${id}` },
  created_at: minutesAgo(id),
  read_at: null,
  ...over,
});

let mockUnread = 0;
let mockPage: InboxNotification[] = [];

jest.mock('@/lib/supabase', () => ({ supabase: {}, isSupabaseConfigured: true }));
jest.mock('@dc/shared', () => ({
  ...(jest.requireActual('@dc/shared') as object),
  getUnreadNotificationCount: jest.fn(async () => mockUnread),
  listMyNotifications: jest.fn(async () => mockPage),
  markNotificationsRead: jest.fn(async () => {}),
}));

const list = shared.listMyNotifications as unknown as jest.Mock;
const markRead = shared.markNotificationsRead as unknown as jest.Mock;
const setBadge = Notifications.setBadgeCountAsync as unknown as jest.Mock;

const stub = (label: string) => {
  const Screen = () => <Text>{label}</Text>;
  Screen.displayName = label;
  return Screen;
};

function Home() {
  return (
    <>
      <Text>HOME</Text>
      <NotificationBell />
    </>
  );
}

const mount = (initialUrl = '/home') =>
  renderRouter(
    {
      home: Home,
      notifications: NotificationsScreen,
      'case/[id]': stub('CASE'),
    },
    { initialUrl },
  );

beforeEach(() => {
  mockUnread = 0;
  mockPage = [];
  list.mockClear();
  markRead.mockClear();
  setBadge.mockClear();
});

describe('Notification bell', () => {
  it('hides the badge with nothing unread', async () => {
    await mount();
    await waitFor(() => expect(setBadge).toHaveBeenCalledWith(0));
    expect(screen.queryByTestId('notification-badge')).toBeNull();
    expect(screen.getByLabelText('Notifications')).toBeTruthy();
  });

  it('shows the count (capped at 9+) and mirrors it on the app icon', async () => {
    mockUnread = 12;
    await mount();
    await waitFor(() => expect(screen.getByText('9+')).toBeTruthy());
    expect(screen.getByLabelText('Notifications, 12 unread')).toBeTruthy();
    expect(setBadge).toHaveBeenCalledWith(12);
  });

  it('opens the inbox', async () => {
    await mount();
    await fireEvent.press(screen.getByRole('button', { name: 'Notifications' }));
    await waitFor(() => expect(screen.getByText('Notifications')).toBeTruthy());
    expect(list).toHaveBeenCalled();
  });
});

describe('Notifications screen', () => {
  it('lists newest first, tints unread, and marks read up to the newest loaded', async () => {
    mockPage = [n(3), n(2), n(1, { read_at: minutesAgo(0) })];
    await mount('/notifications');
    await waitFor(() => expect(screen.getByText('Title 3')).toBeTruthy());
    expect(screen.getByText('Body 2')).toBeTruthy();
    expect(screen.getByText('3m')).toBeTruthy();
    expect(screen.getAllByTestId('unread-dot')).toHaveLength(2);
    expect(screen.getByLabelText(/^Unread\. Title 3/)).toBeTruthy();
    expect(screen.getByLabelText(/^Title 1/)).toBeTruthy();
    await waitFor(() => expect(markRead).toHaveBeenCalledWith({}, 3));
    expect(setBadge).toHaveBeenCalledWith(0);
  });

  it('does not call mark-read when everything is already read', async () => {
    mockPage = [n(1, { read_at: minutesAgo(0) })];
    await mount('/notifications');
    await waitFor(() => expect(screen.getByText('Title 1')).toBeTruthy());
    expect(markRead).not.toHaveBeenCalled();
  });

  it('opens the linked screen on tap', async () => {
    mockPage = [n(7)];
    await mount('/notifications');
    await waitFor(() => expect(screen.getByText('Title 7')).toBeTruthy());
    await fireEvent.press(screen.getByLabelText(/Title 7/));
    await waitFor(() => expect(screen.getByText('CASE')).toBeTruthy());
  });

  it('ignores links that are not plain app paths', async () => {
    mockPage = [n(8, { data: { url: 'https://evil.example' } })];
    await mount('/notifications');
    await waitFor(() => expect(screen.getByText('Title 8')).toBeTruthy());
    expect(screen.queryByRole('button', { name: /Title 8/ })).toBeNull();
  });

  it('shows an empty state', async () => {
    await mount('/notifications');
    await waitFor(() => expect(screen.getByText("You're all caught up")).toBeTruthy());
  });
});
