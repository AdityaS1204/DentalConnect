// Supabase Edge Function: mints short-lived presigned URLs for Cloudflare R2
// (S3-compatible):
//   * PUT for a verification document, or a consultation case image
//     (`purpose: 'case'`), under the caller's own folder;
//   * GET for a consultation's attachments (`action: 'view'`), only when the
//     database says the caller may see that consultation. The R2 credentials
// live only in this function's environment (Supabase secrets) — never in the
// mobile app or the repo.
//
// The bucket stays PRIVATE: this returns the object key to persist, not a public
// URL. The admin panel's presigned GET is how a reviewer reads it.
//
// Request logic lives in handler.ts (unit-tested: `bun run test:functions`).
//
// Deploy:   supabase functions deploy r2-presign
// Secrets:  supabase secrets set R2_ACCOUNT_ID=... R2_BUCKET=... \
//             R2_ACCESS_KEY_ID=... R2_SECRET_ACCESS_KEY=...
// (SUPABASE_URL / SUPABASE_ANON_KEY are injected by the platform.)
import { AwsClient } from 'https://esm.sh/aws4fetch@1.0.20';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.0';
import { createHandler } from './handler.ts';

// A client acting as the caller (their JWT), so RLS / RPC checks apply to them.
const asCaller = (authHeader: string) =>
  createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: authHeader } },
  });

Deno.serve(
  createHandler({
    async getUserId(authHeader) {
      const supabase = asCaller(authHeader);
      const {
        data: { user },
        error,
      } = await supabase.auth.getUser();
      if (error) console.error('[r2-presign] getUser failed:', error.message);
      return error || !user ? null : user.id;
    },
    env: (name) => Deno.env.get(name),
    async signPutUrl(url, creds) {
      const aws = new AwsClient({ ...creds, service: 's3', region: 'auto' });
      // signQuery puts the signature in the query string (presigned URL).
      // Content-Type is sent by the client but left unsigned.
      const signed = await aws.sign(url, { method: 'PUT', aws: { signQuery: true } });
      return signed.url;
    },
    async signGetUrl(url, creds) {
      const aws = new AwsClient({ ...creds, service: 's3', region: 'auto' });
      const signed = await aws.sign(url, { method: 'GET', aws: { signQuery: true } });
      return signed.url;
    },
    async getAttachmentKeys(authHeader, requestId) {
      const { data, error } = await asCaller(authHeader).rpc('consultation_attachment_keys', {
        p_id: requestId,
      });
      if (error) throw new Error(error.message);
      return (data ?? []) as { kind: 'photo' | 'xray'; key: string }[];
    },
    newId: () => crypto.randomUUID(),
  }),
);
