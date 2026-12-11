import { getAdminStats, listAdminAccounts, listAdminActions, type UserRole } from "@dc/shared";
import Link from "next/link";
import { AccountsTable } from "@/components/accounts-table";
import { ActivityList } from "@/components/activity-list";
import { EmptyState, KpiCard, PageHeader, Segmented } from "@/components/page-ui";
import { createClient } from "@/lib/supabase/server";
import { profileRoles } from "@/lib/profile-roles";

export const dynamic = "force-dynamic";

const QUEUE_LIMIT = 10;

/**
 * PRD §10.1 dashboard, laid out per the Stitch "Admin Web Panel": KPI row,
 * pending verification queue (Consultants / Clinics toggle), platform counts
 * and the latest admin actions.
 */
export default async function DashboardPage({ searchParams }: { searchParams: Promise<{ queue?: string }> }) {
  const { queue } = await searchParams;
  const role: UserRole = queue === "clinic" ? "clinic" : "consultant";

  const supabase = await createClient();
  const [stats, pendingAccounts, recent] = await Promise.all([
    getAdminStats(supabase),
    listAdminAccounts(supabase, role, { status: "pending" }),
    listAdminActions(supabase, { limit: 8 }),
  ]);
  const roles = await profileRoles(supabase, recent);
  const pendingTotal = stats.clinics_pending + stats.consultants_pending;
  const shown = pendingAccounts.slice(0, QUEUE_LIMIT);

  return (
    <>
      <PageHeader
        title="Verification Queue"
        description="Review clinic registrations and specialist DCI credentials stored in private R2 buckets."
      >
        <Segmented
          label="Queue"
          value={role}
          options={[
            { value: "consultant", label: `Consultants · ${stats.consultants_pending}`, href: "/?queue=consultant" },
            { value: "clinic", label: `Clinics · ${stats.clinics_pending}`, href: "/?queue=clinic" },
          ]}
        />
      </PageHeader>

      <section className="grid grid-cols-2 items-stretch gap-4 lg:grid-cols-4">
        <KpiCard label="Verified Clinics" value={stats.clinics_verified} href="/clinic?status=verified" />
        <KpiCard
          label="Verified Specialists"
          value={stats.consultants_verified}
          href="/consultant?status=verified"
        />
        <KpiCard label="Pending Reviews" value={pendingTotal} href={`/${role}?status=pending`} highlight />
        <KpiCard label="Open Live Requests" value={stats.requests_live} href="/requests?filter=live" />
      </section>

      <section className="flex flex-col gap-3">
        {shown.length === 0 ? (
          <EmptyState>
            No {role === "clinic" ? "clinics" : "specialists"} waiting for review.
          </EmptyState>
        ) : (
          <AccountsTable role={role} items={shown} />
        )}
        {pendingAccounts.length > QUEUE_LIMIT && (
          <Link href={`/${role}?status=pending`} className="self-end text-sm font-semibold text-primary">
            View all {pendingAccounts.length} pending
          </Link>
        )}
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="font-display text-xl leading-[26px] font-semibold tracking-[-0.15px] text-on-surface">
          Platform
        </h2>
        <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-5">
          <KpiCard compact label="Clinics Registered" value={stats.clinics_total} href="/clinic?status=all" />
          <KpiCard
            compact
            label="Specialists Registered"
            value={stats.consultants_total}
            href="/consultant?status=all"
          />
          <KpiCard compact label="Active Requests" value={stats.requests_active} href="/requests?filter=active" />
          <KpiCard
            compact
            label="Completed Consultations"
            value={stats.requests_completed}
            href="/requests?filter=completed"
          />
          <KpiCard compact label="Suspended Accounts" value={stats.suspended} />
        </div>
      </section>

      <section className="flex flex-col gap-3">
        <div className="flex items-baseline justify-between">
          <h2 className="font-display text-xl leading-[26px] font-semibold tracking-[-0.15px] text-on-surface">
            Recent Admin Activity
          </h2>
          <Link href="/activity" className="text-sm font-semibold text-primary">
            View all
          </Link>
        </div>
        <ActivityList items={recent} roles={roles} />
      </section>
    </>
  );
}
