import type { DentalConnectClient } from '../client';

export interface ClinicSummary {
  clinicName: string;
  city: string;
}

export interface ConsultantSummary {
  specialty: string | null;
  city: string;
}

async function currentUserId(client: DentalConnectClient): Promise<string | null> {
  const {
    data: { user },
  } = await client.auth.getUser();
  return user?.id ?? null;
}

/** The signed-in clinic's display fields for the Home dashboard (null if missing / signed out). */
export async function getMyClinicSummary(client: DentalConnectClient): Promise<ClinicSummary | null> {
  const userId = await currentUserId(client);
  if (!userId) return null;
  const { data, error } = await client
    .from('clinic_profiles')
    .select('clinic_name, city')
    .eq('profile_id', userId)
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  return { clinicName: data.clinic_name, city: data.city };
}

/** The signed-in consultant's display fields for the Home dashboard (null if missing / signed out). */
export async function getMyConsultantSummary(
  client: DentalConnectClient,
): Promise<ConsultantSummary | null> {
  const userId = await currentUserId(client);
  if (!userId) return null;
  const { data, error } = await client
    .from('consultant_profiles')
    .select('specialty, current_city')
    .eq('profile_id', userId)
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  return { specialty: data.specialty, city: data.current_city };
}
