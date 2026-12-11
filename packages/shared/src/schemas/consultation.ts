import { z } from 'zod';
import type {
  ConsultationMode,
  ConsultationStatus,
  ConsultationView,
  MyReaction,
  ReactionStatus,
} from '../types/database';

// ---------------------------------------------------------------------------
// Stitch "Consultation Request Form".
// ---------------------------------------------------------------------------

/** "Required Treatment / Specialty" options (Stitch), each tied to a specialty. */
export const CONSULTATION_TREATMENTS = [
  { specialty: 'Endodontist', area: 'Endodontics', treatment: 'Root Canal / Retreatment' },
  { specialty: 'Periodontist', area: 'Periodontics', treatment: 'Flap Surgery' },
  { specialty: 'Oral & Maxillofacial Surgeon', area: 'Oral Surgery', treatment: 'Impaction / Extraction' },
  { specialty: 'Prosthodontist', area: 'Prosthodontics', treatment: 'Implant Planning' },
  { specialty: 'Orthodontist', area: 'Orthodontics', treatment: 'Orthodontic Assessment' },
] as const;

export type ConsultationTreatment = (typeof CONSULTATION_TREATMENTS)[number];

export const treatmentLabel = (t: ConsultationTreatment) => `${t.area} — ${t.treatment}`;

export const findTreatment = (treatment: string | null | undefined) =>
  CONSULTATION_TREATMENTS.find((t) => t.treatment === treatment);

/** Case images per kind (photos / X-rays), per the form's "Up to 10 files". */
export const MAX_CASE_FILES = 10;
export const CASE_IMAGE_MAX_BYTES = 6 * 1024 * 1024;

/** How long an open request stays open (Publish form). Capped at the preferred time server-side. */
export const EXPIRY_OPTIONS = [
  { hours: 6, label: '6 hours' },
  { hours: 12, label: '12 hours' },
  { hours: 24, label: '24 hours' },
  { hours: 72, label: '3 days' },
] as const;
export const DEFAULT_EXPIRY_HOURS = 24;

export const consultationRequestSchema = z.object({
  treatment: z
    .string({ required_error: 'Select the required treatment' })
    .refine((v) => !!findTreatment(v), 'Select the required treatment'),
  description: z
    .string()
    .trim()
    .min(10, 'Describe the case in at least 10 characters')
    .max(2000, 'Keep the description under 2000 characters'),
  preferredAt: z
    .date({ required_error: 'Select a preferred date and time', invalid_type_error: 'Select a preferred date and time' })
    .refine((d) => d.getTime() > Date.now(), 'Pick a time in the future'),
  mode: z.enum(['online', 'onsite'], { required_error: 'Choose a consultation mode' }),
  clinicAddress: z.string().trim().min(5, 'Enter the clinic address'),
  /** Open requests only (ignored for direct requests). */
  expiresInHours: z
    .number()
    .refine((h) => EXPIRY_OPTIONS.some((o) => o.hours === h), 'Choose how long the request stays open')
    .optional(),
});

/** Reschedule sheet: a new time in the future and an optional note for the other side. */
export const rescheduleSchema = z.object({
  newTime: z
    .date({ required_error: 'Pick a new date and time', invalid_type_error: 'Pick a new date and time' })
    .refine((d) => d.getTime() > Date.now(), 'Pick a time in the future'),
  note: z.string().trim().max(300, 'Keep the note under 300 characters').optional(),
});
export type RescheduleForm = z.infer<typeof rescheduleSchema>;

export type ConsultationRequestForm = z.infer<typeof consultationRequestSchema>;

// ---------------------------------------------------------------------------
// Display helpers (lists, details, status chips)
// ---------------------------------------------------------------------------

export type StatusTone = 'warning' | 'success' | 'primary' | 'neutral' | 'error';

/** Status chip per Stitch: clinic sees "Pending", the specialist sees "New". */
export function consultationStatusChip(
  status: ConsultationStatus,
  viewer: 'clinic' | 'consultant',
): { label: string; tone: StatusTone } {
  switch (status) {
    case 'pending':
      return { label: viewer === 'consultant' ? 'New' : 'Pending', tone: 'warning' };
    case 'accepted':
      return { label: 'Accepted', tone: 'success' };
    case 'completed':
      return { label: 'Completed', tone: 'neutral' };
    case 'declined':
      return { label: 'Declined', tone: 'error' };
    case 'cancelled':
      return { label: 'Cancelled', tone: 'neutral' };
    case 'expired':
      return { label: 'Expired', tone: 'neutral' };
  }
}

type ExpiryFields = Pick<ConsultationView, 'status' | 'is_open' | 'consultant_id' | 'expires_at'>;

/**
 * An open request past its deadline. The server sweeps these to `expired` every
 * minute; this also covers the gap before the sweep.
 */
export function isExpired(c: ExpiryFields, now: Date = new Date()): boolean {
  if (c.status === 'expired') return true;
  return (
    c.status === 'pending' &&
    c.is_open &&
    !c.consultant_id &&
    !!c.expires_at &&
    new Date(c.expires_at).getTime() <= now.getTime()
  );
}

/** Status to show and filter by (pending-but-past-deadline reads as expired). */
export function effectiveStatus(c: ExpiryFields, now: Date = new Date()): ConsultationStatus {
  return isExpired(c, now) ? 'expired' : c.status;
}

/** When the consultation happens: the agreed / proposed time, else the clinic's preferred time. */
export function consultationTime(c: Pick<ConsultationView, 'preferred_at'> & { scheduled_at?: string | null }): Date {
  return new Date(c.scheduled_at ?? c.preferred_at);
}

export type ScheduleState = 'none' | 'awaiting_confirmation' | 'confirmed' | 'reschedule_requested';

