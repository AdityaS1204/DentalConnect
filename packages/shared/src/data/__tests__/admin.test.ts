import {
  getVerificationDetail,
  isCurrentUserAdmin,
  listVerificationQueue,
  setVerificationStatus,
} from '../admin';
import type { DentalConnectClient } from '../../client';

interface TableCfg {
  list?: unknown[];
  row?: unknown;
  updateError?: { message: string } | null;
  listError?: { message: string } | null;
}

function makeClient(opts: { user?: { id: string } | null; tables?: Record<string, TableCfg> } = {}) {
  const user = opts.user === undefined ? { id: 'admin-1' } : opts.user;
  const tables = opts.tables ?? {};
  const calls = { updates: [] as { table: string; patch: Record<string, unknown>; eq?: [string, unknown] }[] };

  const client = {
    auth: { getUser: jest.fn(async () => ({ data: { user }, error: null })) },
    from: jest.fn((table: string) => {
      const cfg = tables[table] ?? {};
      const builder: Record<string, unknown> = {
        select: () => builder,
        eq: () => builder,
        order: () => builder,
        single: async () => ({ data: cfg.row ?? null, error: null }),
        maybeSingle: async () => ({ data: cfg.row ?? null, error: null }),
        // Thenable so `await from().select().eq()` resolves to the list result.
        then: (resolve: (v: unknown) => void) =>
          resolve({ data: cfg.list ?? [], error: cfg.listError ?? null }),
        update: (patch: Record<string, unknown>) => {
          const rec = { table, patch } as { table: string; patch: Record<string, unknown>; eq?: [string, unknown] };
          calls.updates.push(rec);
          return {
            eq: async (col: string, val: unknown) => {
              rec.eq = [col, val];
              return { error: cfg.updateError ?? null };
            },
          };
        },
      };
      return builder;
    }),
  } as unknown as DentalConnectClient;

  return { client, calls };
}

describe('listVerificationQueue', () => {
  it('maps clinic rows (embed as object) to queue items', async () => {
    const { client } = makeClient({
      tables: {
        profiles: {
          list: [
            {
              id: 'p1',
              full_name: 'Dr. Asha Rao',
              status: 'pending',
              created_at: '2026-12-01',
              clinic_profiles: { clinic_name: 'Smile Dental', city: 'Pune' },
            },
          ],
        },
      },
    });
    const items = await listVerificationQueue(client, 'clinic');
    expect(items).toEqual([
      {
        id: 'p1',
        fullName: 'Dr. Asha Rao',
        status: 'pending',
        createdAt: '2026-12-01',
        primaryLabel: 'Smile Dental',
        secondaryLabel: 'Pune',
      },
    ]);
  });

  it('maps consultant rows (embed as array) and sorts newest first', async () => {
    const { client } = makeClient({
      tables: {
        profiles: {
          list: [
            {
              id: 'old',
              full_name: 'Dr. B',
              status: 'pending',
              created_at: '2026-11-01',
              consultant_profiles: [{ specialty: 'Endodontist', current_city: 'Chennai' }],
            },
            {
              id: 'new',
              full_name: 'Dr. A',
              status: 'pending',
              created_at: '2026-12-05',
              consultant_profiles: [{ specialty: 'Periodontist', current_city: 'Delhi' }],
            },
          ],
        },
      },
    });
    const items = await listVerificationQueue(client, 'consultant');
    expect(items.map((i) => i.id)).toEqual(['new', 'old']);
    expect(items[0].primaryLabel).toBe('Periodontist');
    expect(items[1].secondaryLabel).toBe('Chennai');
  });
});

describe('getVerificationDetail', () => {
  it('returns the profile and clinic row for a clinic', async () => {
    const { client } = makeClient({
      tables: {
        profiles: { row: { id: 'p1', role: 'clinic', status: 'pending' } },
        clinic_profiles: { row: { profile_id: 'p1', clinic_name: 'Smile', certificate_key: 'k.pdf' } },
      },
    });
    const detail = await getVerificationDetail(client, 'clinic', 'p1');
    expect(detail.profile).toMatchObject({ id: 'p1', role: 'clinic' });
    expect(detail.clinic).toMatchObject({ certificate_key: 'k.pdf' });
    expect(detail.consultant).toBeNull();
  });
});

describe('setVerificationStatus', () => {
  it('updates profiles.status by id', async () => {
    const { client, calls } = makeClient();
    await setVerificationStatus(client, 'p1', 'verified');
    expect(calls.updates).toEqual([{ table: 'profiles', patch: { status: 'verified' }, eq: ['id', 'p1'] }]);
  });

  it('throws on update error', async () => {
    const { client } = makeClient({ tables: { profiles: { updateError: { message: 'rls denied' } } } });
    await expect(setVerificationStatus(client, 'p1', 'rejected')).rejects.toMatchObject({
      message: 'rls denied',
    });
  });
});

describe('isCurrentUserAdmin', () => {
  it('is true when an admins row exists for the session user', async () => {
    const { client } = makeClient({ tables: { admins: { row: { user_id: 'admin-1' } } } });
    expect(await isCurrentUserAdmin(client)).toBe(true);
  });

  it('is false when there is no admins row', async () => {
    const { client } = makeClient({ tables: { admins: { row: null } } });
    expect(await isCurrentUserAdmin(client)).toBe(false);
  });

  it('is false when signed out', async () => {
    const { client } = makeClient({ user: null });
    expect(await isCurrentUserAdmin(client)).toBe(false);
  });
});
