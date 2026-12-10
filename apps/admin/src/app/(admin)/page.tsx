import { getAdminStats, listAdminActions } from "@dc/shared";
import Link from "next/link";
import { ActivityList } from "@/components/activity-list";
import { createClient } from "@/lib/supabase/server";
import { profileRoles } from "@/lib/profile-roles";

export const dynamic = "force-dynamic";

function Stat({
  label,
  value,
  href,
  highlight,
}: {
  label: string;
  value: number;
  href?: string;
  highlight?: boolean;
}) {
  const body = (
    <>
      <span className="text-sm text-on-surface-variant">{label}</span>
      <span
        className={`font-display text-3xl font-bold ${highlight && value > 0 ? "text-warning" : "text-on-surface"}`}
      >
        {value}
      </span>
    </>
  );
  const cls = "flex flex-col gap-1 rounded-lg border border-outline-variant/60 bg-surface-lowest p-4";
  return href ? (
    <Link href={href} className={`${cls} hover:border-primary`}>
      {body}
    </Link>
  ) : (
    <div className={cls}>{body}</div>
  );
}

/** PRD §10.1 dashboard: platform counts + latest admin actions. */
export default async function DashboardPage() {
  const supabase = await createClient();
  const [stats, recent] = await Promise.all([
    getAdminStats(supabase),
    listAdminActions(supabase, { limit: 8 }),
  ]);
  const roles = await profileRoles(supabase, recent);

  return (
    <section className="flex flex-col gap-8">
      <div className="flex flex-col gap-3">
        <h2 className="font-display text-xl font-bold text-on-surface">Needs review</h2>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <Stat
            label="Pending clinics"
            value={stats.clinics_pending}
            href="/clinic?status=pending"
            highlight
          />
          <Stat
            label="Pending specialists"
            value={stats.consultants_pending}
            href="/consultant?status=pending"
            highlight
          />
          <Stat label="Suspended accounts" value={stats.suspended} />
          <Stat label="Live requests" value={stats.requests_live} href="/requests?filter=live" />
        </div>
      </div>

      <div className="flex flex-col gap-3">
        <h2 className="font-display text-xl font-bold text-on-surface">Platform</h2>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
          <Stat label="Clinics registered" value={stats.clinics_total} href="/clinic?status=all" />
          <Stat label="Verified clinics" value={stats.clinics_verified} href="/clinic?status=verified" />
          <Stat label="Active requests" value={stats.requests_active} href="/requests?filter=active" />
          <Stat
            label="Specialists registered"
            value={stats.consultants_total}
            href="/consultant?status=all"
          />
          <Stat
            label="Verified specialists"
            value={stats.consultants_verified}
            href="/consultant?status=verified"
          />
          <Stat
            label="Completed consultations"
            value={stats.requests_completed}
            href="/requests?filter=completed"
          />
        </div>
      </div>

      <div className="flex flex-col gap-3">
        <div className="flex items-baseline justify-between">
          <h2 className="font-display text-xl font-bold text-on-surface">Recent admin activity</h2>
          <Link href="/activity" className="text-sm font-semibold text-primary">
            View all
          </Link>
        </div>
        <ActivityList items={recent} roles={roles} />
      </div>
    </section>
  );
}