/** Where an accepted consultation's time stands. */
export function scheduleState(
  c: Pick<ConsultationView, 'status' | 'schedule_confirmed_at' | 'reschedule_proposed_at'>,
): ScheduleState {
  if (c.status !== 'accepted') return 'none';
  if (c.reschedule_proposed_at) return 'reschedule_requested';
  return c.schedule_confirmed_at ? 'confirmed' : 'awaiting_confirmation';
}

/** "Open until Today, 5:00 PM" for a live open request; null otherwise. */
export function openUntilLabel(c: ExpiryFields, now: Date = new Date()): string | null {
  if (!c.is_open || c.status !== 'pending' || c.consultant_id || !c.expires_at || isExpired(c, now)) return null;
  return `Open until ${formatRelativeDay(new Date(c.expires_at), now)}`;
}

export const MODE_LABEL: Record<ConsultationMode, string> = { online: 'Online', onsite: 'On-site' };
export const MODE_DETAIL: Record<ConsultationMode, string> = {
  online: 'Online Consultation',
  onsite: 'On-site (Clinic Visit)',
};

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();

/** "5:00 PM" */
export function formatTime(d: Date): string {
  const h = d.getHours();
  const m = d.getMinutes();
  return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
}

/** "24 Nov, 2026" */
export function formatDay(d: Date): string {
  return `${d.getDate()} ${MONTHS[d.getMonth()]}, ${d.getFullYear()}`;
}

/** "Today, 10:14 AM" / "Yesterday, 6:20 PM" / "Tomorrow, 9:00 AM" / "24 Nov, 2026". */
export function formatRelativeDay(d: Date, now: Date = new Date(), withTime = true): string {
  const diff = Math.round((startOfDay(d) - startOfDay(now)) / 86_400_000);
  const word = diff === 0 ? 'Today' : diff === -1 ? 'Yesterday' : diff === 1 ? 'Tomorrow' : null;
  if (word) return withTime ? `${word}, ${formatTime(d)}` : word;
  return formatDay(d);
}

/** "26 Nov, 2026 at 5:00 PM" */
export const formatDateTime = (d: Date) => `${formatDay(d)} at ${formatTime(d)}`;

/** Clinic list meta line: "24 Nov, 2026 · Online" (or "Today, 5:00 PM · Online"). */
export function consultationMeta(
  c: Pick<ConsultationView, 'preferred_at' | 'mode'> & { scheduled_at?: string | null },
  now = new Date(),
): string {
  return `${formatRelativeDay(consultationTime(c), now)} · ${MODE_LABEL[c.mode]}`;
}

export type ClinicConsultationFilter = 'all' | 'pending' | 'accepted' | 'completed';
export type ConsultantRequestFilter = 'new' | 'interested' | 'accepted' | 'completed';

export function filterClinicConsultations(rows: ConsultationView[], f: ClinicConsultationFilter, now = new Date()) {
  return f === 'all' ? rows : rows.filter((r) => effectiveStatus(r, now) === f);
}

/** Open requests I've already shown interest in (they move to the Interested tab). */
const reactedIds = (reactions: MyReaction[]) =>
  new Set(reactions.filter((r) => r.reaction_status === 'interested').map((r) => r.id));

/**
 * Specialist "Consultation Requests" tabs. New = open requests near me I haven't
 * reacted to, plus pending direct requests to me, newest first. Interested = my
 * live-request responses still waiting on the clinic, or filled by someone else.
 */
export function filterConsultantRequests(
  mine: ConsultationView[],
  open: ConsultationView[],
  f: ConsultantRequestFilter,
  reactions: MyReaction[] = [],
): ConsultationView[] {
  if (f === 'new') {
    const reacted = reactedIds(reactions);
    return [...mine.filter((r) => r.status === 'pending'), ...open.filter((r) => !reacted.has(r.id))].sort((a, b) =>
      b.created_at.localeCompare(a.created_at),
    );
  }
  if (f === 'interested') {
    return reactions.filter(
      (r) => r.reaction_status === 'interested' || r.reaction_status === 'filled' || r.reaction_status === 'expired',
    );
  }
  return mine.filter((r) => r.status === f);
}

/** Chip for my response to an open request. "Position filled" rather than "Not selected" (product copy). */
export function reactionChip(status: ReactionStatus): { label: string; tone: StatusTone } {
  switch (status) {
    case 'interested':
      return { label: 'Interest sent', tone: 'primary' };
    case 'selected':
      return { label: 'Selected', tone: 'success' };
    case 'filled':
      return { label: 'Position filled', tone: 'neutral' };
    case 'withdrawn':
      return { label: 'Withdrawn', tone: 'neutral' };
    case 'expired':
      return { label: 'Request expired', tone: 'neutral' };
  }
}

/** Next accepted consultation that hasn't happened yet (Home "Upcoming Visit"). */
export function nextUpcomingConsultation(rows: ConsultationView[], now = new Date()): ConsultationView | null {
  return (
    rows
      .filter((r) => r.status === 'accepted' && consultationTime(r).getTime() >= now.getTime())
      .sort((a, b) => consultationTime(a).getTime() - consultationTime(b).getTime())[0] ?? null
  );
}

/** Specialist Home KPIs: New (open near me + pending direct), Upcoming (accepted, not past), Completed. */
export function consultantKpis(
  mine: ConsultationView[],
  open: ConsultationView[],
  now = new Date(),
  reactions: MyReaction[] = [],
) {
  return {
    newRequests: filterConsultantRequests(mine, open, 'new', reactions).length,
    upcoming: mine.filter((r) => r.status === 'accepted' && consultationTime(r).getTime() >= now.getTime()).length,
    completed: mine.filter((r) => r.status === 'completed').length,
  };
}
