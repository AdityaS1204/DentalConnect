import { AwsClient } from "aws4fetch";

/**
 * Mints a short-lived presigned GET URL for a private R2 object. Server-only:
 * the R2 credentials come from (non-public) Vercel env vars. Mirrors the PUT
 * presign in supabase/functions/r2-presign.
 */
const REQUIRED_ENV = ["R2_ACCOUNT_ID", "R2_BUCKET", "R2_ACCESS_KEY_ID", "R2_SECRET_ACCESS_KEY"] as const;

export async function presignGet(key: string, expiresSeconds = 300): Promise<string> {
  // Fail loudly (names only, no values) instead of signing a URL with an
  // "undefined" segment that R2 rejects with a confusing error.
  const missing = REQUIRED_ENV.filter((name) => !process.env[name]);
  if (missing.length) throw new Error(`Server misconfigured: missing ${missing.join(", ")}`);
  if (!/^[0-9a-f]{32}$/.test(process.env.R2_ACCOUNT_ID!)) {
    throw new Error("Server misconfigured: R2_ACCOUNT_ID must be the 32-character hex Cloudflare account ID");
  }

  const accountId = process.env.R2_ACCOUNT_ID;
  const bucket = process.env.R2_BUCKET;
  const endpoint = `https://${accountId}.r2.cloudflarestorage.com/${bucket}/${key}`;

  const aws = new AwsClient({
    accessKeyId: process.env.R2_ACCESS_KEY_ID!,
    secretAccessKey: process.env.R2_SECRET_ACCESS_KEY!,
    service: "s3",
    region: "auto",
  });
  const signed = await aws.sign(`${endpoint}?X-Amz-Expires=${expiresSeconds}`, {
    method: "GET",
    aws: { signQuery: true },
  });
  return signed.url;
}
