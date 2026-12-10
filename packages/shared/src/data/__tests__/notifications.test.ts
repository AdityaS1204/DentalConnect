import {
  badgeLabel,
  getUnreadNotificationCount,
  listMyNotifications,
  markNotificationsRead,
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
