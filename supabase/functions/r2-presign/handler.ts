// Request logic for r2-presign, with its side effects injected so it can be
// unit-tested under Deno (see handler.test.ts). index.ts wires the real deps.

export const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

export const ALLOWED_TYPES: Record<string, string> = {
  'application/pdf': 'pdf',
  'image/jpeg': 'jpg',
  'image/png': 'png',
};

export const REQUIRED_ENV = [
  'R2_ACCOUNT_ID',
  'R2_BUCKET',
  'R2_ACCESS_KEY_ID',
  'R2_SECRET_ACCESS_KEY',
] as const;

/** Cloudflare account IDs are 32 lowercase hex characters. */
export const R2_ACCOUNT_ID_PATTERN = /^[0-9a-f]{32}$/;

/** Presigned URL lifetime. */
export const URL_TTL_SECONDS = 300;

export interface PresignDeps {
  /** Resolves the signed-in user's id from the request's Authorization header. */
  getUserId(authHeader: string): Promise<string | null>;
  env(name: string): string | undefined;
  /** Returns a presigned PUT URL for `url` (signature in the query string). */
  signPutUrl(
    url: string,
    creds: { accessKeyId: string; secretAccessKey: string },
  ): Promise<string>;
  newId(): string;
}

function json(body: unknown, status: number) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, 'Content-Type': 'application/json' },
  });
}

export function createHandler(deps: PresignDeps) {
  return async (req: Request): Promise<Response> => {
    if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
    if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);

    try {
      const authHeader = req.headers.get('Authorization') ?? '';
      if (!authHeader.startsWith('Bearer ')) return json({ error: 'Missing authorization' }, 401);

      const userId = await deps.getUserId(authHeader);
      if (!userId) return json({ error: 'Invalid session' }, 401);

      const body = (await req.json().catch(() => ({}))) as { contentType?: string };
      const ext = body.contentType ? ALLOWED_TYPES[body.contentType] : undefined;
      if (!ext) {
        return json(
          {
            error: `Unsupported file type "${body.contentType ?? 'unknown'}" (pdf, jpg or png only)`,
          },
          400,
        );
      }

      const missing = REQUIRED_ENV.filter((name) => !deps.env(name));
      if (missing.length) {
        console.error('[r2-presign] missing secrets:', missing.join(', '));
        return json({ error: `Server misconfigured: missing ${missing.join(', ')}` }, 500);
      }
      // Catches a mangled secret (e.g. an env-file line glued onto it) before it
      // becomes an opaque "Invalid URL" inside the signer.
      if (!R2_ACCOUNT_ID_PATTERN.test(deps.env('R2_ACCOUNT_ID')!)) {
        console.error('[r2-presign] R2_ACCOUNT_ID is malformed');
        return json(
          {
            error:
              'Server misconfigured: R2_ACCOUNT_ID must be the 32-character hex Cloudflare account ID',
          },
          500,
        );
      }

      const key = `verification/${userId}/${deps.newId()}.${ext}`;
      const endpoint = `https://${deps.env('R2_ACCOUNT_ID')}.r2.cloudflarestorage.com/${deps.env('R2_BUCKET')}/${key}`;
      const uploadUrl = await deps.signPutUrl(`${endpoint}?X-Amz-Expires=${URL_TTL_SECONDS}`, {
        accessKeyId: deps.env('R2_ACCESS_KEY_ID')!,
        secretAccessKey: deps.env('R2_SECRET_ACCESS_KEY')!,
      });

      return json({ uploadUrl, key }, 200);
    } catch (error) {
      console.error('[r2-presign] failed:', error);
      return json({ error: error instanceof Error ? error.message : 'Presign failed' }, 500);
    }
  };
}
