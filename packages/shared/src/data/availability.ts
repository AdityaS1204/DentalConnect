import type { DentalConnectClient } from '../client';
import type { ConsultantAvailability, WeeklyHoursRow } from '../types/database';

/** Weekday labels indexed by JS `Date.getDay()` (Sun = 0). */
export const WEEKDAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

type Hours = Pick<WeeklyHoursRow, 'weekday' | 'start_minute' | 'end_minute'>;

const UNIQUE_VIOLATION = '23505';
const EXCLUSION_VIOLATION = '23P01';

/** Minutes from midnight → "5:30 PM" (1440 reads as midnight). */
export function formatMinutes(minutes: number): string {
  const m = minutes % 1440;
  const h24 = Math.floor(m / 60);
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${String(m % 60).padStart(2, '0')} ${h24 < 12 ? 'AM' : 'PM'}`;
}

export function formatRange(start: number, end: number): string {
  return `${formatMinutes(start)} – ${formatMinutes(end)}`;
}

/** Monday-first week order (Sunday last). */
const weekOrder = (weekday: number) => (weekday + 6) % 7;

export function sortHours<T extends Hours>(rows: readonly T[]): T[] {
  return [...rows].sort(
    (a, b) => weekOrder(a.weekday) - weekOrder(b.weekday) || a.start_minute - b.start_minute,
  );
}

/** True when the range overlaps another one on the same weekday (touching is fine). */
export function findOverlap(
  rows: readonly (Hours & { id: string })[],
  range: { weekday: number; start: number; end: number },
  ignoreId?: string,
): boolean {
  return rows.some(
    (r) =>
      r.id !== ignoreId &&
      r.weekday === range.weekday &&
      r.start_minute < range.end &&
      range.start < r.end_minute,
  );
}

/** Rows for clinics: days sharing a range are joined ("Mon, Wed"), Monday first. */
export function groupHoursForDisplay(hours: readonly Hours[]): { days: string; range: string }[] {
  const groups = new Map<string, number[]>();
  for (const h of sortHours(hours)) {
    const key = formatRange(h.start_minute, h.end_minute);
    const days = groups.get(key) ?? [];
    if (!days.includes(h.weekday)) days.push(h.weekday);
    groups.set(key, days);
  }
  return [...groups.entries()]
    .map(([range, days]) => ({ days, range }))
    .sort((a, b) => weekOrder(a.days[0]) - weekOrder(b.days[0]))
    .map(({ days, range }) => ({ days: days.map((d) => WEEKDAY_SHORT[d]).join(', '), range }));
}

/** Local calendar date as YYYY-MM-DD. */
export function toDateKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/**
 * Soft hint for a clinic picking a time: 'away' on a day off, 'outside' when
 * weekly hours exist and none covers the start time, else null.
 */
export function availabilityHint(av: ConsultantAvailability, at: Date): 'away' | 'outside' | null {
  if (av.time_off.includes(toDateKey(at))) return 'away';
  if (av.hours.length === 0) return null;
  const minute = at.getHours() * 60 + at.getMinutes();
  const covered = av.hours.some(
    (h) => h.weekday === at.getDay() && h.start_minute <= minute && minute < h.end_minute,
  );
  return covered ? null : 'outside';
}

async function requireUserId(client: DentalConnectClient): Promise<string> {
  const {
    data: { user },
  } = await client.auth.getUser();
  if (!user) throw new Error('Not signed in');
  return user.id;
}

/** The signed-in specialist's weekly hours (week order) and upcoming days off. */
export async function getMyAvailability(
  client: DentalConnectClient,
): Promise<{ hours: WeeklyHoursRow[]; timeOff: string[] }> {
  const uid = await requireUserId(client);
  const [hours, off] = await Promise.all([
    client.from('consultant_weekly_hours').select('*').eq('consultant_id', uid),
    client
      .from('consultant_time_off')
      .select('off_date')
      .eq('consultant_id', uid)
      .gte('off_date', toDateKey(new Date()))
      .order('off_date'),
  ]);
  if (hours.error) throw hours.error;
  if (off.error) throw off.error;
  return {
    hours: sortHours((hours.data as WeeklyHoursRow[] | null) ?? []),
    timeOff: ((off.data as { off_date: string }[] | null) ?? []).map((r) => r.off_date),
  };
}

/** The no-overlap constraint reports raw database text; say it in plain words. */
function weeklyHoursError(error: { message: string; code?: string }) {
  return error.code === EXCLUSION_VIOLATION
    ? { ...error, message: 'This time overlaps another slot on the same day' }
    : error;
}

export async function addWeeklyHours(
  client: DentalConnectClient,
  weekdays: number[],
  start: number,
  end: number,
): Promise<void> {
  const uid = await requireUserId(client);
  const { error } = await client
    .from('consultant_weekly_hours')
    .insert(weekdays.map((weekday) => ({ consultant_id: uid, weekday, start_minute: start, end_minute: end })));
  if (error) throw weeklyHoursError(error);
}

export async function updateWeeklyHours(
  client: DentalConnectClient,
  id: string,
  v: { weekday: number; start: number; end: number },
): Promise<void> {
  const { error } = await client
    .from('consultant_weekly_hours')
    .update({ weekday: v.weekday, start_minute: v.start, end_minute: v.end })
    .eq('id', id);
  if (error) throw weeklyHoursError(error);
}

export async function deleteWeeklyHours(client: DentalConnectClient, id: string): Promise<void> {
  const { error } = await client.from('consultant_weekly_hours').delete().eq('id', id);
  if (error) throw error;
}

/** Adds a day off (YYYY-MM-DD); adding one that exists is fine. */
export async function addTimeOff(client: DentalConnectClient, date: string): Promise<void> {
  const uid = await requireUserId(client);
  const { error } = await client.from('consultant_time_off').insert({ consultant_id: uid, off_date: date });
  if (error && (error as { code?: string }).code !== UNIQUE_VIOLATION) throw error;
}

export async function removeTimeOff(client: DentalConnectClient, date: string): Promise<void> {
  const uid = await requireUserId(client);
  const { error } = await client
    .from('consultant_time_off')
    .delete()
    .eq('consultant_id', uid)
    .eq('off_date', date);
  if (error) throw error;
}

/** What clinics see; empty for unverified specialists. */
export async function getConsultantAvailability(
  client: DentalConnectClient,
  consultantId: string,
): Promise<ConsultantAvailability> {
  const { data, error } = await client.rpc('get_consultant_availability', { p_consultant_id: consultantId });
  if (error) throw error;
  const av = data as ConsultantAvailability | null;
  return { hours: av?.hours ?? [], time_off: av?.time_off ?? [] };
}
