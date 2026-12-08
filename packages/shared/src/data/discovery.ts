import type { DentalConnectClient } from '../client';
import type { ConsultantPublicProfile, ConsultantSearchResult } from '../types/database';

export interface ConsultantSearchFilters {
  specialty?: string | null;
  /** Matches name or specialty (case-insensitive substring). */
  query?: string | null;
  /** Clinic-chosen max distance; specialists matched by city only are kept. */
  radiusKm?: number | null;
  /** Only specialists who are "Available now" and nearby. */
  availableOnly?: boolean;
}

async function requireUserId(client: DentalConnectClient): Promise<string> {
  const {
    data: { user },
  } = await client.auth.getUser();
  if (!user) throw new Error('Not signed in');
  return user.id;
}

/**
 * Verified specialists serving the signed-in clinic (hybrid base + live service
 * area, city fallback), nearest first. Server-side: only public fields.
 */
export async function searchConsultants(
  client: DentalConnectClient,
  filters: ConsultantSearchFilters,
): Promise<ConsultantSearchResult[]> {
  const query = filters.query?.trim();
  const { data, error } = await client.rpc('search_consultants', {
    p_specialty: filters.specialty ?? null,
    p_query: query ? query : null,
    p_radius_km: filters.radiusKm ?? null,
    p_available_only: filters.availableOnly ?? false,
  });
  if (error) throw error;
  return (data as ConsultantSearchResult[] | null) ?? [];
}

export async function getConsultantPublic(
  client: DentalConnectClient,
  consultantId: string,
): Promise<ConsultantPublicProfile | null> {
  const { data, error } = await client.rpc('get_consultant_public', { p_consultant_id: consultantId });
  if (error) throw error;
  return (data as ConsultantPublicProfile[] | null)?.[0] ?? null;
}

const UNIQUE_VIOLATION = '23505';

export async function saveConsultant(client: DentalConnectClient, consultantId: string): Promise<void> {
  const clinicId = await requireUserId(client);
  const { error } = await client
    .from('saved_consultants')
    .insert({ clinic_id: clinicId, consultant_id: consultantId });
  // Already saved (double tap / second device) is fine.
  if (error && (error as { code?: string }).code !== UNIQUE_VIOLATION) throw error;
}

export async function unsaveConsultant(client: DentalConnectClient, consultantId: string): Promise<void> {
  const clinicId = await requireUserId(client);
  const { error } = await client
    .from('saved_consultants')
    .delete()
    .eq('clinic_id', clinicId)
    .eq('consultant_id', consultantId);
  if (error) throw error;
}

export async function countSavedConsultants(client: DentalConnectClient): Promise<number> {
  const clinicId = await requireUserId(client);
  const { count, error } = await client
    .from('saved_consultants')
    .select('consultant_id', { count: 'exact', head: true })
    .eq('clinic_id', clinicId);
  if (error) throw error;
  return count ?? 0;
}
