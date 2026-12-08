import { registerPushToken, unregisterPushToken } from '../notifications';
import type { DentalConnectClient } from '../../client';

function makeClient(error: { message: string } | null = null) {
  const rpc = jest.fn(async () => ({ data: null, error }));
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
