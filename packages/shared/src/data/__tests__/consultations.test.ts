import {
  assignConsultant,
  cancelConsultation,
  getMyReaction,
  listMyReactions,
  listRequestReactions,
  reactToRequest,
  withdrawReaction,
  completeConsultation,
  createConsultationRequest,
  getConsultation,
  listMyConsultations,
  listOpenRequests,
  respondToConsultation,
  confirmSchedule,
  republishRequest,
  requestReschedule,
  respondToReschedule,
  withdrawReschedule,
} from '../consultations';
import {
  consultationMeta,
  consultationRequestSchema,
  consultationTime,
  effectiveStatus,
  isExpired,
  openUntilLabel,
  rescheduleSchema,
  scheduleState,
  consultationStatusChip,
  consultantKpis,
  filterClinicConsultations,
  filterConsultantRequests,
  findTreatment,
  formatDateTime,
  formatRelativeDay,
  nextUpcomingConsultation,
  reactionChip,
  treatmentLabel,
} from '../../schemas/consultation';
import type { DentalConnectClient } from '../../client';
import type { ConsultationView, MyReaction } from '../../types/database';

type Result = { data?: unknown; error?: { message: string } | null };

function makeClient(result: Result = {}) {
  const calls: unknown[][] = [];
  const client = {
    rpc: jest.fn(async (fn: string, args?: unknown) => {
      calls.push(args === undefined ? [fn] : [fn, args]);
      return { data: null, error: null, ...result };
    }),
  } as unknown as DentalConnectClient;
  return { client, calls };
}

const row = (over: Partial<ConsultationView>): ConsultationView => ({
  id: 'r',
  clinic_id: 'cl',
  consultant_id: null,
  is_open: true,
  specialty: 'Endodontist',
  treatment: 'Root Canal / Retreatment',
  description: 'Pain in 36',
  preferred_at: '2026-11-24T05:30:00.000Z',
  mode: 'online',
  clinic_address: 'FC Road, Pune',
  status: 'pending',
  created_at: '2026-11-20T10:00:00.000Z',
  responded_at: null,
  photo_count: 0,
  xray_count: 0,
  clinic_name: 'Advance Dental Clinic',
  clinic_city: 'Pune',
  consultant_name: null,
  consultant_avatar: null,
  consultant_specialty: null,
  viewer_role: 'clinic',
  expires_at: null,
  // Server: the scheduled time starts as the preferred time.
  scheduled_at: over.preferred_at ?? '2026-11-24T05:30:00.000Z',
  schedule_confirmed_at: null,
  reschedule_proposed_at: null,
  reschedule_proposed_by: null,
  reschedule_note: null,
  ...over,
});

