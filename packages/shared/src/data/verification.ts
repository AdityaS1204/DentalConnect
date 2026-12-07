import type { DentalConnectClient } from '../client';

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
  const {
    data: { user },
  } = await client.auth.getUser();
  if (!user) throw new Error('Not signed in');

  const { error: certError } = await client
    .from('clinic_profiles')
    .update({ certificate_key: certificateKey })
    .eq('profile_id', user.id);
  if (certError) throw certError;

  const { error: statusError } = await client
    .from('profiles')
    .update({ status: 'pending' })
    .eq('id', user.id);
  if (statusError) throw statusError;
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
  const {
    data: { user },
  } = await client.auth.getUser();
  if (!user) throw new Error('Not signed in');

  const { error: docError } = await client
    .from('consultant_profiles')
    .update({ dci_doc_key: docs.dciDocKey, mds_doc_key: docs.mdsDocKey })
    .eq('profile_id', user.id);
  if (docError) throw docError;

  const { error: statusError } = await client
    .from('profiles')
    .update({ status: 'pending' })
    .eq('id', user.id);
  if (statusError) throw statusError;
}
