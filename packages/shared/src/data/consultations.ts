import type { DentalConnectClient } from '../client';
import type { ConsultationMode, ConsultationStatus, ConsultationView } from '../types/database';

export interface NewConsultationRequest {
  specialty: string;
  treatment: string;
  description: string;
  preferredAt: Date;
  mode: ConsultationMode;
  clinicAddress: string;
  /** Direct request to one specialist; omit for an open request. */
  consultantId?: string | null;
  /** R2 keys returned by the case-image upload (cases/<clinic id>/...). */
  photoKeys?: string[];
  xrayKeys?: string[];
}

/** Sends a request (server validates role, mode, attachment ownership). Returns its id. */
export async function createConsultationRequest(
  client: DentalConnectClient,
  input: NewConsultationRequest,
): Promise<string> {
  const { data, error } = await client.rpc('create_consultation_request', {
    p_specialty: input.specialty,
    p_treatment: input.treatment,
    p_description: input.description.trim(),
    p_preferred_at: input.preferredAt.toISOString(),
    p_mode: input.mode,
    p_clinic_address: input.clinicAddress.trim(),
    p_consultant_id: input.consultantId ?? null,
    p_photo_keys: input.photoKeys ?? [],
    p_xray_keys: input.xrayKeys ?? [],
  });
  if (error) throw error;
  return data as string;
}

/** Clinic: requests I sent. Specialist: requests assigned to me. Newest first. */
export async function listMyConsultations(client: DentalConnectClient): Promise<ConsultationView[]> {
  const { data, error } = await client.rpc('list_my_consultations');
  if (error) throw error;
  return (data as ConsultationView[] | null) ?? [];
}

/** Specialist: open requests in my service area that I can still accept. */
export async function listOpenRequests(client: DentalConnectClient): Promise<ConsultationView[]> {
  const { data, error } = await client.rpc('list_open_requests');
  if (error) throw error;
  return (data as ConsultationView[] | null) ?? [];
}

/** null when it doesn't exist or the caller may not see it (e.g. taken by someone else). */
export async function getConsultation(client: DentalConnectClient, id: string): Promise<ConsultationView | null> {
  const { data, error } = await client.rpc('get_consultation', { p_id: id });
  if (error) throw error;
  return (data as ConsultationView[] | null)?.[0] ?? null;
}

/**
 * Specialist accepts / declines. Declining an open request only hides it from
 * me (status stays `pending` for others).
 */
export async function respondToConsultation(
  client: DentalConnectClient,
  id: string,
  accept: boolean,
): Promise<ConsultationStatus> {
  const { data, error } = await client.rpc('respond_to_consultation', { p_id: id, p_accept: accept });
  if (error) throw error;
  return data as ConsultationStatus;
}

export async function cancelConsultation(client: DentalConnectClient, id: string): Promise<void> {
  const { error } = await client.rpc('cancel_consultation', { p_id: id });
  if (error) throw error;
}

export async function completeConsultation(client: DentalConnectClient, id: string): Promise<void> {
  const { error } = await client.rpc('complete_consultation', { p_id: id });
  if (error) throw error;
}
