import {
  accountActionNeedsNote,
  adminCloseRequest,
  adminGetRequest,
  adminListRequests,
  adminSetProfileStatus,
  allowedAccountActions,
  getAdminStats,
  getVerificationDetail,
  isCurrentUserAdmin,
  listAdminAccounts,
  listAdminActions,
} from '../admin';
import type { DentalConnectClient } from '../../client';

interface TableCfg {
  list?: unknown[];
  row?: unknown;
  updateError?: { message: string } | null;
  listError?: { message: string } | null;
}

function makeClient(
  opts: {
    user?: { id: string } | null;
    tables?: Record<string, TableCfg>;
    rpc?: { data?: unknown; error?: { message: string } | null };
  } = {},
) {
  const user = opts.user === undefined ? { id: 'admin-1' } : opts.user;
  const tables = opts.tables ?? {};
  const calls = {
    updates: [] as { table: string; patch: Record<string, unknown>; eq?: [string, unknown] }[],
    eqs: [] as [string, unknown][],
    rpc: [] as [string, unknown][],
  };

  const client = {
    auth: { getUser: jest.fn(async () => ({ data: { user }, error: null })) },
    from: jest.fn((table: string) => {
      const cfg = tables[table] ?? {};
      const builder: Record<string, unknown> = {
        select: () => builder,
        eq: (col: string, val: unknown) => {
          calls.eqs.push([col, val]);
          return builder;
        },
        order: () => builder,
        limit: () => builder,
        single: async () => ({ data: cfg.row ?? null, error: null }),
        maybeSingle: async () => ({ data: cfg.row ?? null, error: null }),
        // Thenable so `await from().select().eq()` resolves to the list result.
        then: (resolve: (v: unknown) => void) =>
          resolve({ data: cfg.list ?? [], error: cfg.listError ?? null }),
        update: (patch: Record<string, unknown>) => {
          const rec = { table, patch } as {
            table: string;
            patch: Record<string, unknown>;
            eq?: [string, unknown];
          };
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
    rpc: jest.fn(async (fn: string, args: unknown) => {
      calls.rpc.push([fn, args]);
      return { data: opts.rpc?.data ?? null, error: opts.rpc?.error ?? null };
    }),
  } as unknown as DentalConnectClient;

  return { client, calls };
}

const clinicRow = (over: Record<string, unknown> = {}) => ({
  id: 'p1',
  full_name: 'Dr. Asha Rao',
  status: 'pending',
  created_at: '2026-12-01',
  review_note: null,
  clinic_profiles: {
    clinic_name: 'Smile Dental',
    city: 'Pune',
    owner_dentist_name: 'Dr. Asha Rao',
    registration_id: 'MH-123',
    certificate_key: 'k.pdf',
  },
  ...over,
});

describe('listAdminAccounts', () => {
  it('maps clinic rows (embed as object) to table items', async () => {
    const { client, calls } = makeClient({ tables: { profiles: { list: [clinicRow()] } } });
    const items = await listAdminAccounts(client, 'clinic', { status: 'pending' });
    expect(items).toEqual([
      {
        id: 'p1',
        fullName: 'Dr. Asha Rao',
        status: 'pending',
        createdAt: '2026-12-01',
        primaryLabel: 'Smile Dental',
        secondaryLabel: 'Pune',
        detailLabel: 'Dr. Asha Rao',
        regNo: 'MH-123',
        docsUploaded: 1,
        docsRequired: 1,
        reviewNote: null,
        avatarUrl: null,
      },
    ]);
    expect(calls.eqs).toEqual([
      ['role', 'clinic'],
      ['status', 'pending'],
    ]);
  });

  it('maps consultant rows (embed as array), counts documents, sorts newest first', async () => {
    const consultant = (id: string, created: string, specialty: string, mds: string | null) => ({
      id,
      full_name: `Dr. ${id}`,
      status: 'verified',
      created_at: created,
      review_note: null,
      consultant_profiles: [
        {
          specialty,
          current_city: 'Chennai',
          qualifications: 'MDS',
          dci_registration_no: 'DCI-9',
          dci_doc_key: 'dci.pdf',
          mds_doc_key: mds,
        },
      ],
    });
    const { client, calls } = makeClient({
      tables: {
        profiles: {
          list: [
            consultant('old', '2026-11-01', 'Endodontist', null),
            consultant('new', '2026-12-05', 'Periodontist', 'm'),
          ],
        },
      },
    });
    const items = await listAdminAccounts(client, 'consultant', { status: 'all' });
    expect(items.map((i) => [i.id, i.primaryLabel, i.docsUploaded, i.docsRequired])).toEqual([
      ['new', 'Periodontist', 2, 2],
      ['old', 'Endodontist', 1, 2],
    ]);
    expect(calls.eqs).toEqual([['role', 'consultant']]);
  });

  it('filters by a case-insensitive query over name, clinic, city and reg no', async () => {
    const rows = [
      clinicRow(),
      clinicRow({
        id: 'p2',
        full_name: 'Dr. Ravi',
        clinic_profiles: {
          clinic_name: 'Apex',
          city: 'Delhi',
          owner_dentist_name: null,
          registration_id: null,
          certificate_key: null,
        },
      }),
    ];
    const { client } = makeClient({ tables: { profiles: { list: rows } } });
    expect((await listAdminAccounts(client, 'clinic', { query: 'delhi' })).map((i) => i.id)).toEqual(['p2']);
    expect((await listAdminAccounts(client, 'clinic', { query: 'mh-1' })).map((i) => i.id)).toEqual(['p1']);
    expect((await listAdminAccounts(client, 'clinic', { query: '  ' })).length).toBe(2);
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

describe('account actions', () => {
  it('offers actions by state', () => {
    expect(allowedAccountActions('pending')).toEqual(['approve', 'request_documents', 'reject']);
    expect(allowedAccountActions('rejected')).toEqual(['approve', 'request_documents']);
    expect(allowedAccountActions('verified')).toEqual(['suspend']);
    expect(allowedAccountActions('suspended')).toEqual(['reinstate']);
    expect(allowedAccountActions('incomplete')).toEqual([]);
  });

  it('requires a note when the user must be told why', () => {
    expect(
      ['approve', 'reject', 'request_documents', 'suspend', 'reinstate'].map((a) =>
        accountActionNeedsNote(a as never),
      ),
    ).toEqual([false, true, true, true, false]);
  });

  it('calls the admin RPC with a trimmed note (empty -> null)', async () => {
    const { client, calls } = makeClient({ rpc: { data: 'suspended' } });
    expect(await adminSetProfileStatus(client, 'p1', 'suspend', '  Fake docs ')).toBe('suspended');
    await adminSetProfileStatus(client, 'p1', 'approve', '   ');
    expect(calls.rpc).toEqual([
      ['admin_set_profile_status', { p_profile_id: 'p1', p_action: 'suspend', p_note: 'Fake docs' }],
      ['admin_set_profile_status', { p_profile_id: 'p1', p_action: 'approve', p_note: null }],
    ]);
  });

  it('surfaces server refusals', async () => {
    const { client } = makeClient({
      rpc: { error: { message: 'Cannot suspend an account that is pending' } },
    });
    await expect(adminSetProfileStatus(client, 'p1', 'suspend', 'x')).rejects.toMatchObject({
      message: 'Cannot suspend an account that is pending',
    });
  });
});

describe('dashboard, log and request monitor', () => {
  it('reads the stats row', async () => {
    const { client } = makeClient({ rpc: { data: [{ clinics_total: 3 }] } });
    expect(await getAdminStats(client)).toEqual({ clinics_total: 3 });
  });

  it('lists the log, optionally for one target', async () => {
    const { client, calls } = makeClient({
      tables: { admin_actions: { list: [{ id: '7', action: 'approve' }] } },
    });
    expect(await listAdminActions(client, { targetId: 'p1' })).toEqual([{ id: 7, action: 'approve' }]);
    expect(calls.eqs).toEqual([['target_id', 'p1']]);
  });

  it('lists, reads and closes requests', async () => {
    const { client, calls } = makeClient({ rpc: { data: [{ id: 'r1' }] } });
    expect(await adminListRequests(client, 'active')).toEqual([{ id: 'r1' }]);
    expect(await adminGetRequest(client, 'r1')).toEqual({ id: 'r1' });
    await adminCloseRequest(client, 'r1', ' Spam ');
    expect(calls.rpc).toEqual([
      ['admin_list_requests', { p_filter: 'active' }],
      ['admin_get_request', { p_id: 'r1' }],
      ['admin_close_request', { p_id: 'r1', p_note: 'Spam' }],
    ]);
  });

  it('returns null for a missing request', async () => {
    const { client } = makeClient({ rpc: { data: [] } });
    expect(await adminGetRequest(client, 'nope')).toBeNull();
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
