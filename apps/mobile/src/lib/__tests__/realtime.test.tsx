import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, render } from '@testing-library/react-native';
import React from 'react';
import { AppState, Text } from 'react-native';

type Status = 'SUBSCRIBED' | 'CHANNEL_ERROR' | 'TIMED_OUT' | 'CLOSED';
type FakeChannel = {
  topic: string;
  opts: unknown;
  onBroadcast: ((msg: { payload: unknown }) => void) | null;
  onStatus: ((s: Status, err?: unknown) => void) | null;
  on: (type: string, filter: unknown, cb: (msg: { payload: unknown }) => void) => FakeChannel;
  subscribe: (cb: (s: Status, err?: unknown) => void) => FakeChannel;
};

const mockChannels: FakeChannel[] = [];
const mockClient = {
  channel: jest.fn((topic: string, opts: unknown) => {
    const ch: FakeChannel = {
      topic,
      opts,
      onBroadcast: null,
      onStatus: null,
      on(_t, _f, cb) {
        ch.onBroadcast = cb;
        return ch;
      },
      subscribe(cb) {
        ch.onStatus = cb;
        return ch;
      },
    };
    mockChannels.push(ch);
    return ch;
  }),
  removeChannel: jest.fn(async (_ch: unknown) => 'ok'),
  realtime: { disconnect: jest.fn(), setAuth: jest.fn(async (_t?: string) => {}) },
  auth: { getSession: jest.fn(async () => ({ data: { session: { access_token: 'fresh-jwt' } } })) },
};
jest.mock('@/lib/supabase', () => ({ supabase: mockClient }));

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { RealtimeProvider, useRealtimeRefresh, RECONNECT_BACKOFF_MS } = require('@/lib/realtime') as typeof import('@/lib/realtime');

let appStateHandler: ((s: string) => void) | null = null;
const latest = () => mockChannels[mockChannels.length - 1];

function Probe({ id, onHit }: { id?: string; onHit: (who: string) => void }) {
  useRealtimeRefresh(() => onHit(id ?? 'list'), id);
  return <Text>probe</Text>;
}

beforeEach(() => {
  jest.useFakeTimers();
  mockChannels.length = 0;
  jest.clearAllMocks();
  jest.spyOn(AppState, 'addEventListener').mockImplementation(((_e: string, h: (s: string) => void) => {
    appStateHandler = h;
    return { remove: jest.fn() };
  }) as never);
});

afterEach(() => {
  jest.useRealTimers();
});

const mount = async (hits: string[]) =>
  render(
    <RealtimeProvider userId="u1">
      <Probe onHit={(w) => hits.push(w)} />
      <Probe id="c1" onHit={(w) => hits.push(w)} />
    </RealtimeProvider>,
  );

describe('RealtimeProvider', () => {
  it('joins the private user topic and routes pings to matching listeners', async () => {
    const hits: string[] = [];
    await mount(hits);
    expect(mockClient.channel).toHaveBeenCalledWith('user:u1', { config: { private: true } });
    await act(async () => latest().onStatus!('SUBSCRIBED'));
    expect(hits).toEqual([]); // first join is not a resync

    await act(async () => latest().onBroadcast!({ payload: { consultation_id: 'c2', kind: 'reaction.interested' } }));
    expect(hits).toEqual(['list']);
    await act(async () => latest().onBroadcast!({ payload: { consultation_id: 'c1', kind: 'reaction.filled' } }));
    expect(hits).toEqual(['list', 'list', 'c1']);
  });

  it('retries with backoff after CHANNEL_ERROR, then resyncs everyone', async () => {
    const hits: string[] = [];
    await mount(hits);
    const first = latest();
    await act(async () => first.onStatus!('CHANNEL_ERROR', new Error('boom')));
    expect(mockClient.removeChannel).toHaveBeenCalledWith(first);
    expect(mockChannels).toHaveLength(1);

    await act(async () => jest.advanceTimersByTime(RECONNECT_BACKOFF_MS[0]));
    expect(mockChannels).toHaveLength(2);
    await act(async () => latest().onStatus!('TIMED_OUT'));
    await act(async () => jest.advanceTimersByTime(RECONNECT_BACKOFF_MS[1] - 1));
    expect(mockChannels).toHaveLength(2); // still waiting: backoff grew
    await act(async () => jest.advanceTimersByTime(1));
    expect(mockChannels).toHaveLength(3);

    await act(async () => latest().onStatus!('SUBSCRIBED'));
    expect(hits.sort()).toEqual(['c1', 'list']);
  });

  it('ignores status callbacks from a channel it already dropped', async () => {
    const hits: string[] = [];
    await mount(hits);
    const first = latest();
    await act(async () => first.onStatus!('CHANNEL_ERROR'));
    await act(async () => first.onStatus!('CHANNEL_ERROR'));
    await act(async () => jest.advanceTimersByTime(RECONNECT_BACKOFF_MS[0]));
    expect(mockChannels).toHaveLength(2);
  });

  it('background: leaves and disconnects; foreground: fresh token, rejoin, resync', async () => {
    const hits: string[] = [];
    await mount(hits);
    const first = latest();
    await act(async () => first.onStatus!('SUBSCRIBED'));

    await act(async () => appStateHandler!('background'));
    expect(mockClient.removeChannel).toHaveBeenCalledWith(first);
    expect(mockClient.realtime.disconnect).toHaveBeenCalled();

    await act(async () => appStateHandler!('active'));
    expect(mockClient.auth.getSession).toHaveBeenCalled();
    expect(mockClient.realtime.setAuth).toHaveBeenCalledWith('fresh-jwt');
    expect(mockChannels).toHaveLength(2);
    await act(async () => latest().onStatus!('SUBSCRIBED'));
    expect(hits.sort()).toEqual(['c1', 'list']);
  });

  it('does nothing without a user', async () => {
    await render(
      <RealtimeProvider userId={null}>
        <Text>x</Text>
      </RealtimeProvider>,
    );
    expect(mockClient.channel).not.toHaveBeenCalled();
  });
});
