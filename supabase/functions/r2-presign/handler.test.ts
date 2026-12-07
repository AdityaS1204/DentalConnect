// Run: bun run test:functions   (deno test supabase/functions)
import { assert, assertEquals, assertMatch } from 'jsr:@std/assert@1';
import { AwsClient } from 'https://esm.sh/aws4fetch@1.0.20';
import { createHandler, type PresignDeps, URL_TTL_SECONDS } from './handler.ts';

const ENV: Record<string, string> = {
  R2_ACCOUNT_ID: '0123456789abcdef0123456789abcdef',
  R2_BUCKET: 'dental-connect-docs',
  R2_ACCESS_KEY_ID: 'AKIDTEST',
  R2_SECRET_ACCESS_KEY: 'secret-test',
};

function deps(overrides: Partial<PresignDeps> = {}): PresignDeps {
  return {
    getUserId: (auth) => Promise.resolve(auth === 'Bearer good-jwt' ? 'user-1' : null),
    env: (name) => ENV[name],
    signPutUrl: (url) => Promise.resolve(`${url}&X-Amz-Signature=fake`),
    newId: () => 'fixed-id',
    ...overrides,
  };
}

function post(body: unknown, auth = 'Bearer good-jwt') {
  return new Request('http://localhost/r2-presign', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(auth ? { Authorization: auth } : {}) },
    body: JSON.stringify(body),
  });
}

async function call(handler: (r: Request) => Promise<Response>, req: Request) {
  const res = await handler(req);
  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : null };
}

// The handler logs on 5xx paths; keep test output clean.
const silenceErrors = () => {
  const original = console.error;
  console.error = () => {};
  return () => (console.error = original);
};

Deno.test('OPTIONS preflight returns CORS headers', async () => {
  const res = await createHandler(deps())(new Request('http://localhost', { method: 'OPTIONS' }));
  assertEquals(res.status, 200);
  assertEquals(res.headers.get('Access-Control-Allow-Origin'), '*');
  await res.text();
});

Deno.test('rejects non-POST methods with 405', async () => {
  const r = await call(createHandler(deps()), new Request('http://localhost', { method: 'GET' }));
  assertEquals(r.status, 405);
});

Deno.test('401 when the Authorization header is missing', async () => {
  const r = await call(createHandler(deps()), post({ contentType: 'application/pdf' }, ''));
  assertEquals(r, { status: 401, body: { error: 'Missing authorization' } });
});

Deno.test('401 when the session is invalid', async () => {
  const r = await call(createHandler(deps()), post({ contentType: 'application/pdf' }, 'Bearer bad'));
  assertEquals(r, { status: 401, body: { error: 'Invalid session' } });
});

Deno.test('400 names the rejected content type', async () => {
  const r = await call(createHandler(deps()), post({ contentType: 'application/octet-stream' }));
  assertEquals(r.status, 400);
  assertMatch(r.body.error, /application\/octet-stream/);
});

Deno.test('400 when contentType is missing or the body is not JSON', async () => {
  const handler = createHandler(deps());
  assertEquals((await call(handler, post({}))).status, 400);
  const bad = new Request('http://localhost', {
    method: 'POST',
    headers: { Authorization: 'Bearer good-jwt' },
    body: 'not json',
  });
  assertEquals((await call(handler, bad)).status, 400);
});

Deno.test('500 names missing R2 secrets (without values)', async () => {
  const restore = silenceErrors();
  try {
    const r = await call(
      createHandler(deps({ env: (n) => (n === 'R2_BUCKET' ? undefined : ENV[n]) })),
      post({ contentType: 'application/pdf' }),
    );
    assertEquals(r, { status: 500, body: { error: 'Server misconfigured: missing R2_BUCKET' } });
  } finally {
    restore();
  }
});

Deno.test('500 when R2_ACCOUNT_ID is malformed (e.g. another line glued on)', async () => {
  const restore = silenceErrors();
  let signed = false;
  try {
    const r = await call(
      createHandler(
        deps({
          env: (n) =>
            n === 'R2_ACCOUNT_ID' ? '0123456789abcdef0123456789abcdef R2_BUCKET=x' : ENV[n],
          signPutUrl: () => {
            signed = true;
            return Promise.resolve('x');
          },
        }),
      ),
      post({ contentType: 'application/pdf' }),
    );
    assertEquals(r.status, 500);
    assertEquals(
      r.body.error,
      'Server misconfigured: R2_ACCOUNT_ID must be the 32-character hex Cloudflare account ID',
    );
    assertEquals(signed, false);
  } finally {
    restore();
  }
});

Deno.test('200 returns a per-user key and a URL signed for the R2 object', async () => {
  let signedFor = '';
  let creds = { accessKeyId: '', secretAccessKey: '' };
  const r = await call(
    createHandler(
      deps({
        signPutUrl: (url, c) => {
          signedFor = url;
          creds = c;
          return Promise.resolve('https://signed.example/put');
        },
      }),
    ),
    post({ fileName: 'cert.jpg', contentType: 'image/jpeg' }),
  );
  assertEquals(r.status, 200);
  assertEquals(r.body, { uploadUrl: 'https://signed.example/put', key: 'verification/user-1/fixed-id.jpg' });
  assertEquals(
    signedFor,
    `https://0123456789abcdef0123456789abcdef.r2.cloudflarestorage.com/dental-connect-docs/verification/user-1/fixed-id.jpg?X-Amz-Expires=${URL_TTL_SECONDS}`,
  );
  assertEquals(creds, { accessKeyId: 'AKIDTEST', secretAccessKey: 'secret-test' });
});

Deno.test('500 with the signer error message when signing throws', async () => {
  const restore = silenceErrors();
  try {
    const r = await call(
      createHandler(deps({ signPutUrl: () => Promise.reject(new Error('sign boom')) })),
      post({ contentType: 'application/pdf' }),
    );
    assertEquals(r, { status: 500, body: { error: 'sign boom' } });
  } finally {
    restore();
  }
});

Deno.test('real aws4fetch signer produces a SigV4 presigned PUT URL for R2', async () => {
  const aws = new AwsClient({
    accessKeyId: 'AKIDTEST',
    secretAccessKey: 'secret-test',
    service: 's3',
    region: 'auto',
  });
  const target =
    'https://acct123.r2.cloudflarestorage.com/dental-connect-docs/verification/u/x.pdf?X-Amz-Expires=300';
  const signed = new URL((await aws.sign(target, { method: 'PUT', aws: { signQuery: true } })).url);

  assertEquals(signed.host, 'acct123.r2.cloudflarestorage.com');
  assertEquals(signed.pathname, '/dental-connect-docs/verification/u/x.pdf');
  assertEquals(signed.searchParams.get('X-Amz-Expires'), '300');
  assertEquals(signed.searchParams.get('X-Amz-Algorithm'), 'AWS4-HMAC-SHA256');
  assertMatch(signed.searchParams.get('X-Amz-Credential') ?? '', /^AKIDTEST\/\d{8}\/auto\/s3\/aws4_request$/);
  assert(/^[0-9a-f]{64}$/.test(signed.searchParams.get('X-Amz-Signature') ?? ''));
});
