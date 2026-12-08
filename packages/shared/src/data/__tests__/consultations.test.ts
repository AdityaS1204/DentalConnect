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
} from '../consultations';
import {
  consultationMeta,
  consultationRequestSchema,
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
