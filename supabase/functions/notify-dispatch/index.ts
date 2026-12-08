// Supabase Edge Function: drains public.notification_outbox to the Expo push
// service. Invoked by the database (pg_net, see migration
// 20261212120000_notifications.sql), not by the app, so JWT verification is off
// and a shared secret header guards it instead.
//
// Request logic lives in handler.ts (unit-tested: `bun run test:functions`).
//
// Deploy:   supabase functions deploy notify-dispatch --no-verify-jwt
// Secrets:  supabase secrets set NOTIFY_DISPATCH_SECRET=<same value as Vault notify_dispatch_secret>
//           (optional) EXPO_ACCESS_TOKEN=<token> if "enhanced push security" is on in Expo.
// (SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY are injected by the platform.)
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.0';
import { createHandler, type ExpoTicket, type OutboxRow } from './handler.ts';

const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false },
});

Deno.serve(
  createHandler({
    env: (name) => Deno.env.get(name),
    async claim(limit) {
      const { data, error } = await admin.rpc('claim_notifications', { p_limit: limit });
      if (error) throw new Error(`claim: ${error.message}`);
      return ((data ?? []) as OutboxRow[]).map((r) => ({ ...r, id: Number(r.id) }));
    },
    async send(messages) {
      const token = Deno.env.get('EXPO_ACCESS_TOKEN');
      const res = await fetch('https://exp.host/--/api/v2/push/send', {
        method: 'POST',
        headers: {
          accept: 'application/json',
          'content-type': 'application/json',
          ...(token ? { authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify(messages),
      });
      const payload = await res.json().catch(() => null);
      if (!res.ok || !Array.isArray(payload?.data)) {
        throw new Error(`Expo push ${res.status}: ${JSON.stringify(payload?.errors ?? payload).slice(0, 300)}`);
      }
      return payload.data as ExpoTicket[];
    },
    async finish(sent, failed, error) {
      const { error: e } = await admin.rpc('finish_notifications', {
        p_sent: sent,
        p_failed: failed,
        p_error: error,
      });
      if (e) throw new Error(`finish: ${e.message}`);
    },
    async removeTokens(tokens) {
      const { error } = await admin.rpc('remove_push_tokens', { p_tokens: tokens });
      if (error) console.error('[notify-dispatch] remove tokens:', error.message);
    },
  }),
);
