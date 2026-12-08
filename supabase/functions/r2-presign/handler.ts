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

/** Case photos / X-rays: images only. */
export const CASE_TYPES: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
};

/** Presigned upload URL lifetime. */
export const URL_TTL_SECONDS = 300;
/** Presigned view URL lifetime (long enough to read a case without links dying mid-screen). */
export const VIEW_TTL_SECONDS = 900;

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type AttachmentKind = 'photo' | 'xray';

export interface PresignDeps {
  /** Resolves the signed-in user's id from the request's Authorization header. */
  getUserId(authHeader: string): Promise<string | null>;
  env(name: string): string | undefined;
  /** Returns a presigned PUT URL for `url` (signature in the query string). */
  signPutUrl(
    url: string,
    creds: { accessKeyId: string; secretAccessKey: string },
  ): Promise<string>;
  /** Returns a presigned GET URL for `url`. */
  signGetUrl(
    url: string,
    creds: { accessKeyId: string; secretAccessKey: string },
  ): Promise<string>;
  /**
   * Attachment keys of a consultation the caller may see, resolved by the
   * database AS THE CALLER (RPC consultation_attachment_keys) — so access rules
   * live in one place. Empty when the caller has no access.
   */
  getAttachmentKeys(
    authHeader: string,
    requestId: string,
  ): Promise<{ kind: AttachmentKind; key: string }[]>;
  newId(): string;
}

interface Body {
  contentType?: string;
  /** Upload target: verification documents (default) or consultation case images. */
  purpose?: 'verification' | 'case';
  /** `view` returns signed GET URLs for a consultation's attachments. */
  action?: 'upload' | 'view';
  requestId?: string;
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

      const body = (await req.json().catch(() => ({}))) as Body;
      const isView = body.action === 'view';
      const isCase = body.purpose === 'case';

      let ext: string | undefined;
      if (isView) {
        if (!body.requestId || !UUID_PATTERN.test(body.requestId)) {
          return json({ error: 'A valid requestId is required' }, 400);
        }
      } else if (isCase) {
        ext = body.contentType ? CASE_TYPES[body.contentType] : undefined;
        if (!ext) {
          return json(
            { error: `Unsupported image type "${body.contentType ?? 'unknown'}" (jpg or png only)` },
            400,
          );
        }
      } else {
        ext = body.contentType ? ALLOWED_TYPES[body.contentType] : undefined;
        if (!ext) {
          return json(
            {
              error: `Unsupported file type "${body.contentType ?? 'unknown'}" (pdf, jpg or png only)`,
            },
            400,
          );
        }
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

      const creds = {
        accessKeyId: deps.env('R2_ACCESS_KEY_ID')!,
        secretAccessKey: deps.env('R2_SECRET_ACCESS_KEY')!,
      };
      const objectUrl = (key: string) =>
        `https://${deps.env('R2_ACCOUNT_ID')}.r2.cloudflarestorage.com/${deps.env('R2_BUCKET')}/${key}`;

      if (isView) {
        const keys = await deps.getAttachmentKeys(authHeader, body.requestId!);
        const attachments = await Promise.all(
          keys.map(async ({ kind, key }) => ({
            kind,
            key,
            url: await deps.signGetUrl(`${objectUrl(key)}?X-Amz-Expires=${VIEW_TTL_SECONDS}`, creds),
          })),
        );
        return json({ attachments, expiresIn: VIEW_TTL_SECONDS }, 200);
      }

      const folder = isCase ? 'cases' : 'verification';
      const key = `${folder}/${userId}/${deps.newId()}.${ext}`;
      const uploadUrl = await deps.signPutUrl(`${objectUrl(key)}?X-Amz-Expires=${URL_TTL_SECONDS}`, creds);

      return json({ uploadUrl, key }, 200);
    } catch (error) {
      console.error('[r2-presign] failed:', error);
      return json({ error: error instanceof Error ? error.message : 'Presign failed' }, 500);
    }
  };
}
