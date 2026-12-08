// Run: bun run test:functions   (deno test supabase/functions)
import { assertEquals } from 'jsr:@std/assert@1';
import {
  createHandler,
  type DispatchDeps,
  dispatchRows,
  type ExpoMessage,
  type ExpoTicket,
  type OutboxRow,
  safeEqual,
} from './handler.ts';

const row = (id: number, tokens: string[]): OutboxRow => ({
  id,
  user_id: `u${id}`,
  title: `T${id}`,
  body: `B${id}`,
  data: { url: `/clinic-requests/${id}` },
  tokens,
});

function deps(rows: OutboxRow[][], send: DispatchDeps['send'], log: unknown[] = []): DispatchDeps {
  const queue = [...rows];
  return {
    env: (n) => (n === 'NOTIFY_DISPATCH_SECRET' ? 'secret' : undefined),
    claim: () => Promise.resolve(queue.shift() ?? []),
    send,
    finish: (sent, failed, error) => {
      log.push({ sent, failed, error });
      return Promise.resolve();
    },
    removeTokens: (t) => {
      log.push({ removed: t });
      return Promise.resolve();
    },
  };
}

const post = (secret?: string) =>
  new Request('http://localhost/notify-dispatch', {
    method: 'POST',
    headers: secret ? { 'x-dispatch-secret': secret } : {},
    body: '{}',
  });

const allOk = (msgs: ExpoMessage[]) => Promise.resolve(msgs.map((): ExpoTicket => ({ status: 'ok' })));

Deno.test('rejects missing or wrong secret', async () => {
  const h = createHandler(deps([], allOk));
  assertEquals((await h(post())).status, 403);
  assertEquals((await h(post('nope'))).status, 403);
  assertEquals((await h(new Request('http://x', { method: 'GET' }))).status, 405);
});

Deno.test('500 when the secret env is not configured', async () => {
  const d = deps([], allOk);
  const h = createHandler({ ...d, env: () => undefined });
  assertEquals((await h(post('secret'))).status, 500);
});

Deno.test('sends one message per device and marks rows sent', async () => {
  const sentMsgs: ExpoMessage[] = [];
  const log: unknown[] = [];
  const h = createHandler(
    deps([[row(1, ['ExponentPushToken[a]', 'ExponentPushToken[b]']), row(2, [])]], (m) => {
      sentMsgs.push(...m);
      return allOk(m);
    }, log),
  );
  const res = await h(post('secret'));
  assertEquals(res.status, 200);
  assertEquals(await res.json(), { claimed: 2, sent: 2, failed: 0, removedTokens: 0 });
  assertEquals(sentMsgs.map((m) => m.to), ['ExponentPushToken[a]', 'ExponentPushToken[b]']);
  assertEquals(sentMsgs[0].channelId, 'consultations');
  assertEquals(sentMsgs[0].data, { url: '/clinic-requests/1' });
  assertEquals(log, [{ sent: [1, 2], failed: [], error: null }]);
});

Deno.test('DeviceNotRegistered drops the token without retrying the row', async () => {
  const r = await dispatchRows([row(1, ['ExponentPushToken[dead]'])], () =>
    Promise.resolve([{ status: 'error', message: 'gone', details: { error: 'DeviceNotRegistered' } }]),
  );
  assertEquals(r, { sent: [1], failed: [], error: null, deadTokens: ['ExponentPushToken[dead]'] });
});

Deno.test('other ticket errors retry the row unless another device got it', async () => {
  const r = await dispatchRows(
    [row(1, ['ExponentPushToken[a]', 'ExponentPushToken[b]']), row(2, ['ExponentPushToken[c]'])],
    () =>
      Promise.resolve([
        { status: 'ok' },
        { status: 'error', message: 'rate' },
        { status: 'error', message: 'MessageRateExceeded' },
      ]),
  );
  assertEquals(r.sent, [1]);
  assertEquals(r.failed, [2]);
  assertEquals(r.error, 'MessageRateExceeded');
});

Deno.test('HTTP failure fails every row in that batch and stops the loop', async () => {
  const log: unknown[] = [];
  const h = createHandler(
    deps([[row(1, ['ExponentPushToken[a]'])], [row(2, ['ExponentPushToken[b]'])]], () => Promise.reject(new Error('Expo push 503')), log),
  );
  const res = await h(post('secret'));
  assertEquals(await res.json(), { claimed: 1, sent: 0, failed: 1, removedTokens: 0 });
  assertEquals(log, [{ sent: [], failed: [1], error: 'Expo push 503' }]);
});

Deno.test('batches Expo requests at 100 messages', async () => {
  const sizes: number[] = [];
  const tokens = Array.from({ length: 250 }, (_, i) => `ExponentPushToken[${i}]`);
  await dispatchRows([row(1, tokens)], (m) => {
    sizes.push(m.length);
    return allOk(m);
  });
  assertEquals(sizes, [100, 100, 50]);
});

Deno.test('safeEqual', () => {
  assertEquals(safeEqual('abc', 'abc'), true);
  assertEquals(safeEqual('abc', 'abd'), false);
  assertEquals(safeEqual('abc', 'abcd'), false);
});
