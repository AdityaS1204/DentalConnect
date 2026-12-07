import type { DentalConnectClient } from '../client';
import type {
  ClinicProfileRow,
  ConsultantProfileRow,
  ProfileRow,
  UserRole,
  VerificationStatus,
} from '../types/database';

// ---------------------------------------------------------------------------
// Admin verification panel data access. Relies on the admin RLS policies added
// in 20261207140000_admin_access.sql — the caller passes an admin's own session
// client (no service-role key).
// ---------------------------------------------------------------------------

export interface VerificationQueueItem {
  id: string;
  fullName: string;
  status: VerificationStatus;
  createdAt: string;
  /** Clinic name (clinic) or specialty (consultant). */
  primaryLabel: string;
  /** City. */
  secondaryLabel: string;
}

export interface VerificationDetail {
  profile: ProfileRow;
  clinic: ClinicProfileRow | null;
  consultant: ConsultantProfileRow | null;
}

/** Supabase returns a one-to-one embed as either an object or a 1-element array. */
function firstEmbed<T>(embed: T | T[] | null | undefined): T | null {
  if (Array.isArray(embed)) return embed[0] ?? null;
  return embed ?? null;
}

/** Lists profiles of a given role at a given status (default: awaiting review). */
export async function listVerificationQueue(
  client: DentalConnectClient,
  role: UserRole,
  status: VerificationStatus = 'pending',
): Promise<VerificationQueueItem[]> {
  const { data, error } = await client
    .from('profiles')
    .select(
      'id, full_name, status, created_at, clinic_profiles(clinic_name, city), consultant_profiles(specialty, current_city)',
    )
    .eq('role', role)
    .eq('status', status);
  if (error) throw error;

  const rows = (data ?? []) as unknown as Array<{
    id: string;
    full_name: string;
    status: VerificationStatus;
    created_at: string;
    clinic_profiles?: { clinic_name: string; city: string } | { clinic_name: string; city: string }[] | null;
    consultant_profiles?:
      | { specialty: string | null; current_city: string }
      | { specialty: string | null; current_city: string }[]
      | null;
  }>;

  return rows
    .map((row) => {
      const clinic = firstEmbed(row.clinic_profiles);
      const consultant = firstEmbed(row.consultant_profiles);
      return {
        id: row.id,
        fullName: row.full_name,
        status: row.status,
        createdAt: row.created_at,
        primaryLabel:
          role === 'clinic'
            ? (clinic?.clinic_name ?? '—')
            : (consultant?.specialty ?? 'Specialist'),
        secondaryLabel:
          role === 'clinic' ? (clinic?.city ?? '') : (consultant?.current_city ?? ''),
      };
    })
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/** Full profile + role row (including document keys) for the detail screen. */
export async function getVerificationDetail(
  client: DentalConnectClient,
  role: UserRole,
  profileId: string,
): Promise<VerificationDetail> {
  const { data: profile, error: profileError } = await client
    .from('profiles')
    .select('*')
    .eq('id', profileId)
    .single();
  if (profileError) throw profileError;

  if (role === 'clinic') {
    const { data: clinic, error } = await client
      .from('clinic_profiles')
      .select('*')
      .eq('profile_id', profileId)
      .single();
    if (error) throw error;
    return { profile, clinic, consultant: null };
  }

  const { data: consultant, error } = await client
    .from('consultant_profiles')
    .select('*')
    .eq('profile_id', profileId)
    .single();
  if (error) throw error;
  return { profile, clinic: null, consultant };
}

/** Approve or reject a submission by setting the verification status. */
export async function setVerificationStatus(
  client: DentalConnectClient,
  profileId: string,
  status: 'verified' | 'rejected',
): Promise<void> {
  const { error } = await client.from('profiles').update({ status }).eq('id', profileId);
  if (error) throw error;
}

/** True when the current session belongs to an admin (gate for the admin app). */
export async function isCurrentUserAdmin(client: DentalConnectClient): Promise<boolean> {
  const {
    data: { user },
  } = await client.auth.getUser();
  if (!user) return false;
  const { data, error } = await client
    .from('admins')
    .select('user_id')
    .eq('user_id', user.id)
    .maybeSingle();
  if (error) throw error;
  return data != null;
}
