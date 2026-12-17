import {
  addTimeOff,
  addWeeklyHours,
  availabilityHint,
  findOverlap,
  formatMinutes,
  formatRange,
  getConsultantAvailability,
  groupHoursForDisplay,
  sortHours,
  toDateKey,
  updateWeeklyHours,
} from '../availability';
import type { DentalConnectClient } from '../../client';

type Result = { data?: unknown; error?: { message: string; code?: string } | null };

function makeClient(result: Result = {}) {
  const res = { data: null, error: null, ...result };
  const calls: { op: string; args: unknown[] }[] = [];
  const chain = (): Record<string, unknown> => {
    const c: Record<string, unknown> = {};
    for (const op of ['select', 'insert', 'update', 'delete', 'eq', 'gte', 'order']) {
      c[op] = (...args: unknown[]) => {
        calls.push({ op, args });
        return c;
      };
    }
    c.then = (resolve: (v: unknown) => unknown) => resolve(res);
    return c;
  };
  const client = {
    auth: { getUser: jest.fn(async () => ({ data: { user: { id: 's1' } }, error: null })) },
    from: jest.fn((table: string) => {
      calls.push({ op: 'from', args: [table] });
      return chain();
    }),
    rpc: jest.fn(async (fn: string, args: unknown) => {
      calls.push({ op: 'rpc', args: [fn, args] });
      return res;
    }),
  } as unknown as DentalConnectClient;
  return { client, calls };
}

const h = (weekday: number, start_minute: number, end_minute: number, id = `${weekday}-${start_minute}`) => ({
  id,
  weekday,
  start_minute,
  end_minute,
});

describe('formatMinutes / formatRange', () => {
  it('formats minutes from midnight as 12-hour clock', () => {
    expect(formatMinutes(0)).toBe('12:00 AM');
    expect(formatMinutes(720)).toBe('12:00 PM');
    expect(formatMinutes(1020)).toBe('5:00 PM');
    expect(formatMinutes(1050)).toBe('5:30 PM');
    expect(formatMinutes(1440)).toBe('12:00 AM');
  });
  it('formats a range with an en dash', () => {
    expect(formatRange(1020, 1200)).toBe('5:00 PM – 8:00 PM');
  });
});

describe('sortHours', () => {
  it('orders Monday first, Sunday last, then by start', () => {
    const sorted = sortHours([h(0, 600, 700), h(3, 600, 700), h(1, 900, 960), h(1, 600, 700)]);
    expect(sorted.map((r) => [r.weekday, r.start_minute])).toEqual([[1, 600], [1, 900], [3, 600], [0, 600]]);
  });
});

describe('findOverlap', () => {
  const rows = [h(1, 1020, 1200, 'mon')];
  it('finds an overlapping range on the same day', () => {
    expect(findOverlap(rows, { weekday: 1, start: 1080, end: 1260 })).toBe(true);
  });
  it('ignores the row being edited', () => {
    expect(findOverlap(rows, { weekday: 1, start: 1080, end: 1260 }, 'mon')).toBe(false);
  });
  it('allows ranges that only touch', () => {
    expect(findOverlap(rows, { weekday: 1, start: 1200, end: 1260 })).toBe(false);
  });
  it('allows the same time on another day', () => {
    expect(findOverlap(rows, { weekday: 3, start: 1020, end: 1200 })).toBe(false);
  });
});

describe('groupHoursForDisplay', () => {
  it('joins days that share a range, Monday first', () => {
    expect(groupHoursForDisplay([h(3, 1020, 1200), h(1, 1020, 1200), h(6, 600, 780)])).toEqual([
      { days: 'Mon, Wed', range: '5:00 PM – 8:00 PM' },
      { days: 'Sat', range: '10:00 AM – 1:00 PM' },
    ]);
  });
});

describe('toDateKey', () => {
  it('uses the local calendar date', () => {
    expect(toDateKey(new Date(2026, 11, 24, 23, 30))).toBe('2026-12-24');
    expect(toDateKey(new Date(2026, 0, 5, 0, 0))).toBe('2026-01-05');
  });
});

describe('availabilityHint', () => {
  // 2026-12-21 is a Monday.
  const mon = (hh: number, mm = 0) => new Date(2026, 11, 21, hh, mm);
  const av = { hours: [{ weekday: 1, start_minute: 1020, end_minute: 1200 }], time_off: ['2026-12-28'] };

  it('says nothing when the specialist set no hours and no time off', () => {
    expect(availabilityHint({ hours: [], time_off: [] }, mon(9))).toBeNull();
  });
  it('is null inside the hours, including the start', () => {
    expect(availabilityHint(av, mon(17))).toBeNull();
    expect(availabilityHint(av, mon(19, 30))).toBeNull();
  });
  it('is outside at the closing time and on other days', () => {
    expect(availabilityHint(av, mon(20))).toBe('outside');
    expect(availabilityHint(av, new Date(2026, 11, 22, 18))).toBe('outside');
  });
  it('is away on a day off, even inside the hours', () => {
    expect(availabilityHint(av, new Date(2026, 11, 28, 18))).toBe('away');
  });
  it('only flags days off when no weekly hours are set', () => {
    const offOnly = { hours: [], time_off: ['2026-12-28'] };
    expect(availabilityHint(offOnly, mon(9))).toBeNull();
    expect(availabilityHint(offOnly, new Date(2026, 11, 28, 9))).toBe('away');
  });
});

describe('data functions', () => {
  it('addWeeklyHours inserts one row per weekday for the signed-in specialist', async () => {
    const { client, calls } = makeClient();
    await addWeeklyHours(client, [1, 3], 1020, 1200);
    expect(calls.find((c) => c.op === 'from')?.args).toEqual(['consultant_weekly_hours']);
    expect(calls.find((c) => c.op === 'insert')?.args[0]).toEqual([
      { consultant_id: 's1', weekday: 1, start_minute: 1020, end_minute: 1200 },
      { consultant_id: 's1', weekday: 3, start_minute: 1020, end_minute: 1200 },
    ]);
  });
  it('turns the database overlap error into a readable message when adding or editing', async () => {
    const raw = {
      message: 'conflicting key value violates exclusion constraint "consultant_weekly_hours_no_overlap"',
      code: '23P01',
    };
    const readable = { message: 'This time overlaps another slot on the same day', code: '23P01' };
    const { client } = makeClient({ error: raw });
    await expect(addWeeklyHours(client, [1], 1020, 1200)).rejects.toMatchObject(readable);
    await expect(updateWeeklyHours(client, 'mon', { weekday: 1, start: 1020, end: 1200 })).rejects.toMatchObject(readable);
  });
  it('leaves other save errors unchanged', async () => {
    const { client } = makeClient({ error: { message: 'permission denied', code: '42501' } });
    await expect(addWeeklyHours(client, [1], 1020, 1200)).rejects.toMatchObject({ message: 'permission denied', code: '42501' });
  });
  it('addTimeOff treats an existing day off as success', async () => {
    const { client } = makeClient({ error: { message: 'duplicate key', code: '23505' } });
    await expect(addTimeOff(client, '2026-12-24')).resolves.toBeUndefined();
  });
  it('getConsultantAvailability calls the RPC and defaults to empty', async () => {
    const { client, calls } = makeClient({ data: null });
    await expect(getConsultantAvailability(client, 'c1')).resolves.toEqual({ hours: [], time_off: [] });
    expect(calls).toContainEqual({ op: 'rpc', args: ['get_consultant_availability', { p_consultant_id: 'c1' }] });
  });
});