describe('consultation data', () => {
  it('createConsultationRequest maps to the RPC and returns the id', async () => {
    const { client, calls } = makeClient({ data: 'new-id' });
    const when = new Date('2026-11-24T05:30:00.000Z');
    await expect(
      createConsultationRequest(client, {
        specialty: 'Endodontist',
        treatment: 'Root Canal / Retreatment',
        description: '  Pain in 36  ',
        preferredAt: when,
        mode: 'onsite',
        clinicAddress: ' FC Road ',
        consultantId: 'sp-1',
        photoKeys: ['cases/cl/a.jpg'],
      }),
    ).resolves.toBe('new-id');
    expect(calls).toEqual([
      [
        'create_consultation_request',
        {
          p_specialty: 'Endodontist',
          p_treatment: 'Root Canal / Retreatment',
          p_description: 'Pain in 36',
          p_preferred_at: '2026-11-24T05:30:00.000Z',
          p_mode: 'onsite',
          p_clinic_address: 'FC Road',
          p_consultant_id: 'sp-1',
          p_photo_keys: ['cases/cl/a.jpg'],
          p_xray_keys: [],
          p_expires_in_hours: null,
        },
      ],
    ]);
  });

  it('open request sends a null consultant', async () => {
    const { client, calls } = makeClient({ data: 'x' });
    await createConsultationRequest(client, {
      specialty: 'Periodontist',
      treatment: 'Flap Surgery',
      description: 'Deep pockets in 36-37',
      preferredAt: new Date(),
      mode: 'online',
      clinicAddress: 'FC Road',
    });
    expect((calls[0]![1] as { p_consultant_id: unknown }).p_consultant_id).toBeNull();
    expect((calls[0]![1] as { p_expires_in_hours: unknown }).p_expires_in_hours).toBeNull();
  });

  it('open request passes its expiry; a direct request never does', async () => {
    const { client, calls } = makeClient({ data: 'x' });
    const base = {
      specialty: 'Periodontist',
      treatment: 'Flap Surgery',
      description: 'Deep pockets in 36-37',
      preferredAt: new Date(),
      mode: 'online' as const,
      clinicAddress: 'FC Road',
      expiresInHours: 6,
    };
    await createConsultationRequest(client, base);
    await createConsultationRequest(client, { ...base, consultantId: 'sp-1' });
    expect(calls.map((c) => (c[1] as { p_expires_in_hours: unknown }).p_expires_in_hours)).toEqual([6, null]);
  });

  it('list/get/respond/cancel/complete call their RPCs and surface errors', async () => {
    const rows = [row({})];
    let c = makeClient({ data: rows });
    await expect(listMyConsultations(c.client)).resolves.toEqual(rows);
    await expect(listOpenRequests(c.client)).resolves.toEqual(rows);
    await expect(getConsultation(c.client, 'r')).resolves.toEqual(rows[0]);
    expect(c.calls).toEqual([['list_my_consultations'], ['list_open_requests'], ['get_consultation', { p_id: 'r' }]]);

    c = makeClient({ data: [] });
    await expect(getConsultation(c.client, 'gone')).resolves.toBeNull();

    c = makeClient({ data: 'accepted' });
    await expect(respondToConsultation(c.client, 'r', true)).resolves.toBe('accepted');
    await cancelConsultation(c.client, 'r');
    await completeConsultation(c.client, 'r');
    expect(c.calls).toEqual([
      ['respond_to_consultation', { p_id: 'r', p_accept: true }],
      ['cancel_consultation', { p_id: 'r' }],
      ['complete_consultation', { p_id: 'r' }],
    ]);

    c = makeClient({ error: { message: 'Another specialist has already accepted this request' } });
    await expect(respondToConsultation(c.client, 'r', true)).rejects.toMatchObject({
      message: 'Another specialist has already accepted this request',
    });
    await expect(listOpenRequests(c.client)).rejects.toBeTruthy();
  });
});

describe('consultation form schema', () => {
  const valid = {
    treatment: 'Root Canal / Retreatment',
    description: 'Pain in 36 with previous restoration.',
    preferredAt: new Date(Date.now() + 3_600_000),
    mode: 'online' as const,
    clinicAddress: 'Advance Dental Clinic, FC Road, Pune',
  };

  it('accepts a complete request', () => {
    expect(consultationRequestSchema.safeParse(valid).success).toBe(true);
  });

  it.each([
    [{ treatment: 'Whitening' }, 'Select the required treatment'],
    [{ description: 'short' }, 'Describe the case in at least 10 characters'],
    [{ preferredAt: new Date(Date.now() - 60_000) }, 'Pick a time in the future'],
    [{ preferredAt: undefined }, 'Select a preferred date and time'],
    [{ clinicAddress: ' ' }, 'Enter the clinic address'],
  ])('rejects %o', (patch, message) => {
    const r = consultationRequestSchema.safeParse({ ...valid, ...patch });
    expect(r.success).toBe(false);
    expect(r.error!.issues[0]!.message).toBe(message);
  });

  it('treatment options carry their specialty and Stitch label', () => {
    const t = findTreatment('Flap Surgery')!;
    expect(t.specialty).toBe('Periodontist');
    expect(treatmentLabel(t)).toBe('Periodontics — Flap Surgery');
  });
});

