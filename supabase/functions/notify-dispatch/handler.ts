// Request logic for notify-dispatch, with side effects injected so it can be
// unit-tested under Deno (see handler.test.ts). index.ts wires the real deps.
//
// Drains public.notification_outbox: claims pending rows, sends one Expo push
// message per (row, device token), then marks rows sent / failed and drops
// tokens Expo reports as DeviceNotRegistered.

export interface OutboxRow {
  id: number;
  user_id: string;
  title: string;
  body: string;
  data: Record<string, unknown>;
  tokens: string[];
}

export interface ExpoMessage {
  to: string;
  title: string;
  body: string;
  data: Record<string, unknown>;
  sound: 'default';
  channelId: string;
  priority: 'high';
}

export type ExpoTicket =
  | { status: 'ok'; id?: string }
  | { status: 'error'; message?: string; details?: { error?: string } };

export interface DispatchDeps {
  env(name: string): string | undefined;
  claim(limit: number): Promise<OutboxRow[]>;
  /** POSTs ≤100 messages to the Expo push API; returns one ticket per message, in order. */
  send(messages: ExpoMessage[]): Promise<ExpoTicket[]>;
  finish(sent: number[], failed: number[], error: string | null): Promise<void>;
  removeTokens(tokens: string[]): Promise<void>;
}

/** Android channel created by the app (src/lib/notifications). */
export const CHANNEL_ID = 'consultations';
export const EXPO_BATCH = 100;
export const CLAIM_LIMIT = 100;
/** Bounded work per invocation; leftovers go on the next kick / retry sweep. */
export const MAX_ROUNDS = 5;

function json(body: unknown, status: number) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

/** Length-independent comparison so the secret can't be guessed byte by byte. */
export function safeEqual(a: string, b: string): boolean {
  const enc = new TextEncoder();
  const x = enc.encode(a);
  const y = enc.encode(b);
  let diff = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) diff |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return diff === 0;
}

export function chunk<T>(items: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

export interface RoundResult {
  sent: number[];
  failed: number[];
  error: string | null;
  deadTokens: string[];
}

/** Sends one claimed batch and works out each row's outcome. */
export async function dispatchRows(rows: OutboxRow[], send: DispatchDeps['send']): Promise<RoundResult> {
  const messages: { rowId: number; msg: ExpoMessage }[] = [];
  for (const row of rows) {
    for (const to of row.tokens) {
      messages.push({
        rowId: row.id,
        msg: {
          to,
          title: row.title,
          body: row.body,
          data: row.data ?? {},
          sound: 'default',
          channelId: CHANNEL_ID,
          priority: 'high',
        },
      });
    }
  }

  const delivered = new Set<number>();
  const errored = new Set<number>();
  const deadTokens: string[] = [];
  let error: string | null = null;

  for (const part of chunk(messages, EXPO_BATCH)) {
    let tickets: ExpoTicket[];
    try {
      tickets = await send(part.map((p) => p.msg));
    } catch (e) {
      error = e instanceof Error ? e.message : String(e);
      for (const p of part) errored.add(p.rowId);
      continue;
    }
    part.forEach((p, i) => {
      const t = tickets[i];
      if (t?.status === 'ok') {
        delivered.add(p.rowId);
      } else if (t?.details?.error === 'DeviceNotRegistered') {
        // Dead device: drop it, but this isn't a reason to retry the row.
        deadTokens.push(p.msg.to);
      } else {
        error = t?.message ?? t?.details?.error ?? 'Unknown push error';
        errored.add(p.rowId);
      }
    });
  }

  const sent: number[] = [];
  const failed: number[] = [];
  for (const row of rows) {
    // A row is done when any device got it, or there was nothing to retry
    // (no devices, or every device is gone). Otherwise retry it later.
    if (delivered.has(row.id) || !errored.has(row.id)) sent.push(row.id);
    else failed.push(row.id);
  }
  return { sent, failed, error: failed.length ? error : null, deadTokens };
}

export function createHandler(deps: DispatchDeps) {
  return async (req: Request): Promise<Response> => {
    if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);

    const expected = deps.env('NOTIFY_DISPATCH_SECRET');
    if (!expected) {
      console.error('[notify-dispatch] NOTIFY_DISPATCH_SECRET is not set');
      return json({ error: 'Not configured' }, 500);
    }
    const given = req.headers.get('x-dispatch-secret') ?? '';
    if (!safeEqual(given, expected)) return json({ error: 'Forbidden' }, 403);

    const totals = { claimed: 0, sent: 0, failed: 0, removedTokens: 0 };
    try {
      for (let round = 0; round < MAX_ROUNDS; round++) {
        const rows = await deps.claim(CLAIM_LIMIT);
        if (rows.length === 0) break;
        totals.claimed += rows.length;

        const r = await dispatchRows(rows, deps.send);
        await deps.finish(r.sent, r.failed, r.error);
        if (r.deadTokens.length) await deps.removeTokens(r.deadTokens);
        totals.sent += r.sent.length;
        totals.failed += r.failed.length;
        totals.removedTokens += r.deadTokens.length;
        if (r.failed.length) {
          console.error('[notify-dispatch] send failures:', r.error);
          break; // Expo is likely unhappy; let the retry sweep pick it up.
        }
        if (rows.length < CLAIM_LIMIT) break;
      }
    } catch (e) {
      console.error('[notify-dispatch] failed:', e);
      return json({ error: 'Dispatch failed', ...totals }, 500);
    }
    return json(totals, 200);
  };
}
