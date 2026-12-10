import type { AdminActionRow, DentalConnectClient } from "@dc/shared";

/** Role of each profile named in these log entries, so entries can link to the account page. */
export async function profileRoles(
  client: DentalConnectClient,
  items: AdminActionRow[],
): Promise<Map<string, string>> {
  const ids = [...new Set(items.filter((a) => a.target_type === "profile").map((a) => a.target_id))];
  if (ids.length === 0) return new Map();
  const { data } = await client.from("profiles").select("id, role").in("id", ids);
  return new Map((data ?? []).map((p) => [p.id, p.role]));
}
