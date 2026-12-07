import { submitClinicCertificate, submitConsultantDocuments } from '../verification';
import type { DentalConnectClient } from '../../client';

interface MakeClientOpts {
  user?: { id: string } | null;
  updateError?: Record<string, { message: string }>;
  /** Rows matched by the update per table (default 1). 0 = row missing / RLS-filtered. */
  rows?: Record<string, number>;
}

function makeClient(opts: MakeClientOpts = {}) {
  const user = opts.user === undefined ? { id: 'user-1' } : opts.user;
  const calls = {
    updates: [] as { table: string; patch: Record<string, unknown>; eqCol: string; eqVal: unknown }[],
  };
  const client = {
    auth: {
      getUser: jest.fn(async () => ({ data: { user }, error: null })),
    },
    from: jest.fn((table: string) => ({
      update: jest.fn((patch: Record<string, unknown>) => ({
        eq: jest.fn((eqCol: string, eqVal: unknown) => ({
          select: jest.fn(async () => {
            calls.updates.push({ table, patch, eqCol, eqVal });
            const error = opts.updateError?.[table] ?? null;
            const count = opts.rows?.[table] ?? 1;
            return { data: error ? null : Array.from({ length: count }, () => ({ id: eqVal })), error };
          }),
        })),
      })),
    })),
  } as unknown as DentalConnectClient;
  return { client, calls };
}

describe('submitClinicCertificate', () => {
  it('writes certificate_key then moves the profile to pending', async () => {
    const { client, calls } = makeClient();
    await submitClinicCertificate(client, 'verification/user-1/abc.pdf');

    expect(calls.updates).toEqual([
      {
        table: 'clinic_profiles',
        patch: { certificate_key: 'verification/user-1/abc.pdf' },
        eqCol: 'profile_id',
        eqVal: 'user-1',
      },
      { table: 'profiles', patch: { status: 'pending' }, eqCol: 'id', eqVal: 'user-1' },
    ]);
  });

  it('throws when there is no signed-in user', async () => {
    const { client, calls } = makeClient({ user: null });
    await expect(submitClinicCertificate(client, 'https://x/y.pdf')).rejects.toThrow('Not signed in');
    expect(calls.updates).toHaveLength(0);
  });

  it('surfaces a clinic_profiles update error and does not touch profiles', async () => {
    const { client, calls } = makeClient({ updateError: { clinic_profiles: { message: 'rls denied' } } });
    await expect(submitClinicCertificate(client, 'https://x/y.pdf')).rejects.toMatchObject({
      message: 'rls denied',
    });
    expect(calls.updates.map((u) => u.table)).toEqual(['clinic_profiles']);
  });

  it('throws when no clinic_profiles row was updated (missing row) instead of silently succeeding', async () => {
    const { client, calls } = makeClient({ rows: { clinic_profiles: 0 } });
    await expect(submitClinicCertificate(client, 'k')).rejects.toThrow(
      'No clinic profile found for this account',
    );
    expect(calls.updates.map((u) => u.table)).toEqual(['clinic_profiles']);
  });

  it('throws when the profiles status update matched no row', async () => {
    const { client } = makeClient({ rows: { profiles: 0 } });
    await expect(submitClinicCertificate(client, 'k')).rejects.toThrow(
      'No profile found for this account',
    );
  });
});

describe('submitConsultantDocuments', () => {
  it('writes both doc keys then moves the profile to pending', async () => {
    const { client, calls } = makeClient();
    await submitConsultantDocuments(client, {
      dciDocKey: 'verification/user-1/dci.pdf',
      mdsDocKey: 'verification/user-1/mds.pdf',
    });

    expect(calls.updates).toEqual([
      {
        table: 'consultant_profiles',
        patch: {
          dci_doc_key: 'verification/user-1/dci.pdf',
          mds_doc_key: 'verification/user-1/mds.pdf',
        },
        eqCol: 'profile_id',
        eqVal: 'user-1',
      },
      { table: 'profiles', patch: { status: 'pending' }, eqCol: 'id', eqVal: 'user-1' },
    ]);
  });

  it('throws when signed out', async () => {
    const { client, calls } = makeClient({ user: null });
    await expect(
      submitConsultantDocuments(client, { dciDocKey: 'a', mdsDocKey: 'b' }),
    ).rejects.toThrow('Not signed in');
    expect(calls.updates).toHaveLength(0);
  });

  it('throws when no consultant_profiles row was updated', async () => {
    const { client } = makeClient({ rows: { consultant_profiles: 0 } });
    await expect(
      submitConsultantDocuments(client, { dciDocKey: 'a', mdsDocKey: 'b' }),
    ).rejects.toThrow('No specialist profile found for this account');
  });
});
