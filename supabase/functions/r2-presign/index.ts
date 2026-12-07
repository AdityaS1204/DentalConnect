// Supabase Edge Function: mints a short-lived presigned PUT URL for uploading a
// verification document to Cloudflare R2 (S3-compatible). The R2 credentials
// live only in this function's environment (Supabase secrets) — never in the
// mobile app or the repo.
//
// The bucket stays PRIVATE: this returns the object key to persist, not a public
// URL. An admin-facing presigned GET (built later) is how a reviewer reads it.
//
// Deploy:   supabase functions deploy r2-presign
// Secrets:  supabase secrets set R2_ACCOUNT_ID=... R2_BUCKET=... \
//             R2_ACCESS_KEY_ID=... R2_SECRET_ACCESS_KEY=...
// (SUPABASE_URL / SUPABASE_ANON_KEY are injected by the platform.)
import { AwsClient } from 'https://esm.sh/aws4fetch@1.0.20';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.0';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const ALLOWED_TYPES: Record<string, string> = {
  'application/pdf': 'pdf',
  'image/jpeg': 'jpg',
  'image/png': 'png',
};

function json(body: unknown, status: number) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, 'Content-Type': 'application/json' },
  });
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);

  try {
    const authHeader = req.headers.get('Authorization') ?? '';
    if (!authHeader.startsWith('Bearer ')) return json({ error: 'Missing authorization' }, 401);

    // Verify the caller is a signed-in Supabase user.
    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_ANON_KEY')!,
      { global: { headers: { Authorization: authHeader } } },
    );
    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser();
    if (userError || !user) return json({ error: 'Invalid session' }, 401);

    const { fileName, contentType } = (await req.json()) as {
      fileName?: string;
      contentType?: string;
    };
    const ext = contentType ? ALLOWED_TYPES[contentType] : undefined;
    if (!ext) return json({ error: 'Unsupported file type (pdf, jpg or png only)' }, 400);

    const accountId = Deno.env.get('R2_ACCOUNT_ID')!;
    const bucket = Deno.env.get('R2_BUCKET')!;
    const key = `verification/${user.id}/${crypto.randomUUID()}.${ext}`;
    const endpoint = `https://${accountId}.r2.cloudflarestorage.com/${bucket}/${key}`;

    const aws = new AwsClient({
      accessKeyId: Deno.env.get('R2_ACCESS_KEY_ID')!,
      secretAccessKey: Deno.env.get('R2_SECRET_ACCESS_KEY')!,
      service: 's3',
      region: 'auto',
    });
    // signQuery puts the signature in the query string (presigned URL); X-Amz-Expires
    // caps its lifetime. Content-Type is sent by the client but left unsigned.
    const signed = await aws.sign(`${endpoint}?X-Amz-Expires=300`, {
      method: 'PUT',
      aws: { signQuery: true },
    });

    return json({ uploadUrl: signed.url, key }, 200);
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : 'Presign failed' }, 500);
  }
});
