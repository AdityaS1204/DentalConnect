import type { DentalConnectClient } from '../client';

/**
 * PostgREST reports an UPDATE that matches no rows (row missing, or hidden by
 * RLS) as success. For these one-row writes that is a bug, not a no-op: the
 * user's documents would silently not be saved. Turn it into a clear error.
 */
function assertUpdated(
  result: { data: unknown[] | null; error: unknown },
  missingMessage: string,
): void {
  if (result.error) throw result.error;
  if (!result.data || result.data.length === 0) throw new Error(missingMessage);
}

const MISSING_PROFILE =
  'No profile found for this account. Sign out and register again, or contact support.';

async function currentUserId(client: DentalConnectClient): Promise<string> {
  const {
    data: { user },
  } = await client.auth.getUser();
  if (!user) throw new Error('Not signed in');
  return user.id;
}

async function markPending(client: DentalConnectClient, userId: string): Promise<void> {
  assertUpdated(
    await client.from('profiles').update({ status: 'pending' }).eq('id', userId).select('id'),
    MISSING_PROFILE,
  );
}

/**
 * Records a clinic's uploaded registration certificate and advances the account
 * from `incomplete` to `pending` (awaiting admin review). Relies on the current
 * session; own-row RLS restricts the writes to the caller's rows.
 *
 * NOTE: status transitions are not yet server-enforced — hardening (an RPC /
 * column policy preventing a user from setting arbitrary statuses) is a later step.
 */
export async function submitClinicCertificate(
  client: DentalConnectClient,
  certificateKey: string,
): Promise<void> {
  const userId = await currentUserId(client);

  assertUpdated(
    await client
      .from('clinic_profiles')
      .update({ certificate_key: certificateKey })
      .eq('profile_id', userId)
      .select('profile_id'),
    'No clinic profile found for this account. Sign out and register again, or contact support.',
  );
  await markPending(client, userId);
}

/**
 * Records a consultant's uploaded DCI registration + MDS degree keys and
 * advances the account from `incomplete` to `pending`. Same caveats as
 * {@link submitClinicCertificate}.
 */
export async function submitConsultantDocuments(
  client: DentalConnectClient,
  docs: { dciDocKey: string; mdsDocKey: string },
): Promise<void> {
  const userId = await currentUserId(client);

  assertUpdated(
    await client
      .from('consultant_profiles')
      .update({ dci_doc_key: docs.dciDocKey, mds_doc_key: docs.mdsDocKey })
      .eq('profile_id', userId)
      .select('profile_id'),
    'No specialist profile found for this account. Sign out and register again, or contact support.',
  );
  await markPending(client, userId);
}
