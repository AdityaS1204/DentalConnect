import { submitClinicCertificate, submitConsultantDocuments } from '../verification';
import type { DentalConnectClient } from '../../client';

interface MakeClientOpts {
  user?: { id: string } | null;
  updateError?: Record<string, { message: string }>;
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
        eq: jest.fn(async (eqCol: string, eqVal: unknown) => {
          calls.updates.push({ table, patch, eqCol, eqVal });
          return { error: opts.updateError?.[table] ?? null };
        }),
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
});
