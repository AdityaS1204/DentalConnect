import { signUpWithProfile } from '../auth';
import type { DentalConnectClient } from '../../client';

interface MakeClientOpts {
  signUpError?: { message: string };
  insertError?: Record<string, { message: string }>;
}

function makeClient(opts: MakeClientOpts = {}) {
  const calls = {
    signUp: [] as unknown[],
    inserts: [] as { table: string; row: Record<string, unknown> }[],
  };
  const client = {
    auth: {
      signUp: jest.fn(async (args: unknown) => {
        calls.signUp.push(args);
        if (opts.signUpError) return { data: { user: null }, error: opts.signUpError };
        return { data: { user: { id: 'user-1' } }, error: null };
      }),
    },
    from: jest.fn((table: string) => ({
      insert: jest.fn(async (row: Record<string, unknown>) => {
        calls.inserts.push({ table, row });
        return { error: opts.insertError?.[table] ?? null };
      }),
    })),
  } as unknown as DentalConnectClient;
  return { client, calls };
}

const clinicInput = {
  role: 'clinic' as const,
  clinicName: 'Smile Dental Care',
  ownerDentistName: 'Dr. Asha Rao',
  email: 'clinic@example.com',
  mobile: '9876543210',
  password: 'supersecret',
  confirmPassword: 'supersecret',
  address: '12 MG Road',
  city: 'Bengaluru',
  state: 'Karnataka' as const,
  pin: '560001',
  registrationId: 'KA-BLR-10293',
  equipment: ['RVG X-ray' as const],
  numChairs: '3' as const,
  latitude: 12.97,
  longitude: 77.59,
};

const consultantInput = {
  role: 'consultant' as const,
  fullName: 'Dr. Ravi Menon',
  email: 'ravi@example.com',
  mobile: '9123456780',
  password: 'supersecret',
  confirmPassword: 'supersecret',
  currentCity: 'Chennai',
  specialty: 'Endodontist' as const,
  qualifications: 'BDS, MDS',
  experienceYears: '8',
  consultationModes: ['Online case consultation' as const],
  travelRadiusKm: '20' as const,
  dciRegistrationNo: 'A-24891',
};

describe('signUpWithProfile', () => {
  it('signs up then inserts profiles (status incomplete) + clinic_profiles for a clinic', async () => {
    const { client, calls } = makeClient();
    const result = await signUpWithProfile(client, clinicInput);

    expect(result).toEqual({ userId: 'user-1' });
    expect(calls.signUp[0]).toMatchObject({
      email: clinicInput.email,
      password: clinicInput.password,
      options: { data: { role: 'clinic' } },
    });

    const profiles = calls.inserts.find((i) => i.table === 'profiles');
    expect(profiles?.row).toMatchObject({
      id: 'user-1',
      role: 'clinic',
      full_name: 'Dr. Asha Rao',
      status: 'incomplete',
    });
    const clinic = calls.inserts.find((i) => i.table === 'clinic_profiles');
    expect(clinic?.row).toMatchObject({
      profile_id: 'user-1',
      clinic_name: 'Smile Dental Care',
      registration_id: 'KA-BLR-10293',
      num_chairs: '3',
      equipment: ['RVG X-ray'],
      latitude: 12.97,
      longitude: 77.59,
    });
  });

  it('inserts consultant_profiles with full_name from fullName for a consultant', async () => {
    const { client, calls } = makeClient();
    await signUpWithProfile(client, consultantInput);

    expect(calls.inserts.find((i) => i.table === 'profiles')?.row).toMatchObject({
      role: 'consultant',
      full_name: 'Dr. Ravi Menon',
      status: 'incomplete',
    });
    expect(calls.inserts.find((i) => i.table === 'consultant_profiles')?.row).toMatchObject({
      profile_id: 'user-1',
      current_city: 'Chennai',
      specialty: 'Endodontist',
      qualifications: 'BDS, MDS',
      experience_years: 8,
      consultation_modes: ['Online case consultation'],
      travel_radius_km: 20,
      dci_registration_no: 'A-24891',
    });
  });

  it('throws and writes no profile rows when sign-up fails', async () => {
    const { client, calls } = makeClient({ signUpError: { message: 'email taken' } });
    await expect(signUpWithProfile(client, clinicInput)).rejects.toMatchObject({
      message: 'email taken',
    });
    expect(calls.inserts).toHaveLength(0);
  });

  it('surfaces a profiles insert error', async () => {
    const { client } = makeClient({ insertError: { profiles: { message: 'rls denied' } } });
    await expect(signUpWithProfile(client, clinicInput)).rejects.toMatchObject({
      message: 'rls denied',
    });
  });
});
