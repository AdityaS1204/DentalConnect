import { submitClinicCertificate } from '../verification';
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
  it('writes certificate_url then moves the profile to pending', async () => {
    const { client, calls } = makeClient();
    await submitClinicCertificate(client, 'https://cdn.example/doc.pdf');

    expect(calls.updates).toEqual([
      {
        table: 'clinic_profiles',
        patch: { certificate_url: 'https://cdn.example/doc.pdf' },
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
