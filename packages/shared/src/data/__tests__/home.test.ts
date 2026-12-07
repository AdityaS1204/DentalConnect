import { getMyClinicSummary, getMyConsultantSummary } from '../home';
import type { DentalConnectClient } from '../../client';

interface MakeClientOpts {
  user?: { id: string } | null;
  row?: Record<string, unknown> | null;
  error?: { message: string } | null;
}

function makeClient(opts: MakeClientOpts = {}) {
  const user = opts.user === undefined ? { id: 'user-1' } : opts.user;
  const calls: { table: string; columns: string; eqCol: string; eqVal: unknown }[] = [];
  const client = {
    auth: { getUser: jest.fn(async () => ({ data: { user }, error: null })) },
    from: jest.fn((table: string) => ({
      select: jest.fn((columns: string) => ({
        eq: jest.fn((eqCol: string, eqVal: unknown) => ({
          maybeSingle: jest.fn(async () => {
            calls.push({ table, columns, eqCol, eqVal });
            return { data: opts.error ? null : (opts.row ?? null), error: opts.error ?? null };
          }),
        })),
      })),
    })),
  } as unknown as DentalConnectClient;
  return { client, calls };
}

describe('getMyClinicSummary', () => {
  it("reads the signed-in clinic's name and city", async () => {
    const { client, calls } = makeClient({ row: { clinic_name: 'Advance Dental', city: 'Pune' } });
    await expect(getMyClinicSummary(client)).resolves.toEqual({
      clinicName: 'Advance Dental',
      city: 'Pune',
    });
    expect(calls).toEqual([
      { table: 'clinic_profiles', columns: 'clinic_name, city', eqCol: 'profile_id', eqVal: 'user-1' },
    ]);
  });

  it('returns null when the clinic row is missing', async () => {
    const { client } = makeClient({ row: null });
    await expect(getMyClinicSummary(client)).resolves.toBeNull();
  });

  it('returns null when signed out, without querying', async () => {
    const { client, calls } = makeClient({ user: null });
    await expect(getMyClinicSummary(client)).resolves.toBeNull();
    expect(calls).toHaveLength(0);
  });

  it('surfaces a query error', async () => {
    const { client } = makeClient({ error: { message: 'permission denied' } });
    await expect(getMyClinicSummary(client)).rejects.toMatchObject({ message: 'permission denied' });
  });
});

describe('getMyConsultantSummary', () => {
  it("reads the signed-in consultant's specialty and city", async () => {
    const { client, calls } = makeClient({
      row: { specialty: 'Endodontist', current_city: 'Pune' },
    });
    await expect(getMyConsultantSummary(client)).resolves.toEqual({
      specialty: 'Endodontist',
      city: 'Pune',
    });
    expect(calls[0]).toMatchObject({ table: 'consultant_profiles', eqCol: 'profile_id' });
  });

  it('returns null when the consultant row is missing', async () => {
    const { client } = makeClient({ row: null });
    await expect(getMyConsultantSummary(client)).resolves.toBeNull();
  });
});
