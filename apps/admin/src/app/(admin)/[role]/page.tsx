import { listAdminAccounts, type UserRole, type VerificationStatus } from "@dc/shared";
import Link from "next/link";
import { notFound } from "next/navigation";
import { formatDate } from "@/components/format";
import { StatusBadge } from "@/components/status-badge";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const STATUSES: { value: VerificationStatus | "all"; label: string }[] = [
  { value: "pending", label: "Pending" },
  { value: "verified", label: "Verified" },
  { value: "incomplete", label: "Incomplete" },
  { value: "rejected", label: "Rejected" },
  { value: "suspended", label: "Suspended" },
  { value: "all", label: "All" },
];

/** PRD §10.2 verification management table for one role. */
export default async function AccountsPage({
  params,
  searchParams,
}: {
  params: Promise<{ role: string }>;
  searchParams: Promise<{ status?: string; q?: string }>;
}) {
  const { role: roleParam } = await params;
  if (roleParam !== "clinic" && roleParam !== "consultant") notFound();
  const role: UserRole = roleParam;
  const { status: statusParam, q } = await searchParams;
  const status = STATUSES.find((s) => s.value === statusParam)?.value ?? "pending";
  const isClinic = role === "clinic";

  const supabase = await createClient();
  const items = await listAdminAccounts(supabase, role, { status, query: q });
  const hrefFor = (s: string) => `/${role}?status=${s}${q ? `&q=${encodeURIComponent(q)}` : ""}`;

  return (
    <section className="flex flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h2 className="font-display text-xl font-bold text-on-surface">
          {isClinic ? "Clinics" : "Specialists"}
        </h2>
        <form className="flex gap-2" action={`/${role}`}>
          <input type="hidden" name="status" value={status} />
          <input
            name="q"
            defaultValue={q ?? ""}
            placeholder={
              isClinic ? "Search name, clinic, city, reg. ID" : "Search name, specialty, city, DCI no."
            }
            className="w-72 rounded-full border border-outline-variant bg-surface-lowest px-4 py-2 text-sm outline-none focus:border-primary"
          />
          <button className="rounded-full bg-primary px-4 py-2 text-sm font-semibold text-on-primary">
            Search
          </button>
        </form>
      </div>

      <nav className="flex flex-wrap gap-2" aria-label="Filter by status">
        {STATUSES.map((s) => (
          <Link
            key={s.value}
            href={hrefFor(s.value)}
            aria-current={s.value === status ? "page" : undefined}
            className={`rounded-full px-4 py-1.5 text-sm font-semibold ${
              s.value === status
                ? "bg-primary-soft text-on-primary-soft"
                : "border border-outline-variant text-on-surface-variant"
            }`}
          >
            {s.label}
          </Link>
        ))}
      </nav>

      {items.length === 0 ? (
        <p className="rounded-lg border border-dashed border-outline-variant bg-surface-low p-6 text-center text-sm text-on-surface-variant">
          {q ? "No matches." : "Nothing here."}
        </p>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-outline-variant/60 bg-surface-lowest">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-outline-variant/60 text-xs uppercase tracking-wide text-on-surface-variant">
              <tr>
                <th className="px-4 py-3 font-semibold">Name</th>
                <th className="px-4 py-3 font-semibold">{isClinic ? "Owner dentist" : "Qualifications"}</th>
                <th className="px-4 py-3 font-semibold">Registered</th>
                <th className="px-4 py-3 font-semibold">{isClinic ? "City / Reg. ID" : "City / DCI no."}</th>
                <th className="px-4 py-3 font-semibold">Documents</th>
                <th className="px-4 py-3 font-semibold">Status</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant/40">
              {items.map((i) => (
                <tr key={i.id} className="hover:bg-surface-low">
                  <td className="px-4 py-3">
                    <span className="block font-semibold text-on-surface">
                      {isClinic ? i.primaryLabel : i.fullName}
                    </span>
                    <span className="block text-on-surface-variant">
                      {isClinic ? i.fullName : i.primaryLabel}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-on-surface-variant">{i.detailLabel || "—"}</td>
                  <td className="px-4 py-3 text-on-surface-variant">{formatDate(i.createdAt)}</td>
                  <td className="px-4 py-3 text-on-surface-variant">
                    <span className="block">{i.secondaryLabel || "—"}</span>
                    <span className="block">{i.regNo || "—"}</span>
                  </td>
                  <td className="px-4 py-3">
                    <StatusBadge
                      status={i.docsUploaded >= i.docsRequired ? "verified" : "incomplete"}
                      label={`${i.docsUploaded}/${i.docsRequired} uploaded`}
                    />
                  </td>
                  <td className="px-4 py-3">
                    <StatusBadge status={i.status} />
                  </td>
                  <td className="px-4 py-3 text-right">
                    <Link href={`/${role}/${i.id}`} className="font-semibold text-primary hover:underline">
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