describe('consultation display helpers', () => {
  const now = new Date(2026, 10, 24, 12, 0);

  it('status chip wording depends on who is looking', () => {
    expect(consultationStatusChip('pending', 'clinic')).toEqual({ label: 'Pending', tone: 'warning' });
    expect(consultationStatusChip('pending', 'consultant')).toEqual({ label: 'New', tone: 'warning' });
    expect(consultationStatusChip('accepted', 'clinic').tone).toBe('success');
    expect(consultationStatusChip('completed', 'consultant').label).toBe('Completed');
  });

  it('formats days like the Stitch lists', () => {
    expect(formatRelativeDay(new Date(2026, 10, 24, 10, 14), now)).toBe('Today, 10:14 AM');
    expect(formatRelativeDay(new Date(2026, 10, 23, 18, 20), now)).toBe('Yesterday, 6:20 PM');
    expect(formatRelativeDay(new Date(2026, 10, 25, 9, 0), now)).toBe('Tomorrow, 9:00 AM');
    expect(formatRelativeDay(new Date(2026, 10, 10, 9, 0), now)).toBe('10 Nov, 2026');
    expect(formatDateTime(new Date(2026, 10, 26, 17, 0))).toBe('26 Nov, 2026 at 5:00 PM');
    expect(formatDateTime(new Date(2026, 10, 26, 0, 5))).toBe('26 Nov, 2026 at 12:05 AM');
    expect(
      consultationMeta({ preferred_at: new Date(2026, 10, 26, 17, 0).toISOString(), mode: 'onsite' }, now),
    ).toBe('26 Nov, 2026 · On-site');
  });

  it('filters clinic tabs and merges the specialist "New" feed newest first', () => {
    const a = row({ id: 'a', status: 'pending', created_at: '2026-11-20T10:00:00Z' });
    const b = row({ id: 'b', status: 'accepted' });
    const c = row({ id: 'c', status: 'completed' });
    expect(filterClinicConsultations([a, b, c], 'all')).toHaveLength(3);
    expect(filterClinicConsultations([a, b, c], 'accepted').map((r) => r.id)).toEqual(['b']);

    const open = row({ id: 'o', created_at: '2026-11-21T10:00:00Z' });
    expect(filterConsultantRequests([a, b, c], [open], 'new').map((r) => r.id)).toEqual(['o', 'a']);
    expect(filterConsultantRequests([a, b, c], [open], 'completed').map((r) => r.id)).toEqual(['c']);
  });
});

describe('home summaries', () => {
  const now = new Date('2026-11-24T06:00:00Z');
  const future = '2026-11-25T06:00:00Z';
  const past = '2026-11-20T06:00:00Z';

  it('consultantKpis counts new (open + pending direct), upcoming and completed', () => {
    const mine = [
      row({ id: 'p', status: 'pending', is_open: false }),
      row({ id: 'a1', status: 'accepted', preferred_at: future }),
      row({ id: 'a2', status: 'accepted', preferred_at: past }),
      row({ id: 'c', status: 'completed' }),
      row({ id: 'd', status: 'declined' }),
    ];
    expect(consultantKpis(mine, [row({ id: 'o1' }), row({ id: 'o2' })], now)).toEqual({
      newRequests: 3,
      upcoming: 1,
      completed: 1,
    });
  });

  it('nextUpcomingConsultation picks the soonest future accepted visit', () => {
    const rows = [
      row({ id: 'late', status: 'accepted', preferred_at: '2026-11-30T06:00:00Z' }),
      row({ id: 'soon', status: 'accepted', preferred_at: future }),
      row({ id: 'old', status: 'accepted', preferred_at: past }),
      row({ id: 'pend', status: 'pending', preferred_at: '2026-11-24T07:00:00Z' }),
    ];
    expect(nextUpcomingConsultation(rows, now)?.id).toBe('soon');
    expect(nextUpcomingConsultation([], now)).toBeNull();
  });
});

