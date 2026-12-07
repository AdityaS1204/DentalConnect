import { AwsClient } from "aws4fetch";

/**
 * Mints a short-lived presigned GET URL for a private R2 object. Server-only:
 * the R2 credentials come from (non-public) Vercel env vars. Mirrors the PUT
 * presign in supabase/functions/r2-presign.
 */
export async function presignGet(key: string, expiresSeconds = 300): Promise<string> {
  const accountId = process.env.R2_ACCOUNT_ID!;
  const bucket = process.env.R2_BUCKET!;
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
