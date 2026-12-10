import {
  badgeLabel,
  getUnreadNotificationCount,
  listMyNotifications,
  markNotificationsRead,
  notificationTime,
  registerPushToken,
  unregisterPushToken,
} from '../notifications';
import type { DentalConnectClient } from '../../client';

function makeClient(error: { message: string } | null = null, data: unknown = null) {
  const rpc = jest.fn(async () => ({ data, error }));
  return { client: { rpc } as unknown as DentalConnectClient, rpc };
}

describe('push token RPCs', () => {
  it('registers with token + platform', async () => {
    const { client, rpc } = makeClient();
    await registerPushToken(client, 'ExponentPushToken[x]', 'android');
    expect(rpc).toHaveBeenCalledWith('register_push_token', { p_token: 'ExponentPushToken[x]', p_platform: 'android' });
  });

  it('unregisters', async () => {
    const { client, rpc } = makeClient();
    await unregisterPushToken(client, 'ExponentPushToken[x]');
    expect(rpc).toHaveBeenCalledWith('unregister_push_token', { p_token: 'ExponentPushToken[x]' });
  });

  it('throws RPC errors', async () => {
    const { client } = makeClient({ message: 'nope' });
    await expect(registerPushToken(client, 't', 'ios')).rejects.toEqual({ message: 'nope' });
  });
});

describe('inbox RPCs', () => {
  it('lists with paging args and normalises ids + data', async () => {
    const row = { id: '12', kind: 'consultation.new', title: 't', body: 'b', data: null, created_at: 'x', read_at: null };
    const { client, rpc } = makeClient(null, [row]);
    const out = await listMyNotifications(client, 40, 10);
    expect(rpc).toHaveBeenCalledWith('list_my_notifications', { p_before: 40, p_limit: 10 });
    expect(out).toEqual([{ ...row, id: 12, data: {} }]);
  });

  it('defaults to the first page', async () => {
    const { client, rpc } = makeClient(null, null);
    expect(await listMyNotifications(client)).toEqual([]);
    expect(rpc).toHaveBeenCalledWith('list_my_notifications', { p_before: null, p_limit: 30 });
  });

  it('reads the unread count', async () => {
    const { client, rpc } = makeClient(null, 4);
    expect(await getUnreadNotificationCount(client)).toBe(4);
    expect(rpc).toHaveBeenCalledWith('unread_notification_count');
  });

  it('marks read up to an id', async () => {
    const { client, rpc } = makeClient();
    await markNotificationsRead(client, 99);
    expect(rpc).toHaveBeenCalledWith('mark_notifications_read', { p_up_to: 99 });
  });

  it('badge label', () => {
    expect([0, 1, 9, 10, 250].map(badgeLabel)).toEqual([null, '1', '9', '9+', '9+']);
  });
});

describe('notificationTime', () => {
  const now = new Date('2026-12-10T12:00:00Z');
  const ago = (ms: number) => new Date(now.getTime() - ms).toISOString();
  it('formats compactly', () => {
    expect(notificationTime(ago(20_000), now)).toBe('Just now');
    expect(notificationTime(ago(5 * 60_000), now)).toBe('5m');
    expect(notificationTime(ago(3 * 3_600_000), now)).toBe('3h');
    expect(notificationTime(ago(26 * 3_600_000), now)).toBe('Yesterday');
    expect(notificationTime(ago(4 * 86_400_000), now)).toBe('4d');
    expect(notificationTime(ago(30 * 86_400_000), now)).toMatch(/^\d{1,2} Nov$/);
  });
});
