import type { DentalConnectClient } from '../client';
import type {
  ConsultationMode,
  ConsultationStatus,
  ConsultationView,
  MyReaction,
  ReactionStatus,
  RequestReaction,
} from '../types/database';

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
  /** Open requests: hours it stays open (capped at the preferred time). Server default 24. */
  expiresInHours?: number | null;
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
    p_expires_in_hours: input.consultantId ? null : (input.expiresInHours ?? null),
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

// ---------------------------------------------------------------------------
// Live (open) requests: specialists react, the clinic selects one.
// ---------------------------------------------------------------------------

/** Specialist: "I'm Interested" on an open request. */
export async function reactToRequest(client: DentalConnectClient, id: string): Promise<ReactionStatus> {
  const { data, error } = await client.rpc('react_to_request', { p_id: id });
  if (error) throw error;
  return data as ReactionStatus;
}

/** Specialist: take back interest before the clinic decides. */
export async function withdrawReaction(client: DentalConnectClient, id: string): Promise<void> {
  const { error } = await client.rpc('withdraw_reaction', { p_id: id });
  if (error) throw error;
}

/** Specialist: my responses to open requests (all, or one request). */
export async function listMyReactions(client: DentalConnectClient): Promise<MyReaction[]> {
  const { data, error } = await client.rpc('list_my_reactions', {});
  if (error) throw error;
  return (data as MyReaction[] | null) ?? [];
}

export async function getMyReaction(client: DentalConnectClient, id: string): Promise<MyReaction | null> {
  const { data, error } = await client.rpc('list_my_reactions', { p_id: id });
  if (error) throw error;
  return (data as MyReaction[] | null)?.[0] ?? null;
}

/** Clinic: specialists interested in my open request (selected one first). */
export async function listRequestReactions(client: DentalConnectClient, id: string): Promise<RequestReaction[]> {
  const { data, error } = await client.rpc('list_request_reactions', { p_id: id });
  if (error) throw error;
  return (data as RequestReaction[] | null) ?? [];
}

/** Clinic: give the case to one interested specialist (atomic, server-side lock). */
export async function assignConsultant(
  client: DentalConnectClient,
  requestId: string,
  consultantId: string,
): Promise<void> {
  const { error } = await client.rpc('assign_consultant_to_request', {
    p_id: requestId,
    p_consultant_id: consultantId,
  });
  if (error) throw error;
}

/** Clinic: publish an expired open request again (same case + attachments). Returns the new id. */
export async function republishRequest(
  client: DentalConnectClient,
  id: string,
  preferredAt: Date,
  expiresInHours: number,
): Promise<string> {
  const { data, error } = await client.rpc('republish_request', {
    p_id: id,
    p_preferred_at: preferredAt.toISOString(),
    p_expires_in_hours: expiresInHours,
  });
  if (error) throw error;
  return data as string;
}

// ---------------------------------------------------------------------------
// Scheduling: the specialist confirms the time; either side can ask to move it.
// ---------------------------------------------------------------------------

/** Specialist: confirm the proposed time of an accepted consultation. */
export async function confirmSchedule(client: DentalConnectClient, id: string): Promise<void> {
  const { error } = await client.rpc('confirm_consultation_schedule', { p_id: id });
  if (error) throw error;
}

/** Either party: propose a new time (replaces any open proposal). */
export async function requestReschedule(
  client: DentalConnectClient,
  id: string,
  newTime: Date,
  note?: string | null,
): Promise<void> {
  const { error } = await client.rpc('request_reschedule', {
    p_id: id,
    p_new_time: newTime.toISOString(),
    p_note: note?.trim() ? note.trim() : null,
  });
  if (error) throw error;
}

/** The other party: accept (time moves) or decline (time unchanged) a reschedule request. */
export async function respondToReschedule(client: DentalConnectClient, id: string, accept: boolean): Promise<void> {
  const { error } = await client.rpc('respond_to_reschedule', { p_id: id, p_accept: accept });
  if (error) throw error;
}

/** Proposer: take back my open reschedule request. */
export async function withdrawReschedule(client: DentalConnectClient, id: string): Promise<void> {
  const { error } = await client.rpc('withdraw_reschedule', { p_id: id });
  if (error) throw error;
}
