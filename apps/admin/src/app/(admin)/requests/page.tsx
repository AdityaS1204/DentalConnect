import { adminListRequests, type AdminRequestFilter } from "@dc/shared";
import Link from "next/link";
import { formatDateTime } from "@/components/format";
import { StatusBadge } from "@/components/status-badge";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const FILTERS: { value: AdminRequestFilter; label: string }[] = [
  { value: "live", label: "Live" },
  { value: "active", label: "Active" },
  { value: "completed", label: "Completed" },
  { value: "cancelled", label: "Cancelled / declined" },
  { value: "all", label: "All" },
];

/** PRD §10.3 live request monitoring. */
export default async function RequestsPage({ searchParams }: { searchParams: Promise<{ filter?: string }> }) {
  const { filter: param } = await searchParams;
  const filter = FILTERS.find((f) => f.value === param)?.value ?? "live";
  const supabase = await createClient();
  const rows = await adminListRequests(supabase, filter);

  return (
    <section className="flex flex-col gap-5">
      <h2 className="font-display text-xl font-bold text-on-surface">Consultation requests</h2>
      <nav className="flex flex-wrap gap-2" aria-label="Filter requests">
        {FILTERS.map((f) => (
          <Link
            key={f.value}
            href={`/requests?filter=${f.value}`}
            aria-current={f.value === filter ? "page" : undefined}
            className={`rounded-full px-4 py-1.5 text-sm font-semibold ${
              f.value === filter
                ? "bg-primary-soft text-on-primary-soft"
                : "border border-outline-variant text-on-surface-variant"
            }`}
          >
            {f.label}
          </Link>
        ))}
      </nav>

      {rows.length === 0 ? (
        <p className="rounded-lg border border-dashed border-outline-variant bg-surface-low p-6 text-center text-sm text-on-surface-variant">
          No requests here.
        </p>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-outline-variant/60 bg-surface-lowest">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-outline-variant/60 text-xs uppercase tracking-wide text-on-surface-variant">
              <tr>
                <th className="px-4 py-3 font-semibold">Case</th>
                <th className="px-4 py-3 font-semibold">Clinic</th>
                <th className="px-4 py-3 font-semibold">Type</th>
                <th className="px-4 py-3 font-semibold">Specialist</th>
                <th className="px-4 py-3 font-semibold">Published</th>
                <th className="px-4 py-3 font-semibold">Status</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant/40">
              {rows.map((r) => (
                <tr key={r.id} className="hover:bg-surface-low">
                  <td className="px-4 py-3">
                    <span className="block font-semibold text-on-surface">{r.treatment}</span>
                    <span className="block text-on-surface-variant">
                      {r.specialty} · {r.mode === "onsite" ? "On-site" : "Online"}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-on-surface-variant">
                    <span className="block text-on-surface">{r.clinic_name ?? "—"}</span>
                    <span className="block">{r.clinic_city ?? ""}</span>
                  </td>
                  <td className="px-4 py-3 text-on-surface-variant">{r.is_open ? "Open" : "Direct"}</td>
                  <td className="px-4 py-3 text-on-surface-variant">
                    {r.consultant_name ?? (r.is_open ? `${r.interested_count} interested` : "—")}
                  </td>
                  <td className="px-4 py-3 text-on-surface-variant">{formatDateTime(r.created_at)}</td>
                  <td className="px-4 py-3">
                    <StatusBadge
                      status={r.status}
                      label={r.admin_closed_at ? "Closed by admin" : undefined}
                    />
                  </td>
                  <td className="px-4 py-3 text-right">
                    <Link href={`/requests/${r.id}`} className="font-semibold text-primary hover:underline">
                      View
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
