const DATE_TIME = new Intl.DateTimeFormat("en-IN", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Asia/Kolkata",
});
const DATE = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeZone: "Asia/Kolkata" });

/** "11 Dec 2026, 3:05 pm" in India time (the platform's market). */
export function formatDateTime(iso: string | null | undefined): string {
  return iso ? DATE_TIME.format(new Date(iso)) : "—";
}

/** "11 Dec 2026". */
export function formatDate(iso: string | null | undefined): string {
  return iso ? DATE.format(new Date(iso)) : "—";
}

export const ACTION_LABEL: Record<string, string> = {
  approve: "Approved",
  reject: "Rejected",
  request_documents: "Requested documents",
  suspend: "Suspended",
  reinstate: "Reinstated",
  close_request: "Closed request",
};
