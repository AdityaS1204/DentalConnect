import { listAdminAccounts, type UserRole, type VerificationStatus } from "@dc/shared";
import { notFound } from "next/navigation";
import { AccountsTable } from "@/components/accounts-table";
import { EmptyState, PageHeader, Segmented } from "@/components/page-ui";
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
    <>
      <PageHeader
        title={isClinic ? "Clinics" : "Specialists"}
        description={
          isClinic
            ? "Clinic registrations and their establishment certificates."
            : "Specialist applications, qualifications and DCI credentials."
        }
      >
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
          <button className="rounded-full bg-primary px-4 py-2 text-sm font-semibold text-on-primary hover:bg-primary-container">
            Search
          </button>
        </form>
      </PageHeader>

      <Segmented
        label="Filter by status"
        value={status}
        options={STATUSES.map((s) => ({ value: s.value, label: s.label, href: hrefFor(s.value) }))}
      />

      {items.length === 0 ? (
        <EmptyState>{q ? "No matches." : "Nothing here."}</EmptyState>
      ) : (
        <AccountsTable role={role} items={items} />
      )}
    </>
  );
}