describe('live request reactions', () => {
  const reaction = (over: Partial<MyReaction>): MyReaction => ({
    ...row({ viewer_role: 'consultant' }),
    reaction_status: 'interested',
    reacted_at: '2026-11-21T10:00:00.000Z',
    ...over,
  });

  it('RPC wrappers map arguments', async () => {
    const { client, calls } = makeClient({ data: [] });
    await reactToRequest(client, 'r1');
    await withdrawReaction(client, 'r1');
    await listMyReactions(client);
    await getMyReaction(client, 'r1');
    await listRequestReactions(client, 'r1');
    await assignConsultant(client, 'r1', 'c9');
    expect(calls).toEqual([
      ['react_to_request', { p_id: 'r1' }],
      ['withdraw_reaction', { p_id: 'r1' }],
      ['list_my_reactions', {}],
      ['list_my_reactions', { p_id: 'r1' }],
      ['list_request_reactions', { p_id: 'r1' }],
      ['assign_consultant_to_request', { p_id: 'r1', p_consultant_id: 'c9' }],
    ]);
  });

  it('getMyReaction returns null when absent; errors are thrown', async () => {
    expect(await getMyReaction(makeClient({ data: [] }).client, 'x')).toBeNull();
    await expect(assignConsultant(makeClient({ error: { message: 'taken' } }).client, 'r', 'c')).rejects.toEqual({
      message: 'taken',
    });
  });

  it('open requests I reacted to move from New to Interested; filled stays visible there', () => {
    const o1 = row({ id: 'o1' });
    const o2 = row({ id: 'o2', created_at: '2026-11-21T10:00:00.000Z' });
    const reactions = [
      reaction({ id: 'o1' }),
      reaction({ id: 'f', reaction_status: 'filled' }),
      reaction({ id: 'w', reaction_status: 'withdrawn' }),
    ];
    expect(filterConsultantRequests([], [o1, o2], 'new', reactions).map((r) => r.id)).toEqual(['o2']);
    expect(filterConsultantRequests([], [o1, o2], 'interested', reactions).map((r) => r.id)).toEqual(['o1', 'f']);
    expect(consultantKpis([], [o1, o2], new Date(), reactions).newRequests).toBe(1);
  });

  it('reactionChip uses polite copy', () => {
    expect(reactionChip('filled')).toEqual({ label: 'Position filled', tone: 'neutral' });
    expect(reactionChip('interested').label).toBe('Interest sent');
    expect(reactionChip('selected').tone).toBe('success');
  });
});

describe('live request expiry', () => {
  const now = new Date('2026-11-21T10:00:00.000Z');
  const open = row({ expires_at: '2026-11-21T09:59:00.000Z' });

  it('a pending open request past its deadline reads as expired before the server sweep', () => {
    expect(isExpired(open, now)).toBe(true);
    expect(effectiveStatus(open, now)).toBe('expired');
    expect(isExpired(row({ expires_at: '2026-11-21T12:00:00.000Z' }), now)).toBe(false);
    expect(isExpired(row({ status: 'expired' }), now)).toBe(true);
    // Direct requests and assigned ones never expire.
    expect(isExpired(row({ is_open: false, expires_at: '2026-11-01T00:00:00.000Z' }), now)).toBe(false);
    expect(isExpired({ ...open, consultant_id: 'sp', status: 'accepted' }, now)).toBe(false);
  });

  it('clinic Pending tab drops expired requests; chips say Expired / Request expired', () => {
    const live = row({ id: 'live', expires_at: '2026-11-21T12:00:00.000Z' });
    expect(filterClinicConsultations([open, live], 'pending', now).map((r) => r.id)).toEqual(['live']);
    expect(consultationStatusChip('expired', 'clinic')).toEqual({ label: 'Expired', tone: 'neutral' });
    expect(reactionChip('expired')).toEqual({ label: 'Request expired', tone: 'neutral' });
  });

  it('openUntilLabel only for live open requests', () => {
    expect(openUntilLabel(row({ expires_at: '2026-11-21T12:00:00.000Z' }), now)).toMatch(/^Open until Today, /);
    expect(openUntilLabel(open, now)).toBeNull();
    expect(openUntilLabel(row({ is_open: false }), now)).toBeNull();
  });

  it('expired responses stay on the specialist Interested tab', () => {
    const mine = { ...row({ id: 'x', status: 'expired' }), reaction_status: 'expired', reacted_at: '' } as MyReaction;
    expect(filterConsultantRequests([], [], 'interested', [mine]).map((r) => r.id)).toEqual(['x']);
  });

  it('expiry choice must be one of the offered options', () => {
    const base = {
      treatment: 'Flap Surgery',
      description: 'Deep pockets in 36-37',
      preferredAt: new Date(Date.now() + 86_400_000),
      mode: 'online',
      clinicAddress: 'FC Road, Pune',
    };
    expect(consultationRequestSchema.safeParse({ ...base, expiresInHours: 12 }).success).toBe(true);
    expect(consultationRequestSchema.safeParse({ ...base, expiresInHours: 5 }).success).toBe(false);
    expect(consultationRequestSchema.safeParse(base).success).toBe(true);
  });

  it('republishRequest maps its arguments', async () => {
    const { client, calls } = makeClient({ data: 'new' });
    await expect(republishRequest(client, 'r1', new Date('2026-11-25T05:30:00.000Z'), 12)).resolves.toBe('new');
    expect(calls).toEqual([
      ['republish_request', { p_id: 'r1', p_preferred_at: '2026-11-25T05:30:00.000Z', p_expires_in_hours: 12 }],
    ]);
  });
});

