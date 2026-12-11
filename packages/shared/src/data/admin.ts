import type { DentalConnectClient } from '../client';
import type {
  AdminActionRow,
  AdminDashboardStats,
  AdminProfileAction,
  AdminRequestDetail,
  AdminRequestFilter,
  AdminRequestReaction,
  AdminRequestRow,
  ClinicProfileRow,
  ConsultantProfileRow,
  ProfileRow,
  UserRole,
  VerificationStatus,
} from '../types/database';

// ---------------------------------------------------------------------------
// Admin panel data access. Reads rely on the admin RLS policies
// (20261207140000_admin_access.sql); every state change goes through an admin
// RPC that also writes the immutable admin_actions log
// (20261215120000_admin_panel.sql). The caller passes an admin's own session
// client (no service-role key).
// ---------------------------------------------------------------------------

export interface AdminAccountItem {
  id: string;
  fullName: string;
  status: VerificationStatus;
  createdAt: string;
  /** Clinic name (clinic) or specialty (consultant). */
  primaryLabel: string;
  /** City. */
  secondaryLabel: string;
  /** Owner dentist (clinic) or qualifications (consultant). */
  detailLabel: string;
  /** Clinic registration ID or DCI registration number. */
  regNo: string;
  docsUploaded: number;
  docsRequired: number;
  reviewNote: string | null;
  /** Public avatar URL, if the user uploaded one. */
  avatarUrl: string | null;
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

type ClinicEmbed = {
  clinic_name: string;
  city: string;
  owner_dentist_name: string | null;
  registration_id: string | null;
  certificate_key: string | null;
};
type ConsultantEmbed = {
  specialty: string | null;
  current_city: string;
  qualifications: string | null;
  dci_registration_no: string | null;
  dci_doc_key: string | null;
  mds_doc_key: string | null;
};

/**
 * Accounts of one role for the admin tables, newest first. `status` narrows to
 * one state ('all' for every state); `query` matches name, clinic/specialty,
 * city or registration number (case-insensitive).
 */
export async function listAdminAccounts(
  client: DentalConnectClient,
  role: UserRole,
  opts: { status?: VerificationStatus | 'all'; query?: string } = {},
): Promise<AdminAccountItem[]> {
  let q = client
    .from('profiles')
    .select(
      'id, full_name, status, created_at, review_note, avatar_url, ' +
        'clinic_profiles(clinic_name, city, owner_dentist_name, registration_id, certificate_key), ' +
        'consultant_profiles(specialty, current_city, qualifications, dci_registration_no, dci_doc_key, mds_doc_key)',
    )
    .eq('role', role);
  if (opts.status && opts.status !== 'all') q = q.eq('status', opts.status);
  const { data, error } = await q;
  if (error) throw error;

  const rows = (data ?? []) as unknown as Array<{
    id: string;
    full_name: string;
    status: VerificationStatus;
    created_at: string;
    review_note: string | null;
    avatar_url?: string | null;
    clinic_profiles?: ClinicEmbed | ClinicEmbed[] | null;
    consultant_profiles?: ConsultantEmbed | ConsultantEmbed[] | null;
  }>;

  const items = rows.map((row): AdminAccountItem => {
    const clinic = firstEmbed(row.clinic_profiles);
    const consultant = firstEmbed(row.consultant_profiles);
    const isClinic = role === 'clinic';
    return {
      id: row.id,
      fullName: row.full_name,
      status: row.status,
      createdAt: row.created_at,
      primaryLabel: isClinic ? (clinic?.clinic_name ?? '—') : (consultant?.specialty ?? 'Specialist'),
      secondaryLabel: isClinic ? (clinic?.city ?? '') : (consultant?.current_city ?? ''),
      detailLabel: (isClinic ? clinic?.owner_dentist_name : consultant?.qualifications) ?? '',
      regNo: (isClinic ? clinic?.registration_id : consultant?.dci_registration_no) ?? '',
      docsUploaded: isClinic
        ? Number(!!clinic?.certificate_key)
        : Number(!!consultant?.dci_doc_key) + Number(!!consultant?.mds_doc_key),
      docsRequired: isClinic ? 1 : 2,
      reviewNote: row.review_note ?? null,
      avatarUrl: row.avatar_url ?? null,
    };
  });

  const needle = opts.query?.trim().toLowerCase();
  return items
    .filter(
      (i) =>
        !needle ||
        [i.fullName, i.primaryLabel, i.secondaryLabel, i.regNo].some((f) => f.toLowerCase().includes(needle)),
    )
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

/** Which account actions apply in each state (mirrors admin_set_profile_status). */
export function allowedAccountActions(status: VerificationStatus): AdminProfileAction[] {
  switch (status) {
    case 'pending':
      return ['approve', 'request_documents', 'reject'];
    case 'rejected':
      return ['approve', 'request_documents'];
    case 'verified':
      return ['suspend'];
    case 'suspended':
      return ['reinstate'];
    default:
      return [];
  }
}

/** Actions where the user must be told why (the note is shown to them in the app). */
export function accountActionNeedsNote(action: AdminProfileAction): boolean {
  return action === 'reject' || action === 'request_documents' || action === 'suspend';
}

/** Applies an account action; the server validates it, logs it and notifies the user. */
export async function adminSetProfileStatus(
  client: DentalConnectClient,
  profileId: string,
  action: AdminProfileAction,
  note?: string | null,
): Promise<VerificationStatus> {
  const { data, error } = await client.rpc('admin_set_profile_status', {
    p_profile_id: profileId,
    p_action: action,
    p_note: note?.trim() || null,
  });
  if (error) throw error;
  return data as VerificationStatus;
}

/** Platform counts for the dashboard. */
export async function getAdminStats(client: DentalConnectClient): Promise<AdminDashboardStats> {
  const { data, error } = await client.rpc('admin_dashboard_stats');
  if (error) throw error;
  const row = (data as AdminDashboardStats[] | null)?.[0];
  if (!row) throw new Error('No stats returned');
  return row;
}

/** Latest admin actions, newest first; pass `targetId` for one account's / request's history. */
export async function listAdminActions(
  client: DentalConnectClient,
  opts: { targetId?: string; limit?: number } = {},
): Promise<AdminActionRow[]> {
  let q = client.from('admin_actions').select('*');
  if (opts.targetId) q = q.eq('target_id', opts.targetId);
  const { data, error } = await q.order('id', { ascending: false }).limit(opts.limit ?? 50);
  if (error) throw error;
  return ((data as AdminActionRow[] | null) ?? []).map((r) => ({ ...r, id: Number(r.id) }));
}

/** Consultation requests for the monitor, newest first. */
export async function adminListRequests(
  client: DentalConnectClient,
  filter: AdminRequestFilter = 'live',
): Promise<AdminRequestRow[]> {
  const { data, error } = await client.rpc('admin_list_requests', { p_filter: filter });
  if (error) throw error;
  return (data as AdminRequestRow[] | null) ?? [];
}

/** One request with its case details and attachment keys (null when it doesn't exist). */
export async function adminGetRequest(
  client: DentalConnectClient,
  id: string,
): Promise<AdminRequestDetail | null> {
  const { data, error } = await client.rpc('admin_get_request', { p_id: id });
  if (error) throw error;
  return (data as AdminRequestDetail[] | null)?.[0] ?? null;
}

/** Every specialist who reacted to a request, in order. */
export async function adminRequestReactions(
  client: DentalConnectClient,
  id: string,
): Promise<AdminRequestReaction[]> {
  const { data, error } = await client.rpc('admin_request_reactions', { p_id: id });
  if (error) throw error;
  return (data as AdminRequestReaction[] | null) ?? [];
}

/** Closes an inappropriate request; the reason is sent to the clinic. */
export async function adminCloseRequest(
  client: DentalConnectClient,
  id: string,
  note: string,
): Promise<void> {
  const { error } = await client.rpc('admin_close_request', { p_id: id, p_note: note.trim() });
  if (error) throw error;
}

/** True when the current session belongs to an admin (gate for the admin app). */
export async function isCurrentUserAdmin(client: DentalConnectClient): Promise<boolean> {
  const {
    data: { user },
  } = await client.auth.getUser();
  if (!user) return false;
  const { data, error } = await client.from('admins').select('user_id').eq('user_id', user.id).maybeSingle();
  if (error) throw error;
  return data != null;
}
