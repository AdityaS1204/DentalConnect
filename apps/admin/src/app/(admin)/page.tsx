import { listVerificationQueue, type UserRole } from "@dc/shared";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const TABS: { role: UserRole; label: string }[] = [
  { role: "consultant", label: "Consultants" },
  { role: "clinic", label: "Clinics" },
];

export default async function QueuePage({
  searchParams,
}: {
  searchParams: Promise<{ role?: string }>;
}) {
  const { role: roleParam } = await searchParams;
  const role: UserRole = roleParam === "clinic" ? "clinic" : "consultant";

  const supabase = await createClient();
  const items = await listVerificationQueue(supabase, role, "pending");

  return (
    <section className="flex flex-col gap-5">
      <nav className="flex gap-2">
        {TABS.map((tab) => {
          const active = tab.role === role;
          return (
            <Link
              key={tab.role}
              href={`/?role=${tab.role}`}
              className={`rounded-full px-4 py-2 text-sm font-semibold ${
                active
                  ? "bg-primary-soft text-on-primary-soft"
                  : "border border-outline-variant text-on-surface-variant"
              }`}
            >
              {tab.label}
            </Link>
          );
        })}
      </nav>

      <h2 className="font-display text-xl font-bold text-on-surface">
        Pending {role === "clinic" ? "clinics" : "specialists"}
      </h2>

      {items.length === 0 ? (
        <p className="rounded-lg border border-dashed border-outline-variant bg-surface-low p-6 text-center text-sm text-on-surface-variant">
          Nothing awaiting review.
        </p>
      ) : (
        <ul className="flex flex-col gap-3">
          {items.map((item) => (
            <li key={item.id}>
              <Link
                href={`/${role}/${item.id}`}
                className="flex items-center justify-between gap-3 rounded-lg border border-outline-variant/60 bg-surface-lowest p-4 hover:border-primary"
              >
                <span className="min-w-0">
                  <span className="block truncate font-semibold text-on-surface">
                    {item.fullName}
                  </span>
                  <span className="block truncate text-sm text-on-surface-variant">
                    {item.primaryLabel}
                    {item.secondaryLabel ? ` · ${item.secondaryLabel}` : ""}
                  </span>
                </span>
                <span className="shrink-0 rounded-full bg-warning-container px-3 py-1 text-xs font-semibold text-on-warning-container">
                  Pending
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
