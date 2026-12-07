import type { DentalConnectClient } from '../client';
import type { ProfileRow } from '../types/database';
import type {
  ClinicRegistration,
  ConsultantRegistration,
  LoginInput,
} from '../schemas/auth';

export type RegistrationInput =
  | ({ role: 'clinic' } & ClinicRegistration)
  | ({ role: 'consultant' } & ConsultantRegistration);

export interface SignUpResult {
  userId: string;
}

/**
 * Creates an auth user, then writes the `profiles` row plus the role-specific
 * row. Role + fields come from the registration form (not auth metadata), so
 * there is deliberately no DB trigger doing this.
 *
 * Note: this is two round-trips, not a single DB transaction — if the role-row
 * insert fails after the profile insert, the caller surfaces the error and the
 * user can retry. A server-side RPC making this atomic is a later-increment
 * hardening step.
 */
export async function signUpWithProfile(
  client: DentalConnectClient,
  input: RegistrationInput,
): Promise<SignUpResult> {
  const { data, error } = await client.auth.signUp({
    email: input.email,
    password: input.password,
    options: { data: { role: input.role } },
  });
  if (error) throw error;
  const user = data.user;
  if (!user) throw new Error('Sign-up did not return a user');

  const fullName = input.role === 'clinic' ? input.ownerDentistName : input.fullName;

  const { error: profileError } = await client.from('profiles').insert({
    id: user.id,
    role: input.role,
    full_name: fullName,
    mobile: input.mobile,
    status: 'incomplete',
  });
  if (profileError) throw profileError;

  if (input.role === 'clinic') {
    const { error: clinicError } = await client.from('clinic_profiles').insert({
      profile_id: user.id,
      clinic_name: input.clinicName,
      owner_dentist_name: input.ownerDentistName,
      address: input.address,
      city: input.city,
      state: input.state,
      pin: input.pin,
      num_chairs: input.numChairs ?? null,
      equipment: input.equipment ?? [],
      registration_id: input.registrationId,
      latitude: input.latitude ?? null,
      longitude: input.longitude ?? null,
    });
    if (clinicError) throw clinicError;
  } else {
    const { error: consultantError } = await client.from('consultant_profiles').insert({
      profile_id: user.id,
      current_city: input.currentCity,
      dob: input.dob ?? null,
      gender: input.gender ?? null,
      specialty: input.specialty,
      qualifications: input.qualifications,
      experience_years: Number(input.experienceYears),
      consultation_modes: input.consultationModes,
      travel_radius_km: input.travelRadiusKm ? Number(input.travelRadiusKm) : null,
      dci_registration_no: input.dciRegistrationNo,
    });
    if (consultantError) throw consultantError;
  }

  return { userId: user.id };
}

export async function signIn(client: DentalConnectClient, input: LoginInput) {
  const { data, error } = await client.auth.signInWithPassword({
    email: input.email,
    password: input.password,
  });
  if (error) throw error;
  return data;
}

export async function signOut(client: DentalConnectClient): Promise<void> {
  const { error } = await client.auth.signOut();
  if (error) throw error;
}

/** Returns the current user's profile row, or null when signed out. */
export async function getSessionProfile(
  client: DentalConnectClient,
): Promise<ProfileRow | null> {
  const {
    data: { session },
  } = await client.auth.getSession();
  if (!session) return null;

  // maybeSingle (not single): immediately after sign-up the SIGNED_IN auth
  // event can fire before the profiles row is inserted, so 0 rows is a normal
  // transient state (null), not an error.
  const { data, error } = await client
    .from('profiles')
    .select('*')
    .eq('id', session.user.id)
    .maybeSingle();
  if (error) throw error;
  return data;
}