describe('scheduling', () => {
  it('scheduleState follows confirmation and open proposals', () => {
    expect(scheduleState(row({}))).toBe('none');
    expect(scheduleState(row({ status: 'accepted' }))).toBe('awaiting_confirmation');
    expect(scheduleState(row({ status: 'accepted', schedule_confirmed_at: 'x' }))).toBe('confirmed');
    expect(
      scheduleState(row({ status: 'accepted', schedule_confirmed_at: 'x', reschedule_proposed_at: 'y' })),
    ).toBe('reschedule_requested');
  });

  it('upcoming + meta use the scheduled time, not the original preference', () => {
    const now = new Date('2026-11-21T10:00:00.000Z');
    const moved = row({
      status: 'accepted',
      consultant_id: 'sp',
      preferred_at: '2026-11-20T05:30:00.000Z',
      scheduled_at: '2026-11-23T05:30:00.000Z',
    });
    expect(consultationTime(moved).toISOString()).toBe('2026-11-23T05:30:00.000Z');
    expect(nextUpcomingConsultation([moved], now)?.id).toBe('r');
    expect(consultantKpis([moved], [], now).upcoming).toBe(1);
    expect(consultationMeta(moved, now)).toBe(`${formatRelativeDay(new Date('2026-11-23T05:30:00.000Z'), now)} · Online`);
  });

  it('reschedule form needs a future time and a short note', () => {
    const future = new Date(Date.now() + 3_600_000);
    expect(rescheduleSchema.safeParse({ newTime: future, note: 'Patient travelling' }).success).toBe(true);
    expect(rescheduleSchema.safeParse({ newTime: new Date(Date.now() - 1000) }).success).toBe(false);
    expect(rescheduleSchema.safeParse({ newTime: future, note: 'x'.repeat(301) }).success).toBe(false);
  });

  it('RPC wrappers map arguments and surface errors', async () => {
    const { client, calls } = makeClient();
    await confirmSchedule(client, 'c1');
    await requestReschedule(client, 'c1', new Date('2026-11-25T05:30:00.000Z'), '  Patient travelling ');
    await requestReschedule(client, 'c1', new Date('2026-11-25T05:30:00.000Z'), '   ');
    await respondToReschedule(client, 'c1', false);
    await withdrawReschedule(client, 'c1');
    expect(calls).toEqual([
      ['confirm_consultation_schedule', { p_id: 'c1' }],
      ['request_reschedule', { p_id: 'c1', p_new_time: '2026-11-25T05:30:00.000Z', p_note: 'Patient travelling' }],
      ['request_reschedule', { p_id: 'c1', p_new_time: '2026-11-25T05:30:00.000Z', p_note: null }],
      ['respond_to_reschedule', { p_id: 'c1', p_accept: false }],
      ['withdraw_reschedule', { p_id: 'c1' }],
    ]);
    const failing = makeClient({ error: { message: 'Only the specialist confirms the time' } }).client;
    await expect(confirmSchedule(failing, 'c1')).rejects.toMatchObject({
      message: 'Only the specialist confirms the time',
    });
  });
});
