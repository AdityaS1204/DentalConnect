import {
  countSavedConsultants,
  getConsultantPublic,
  saveConsultant,
  searchConsultants,
  unsaveConsultant,
} from '../discovery';
import { getMyPresence, isPresenceActive, setAvailableNow } from '../presence';
import { consultantLocationToPatch } from '../../schemas/profile';
import type { DentalConnectClient } from '../../client';

type Result = { data?: unknown; error?: { message: string; code?: string } | null; count?: number | null };

/** Chainable PostgREST/rpc mock: records calls; every terminal await resolves `next`. */
function makeClient(opts: { user?: { id: string } | null; result?: Result } = {}) {
  const user = opts.user === undefined ? { id: 'clinic-1' } : opts.user;
  const result = { data: null, error: null, count: null, ...opts.result };
  const calls: { op: string; args: unknown[] }[] = [];
  const chain = (): Record<string, unknown> => {
    const c: Record<string, unknown> = {};
    for (const op of ['select', 'insert', 'delete', 'eq', 'maybeSingle']) {
      c[op] = (...args: unknown[]) => {
        calls.push({ op, args });
        return c;
      };
    }
    c.then = (resolve: (v: unknown) => unknown) => resolve(result);
    return c;
  };
  const client = {
    auth: { getUser: jest.fn(async () => ({ data: { user }, error: null })) },
    from: jest.fn((table: string) => {
      calls.push({ op: 'from', args: [table] });
      return chain();
    }),
    rpc: jest.fn(async (fn: string, args: unknown) => {
      calls.push({ op: 'rpc', args: [fn, args] });
      return result;
    }),
  } as unknown as DentalConnectClient;
  return { client, calls };
}

describe('searchConsultants', () => {
  it('calls the search RPC with mapped filters and returns rows', async () => {
    const rows = [{ id: 'c1', full_name: 'Dr. A', distance_km: 3.2 }];
    const { client, calls } = makeClient({ result: { data: rows } });
    await expect(
      searchConsultants(client, { specialty: 'Endodontist', query: ' meh ', radiusKm: 20, availableOnly: true }),
    ).resolves.toEqual(rows);
    expect(calls).toEqual([
      {
        op: 'rpc',
        args: [
          'search_consultants',
          { p_specialty: 'Endodontist', p_query: 'meh', p_radius_km: 20, p_available_only: true },
        ],
      },
    ]);
  });

  it('sends nulls for unset filters and returns [] for no data', async () => {
    const { client, calls } = makeClient({ result: { data: null } });
    await expect(searchConsultants(client, {})).resolves.toEqual([]);
    expect(calls[0]!.args[1]).toEqual({
      p_specialty: null,
      p_query: null,
      p_radius_km: null,
      p_available_only: false,
    });
  });

  it('surfaces RPC errors (e.g. migration not applied)', async () => {
    const { client } = makeClient({ result: { error: { message: 'function search_consultants does not exist' } } });
    await expect(searchConsultants(client, {})).rejects.toMatchObject({
      message: 'function search_consultants does not exist',
    });
  });
});

describe('getConsultantPublic', () => {
  it('returns the single row or null', async () => {
    const { client, calls } = makeClient({ result: { data: [{ id: 'c1' }] } });
    await expect(getConsultantPublic(client, 'c1')).resolves.toEqual({ id: 'c1' });
    expect(calls[0]).toEqual({ op: 'rpc', args: ['get_consultant_public', { p_consultant_id: 'c1' }] });

    const empty = makeClient({ result: { data: [] } });
    await expect(getConsultantPublic(empty.client, 'nope')).resolves.toBeNull();
  });
});

describe('saved specialists', () => {
  it('saves for the signed-in clinic', async () => {
    const { client, calls } = makeClient();
    await saveConsultant(client, 'c1');
    expect(calls).toEqual([
      { op: 'from', args: ['saved_consultants'] },
      { op: 'insert', args: [{ clinic_id: 'clinic-1', consultant_id: 'c1' }] },
    ]);
  });

  it('treats an already-saved specialist (unique violation) as success', async () => {
    const { client } = makeClient({ result: { error: { message: 'duplicate key', code: '23505' } } });
    await expect(saveConsultant(client, 'c1')).resolves.toBeUndefined();
  });

  it('unsaves only the clinic’s own bookmark', async () => {
    const { client, calls } = makeClient();
    await unsaveConsultant(client, 'c1');
    expect(calls).toEqual([
      { op: 'from', args: ['saved_consultants'] },
      { op: 'delete', args: [] },
      { op: 'eq', args: ['clinic_id', 'clinic-1'] },
      { op: 'eq', args: ['consultant_id', 'c1'] },
    ]);
  });

  it('counts saved specialists', async () => {
    const { client } = makeClient({ result: { count: 6 } });
    await expect(countSavedConsultants(client)).resolves.toBe(6);
  });

  it('requires a session to save', async () => {
    const { client } = makeClient({ user: null });
    await expect(saveConsultant(client, 'c1')).rejects.toThrow('Not signed in');
  });
});

describe('presence ("Available now")', () => {
  const now = new Date('2026-12-08T10:00:00Z');

  it('isPresenceActive requires available + unexpired', () => {
    expect(isPresenceActive(null, now)).toBe(false);
    expect(isPresenceActive({ available: true, expires_at: '2026-12-08T12:00:00Z' }, now)).toBe(true);
    expect(isPresenceActive({ available: true, expires_at: '2026-12-08T09:59:59Z' }, now)).toBe(false);
    expect(isPresenceActive({ available: false, expires_at: '2026-12-08T12:00:00Z' }, now)).toBe(false);
  });

  it('going available sends coordinates; going offline sends none', async () => {
    const on = makeClient({ result: { data: { available: true } } });
    await setAvailableNow(on.client, { latitude: 18.5, longitude: 73.8 });
    expect(on.calls[0]).toEqual({
      op: 'rpc',
      args: ['set_my_presence', { p_available: true, p_latitude: 18.5, p_longitude: 73.8 }],
    });

    const off = makeClient({ result: { data: { available: false } } });
    await setAvailableNow(off.client, null);
    expect(off.calls[0]).toEqual({ op: 'rpc', args: ['set_my_presence', { p_available: false }] });
  });

  it('reads my presence row', async () => {
    const { client, calls } = makeClient({ result: { data: { available: true } } });
    await expect(getMyPresence(client)).resolves.toEqual({ available: true });
    expect(calls.map((c) => c.op)).toEqual(['from', 'select', 'eq', 'maybeSingle']);
  });
});

describe('consultantLocationToPatch', () => {
  it('stores base coordinates when detected', () => {
    expect(
      consultantLocationToPatch({ currentCity: ' Pune ', travelRadiusKm: '20', latitude: 18.5, longitude: 73.8 }),
    ).toEqual({ current_city: 'Pune', travel_radius_km: 20, base_latitude: 18.5, base_longitude: 73.8 });
  });

  it('keeps existing coordinates when not re-detected', () => {
    expect(consultantLocationToPatch({ currentCity: 'Pune' })).toEqual({
      current_city: 'Pune',
      travel_radius_km: null,
    });
  });
});
