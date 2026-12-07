// Supabase Edge Function: mints a short-lived presigned PUT URL for uploading a
// verification document to Cloudflare R2 (S3-compatible). The R2 credentials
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

Deno.serve(
  createHandler({
    async getUserId(authHeader) {
      const supabase = createClient(
        Deno.env.get('SUPABASE_URL')!,
        Deno.env.get('SUPABASE_ANON_KEY')!,
        { global: { headers: { Authorization: authHeader } } },
      );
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
    newId: () => crypto.randomUUID(),
  }),
);
