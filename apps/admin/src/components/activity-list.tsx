import type { AdminActionRow } from "@dc/shared";
import Link from "next/link";
import { ACTION_LABEL, formatDateTime } from "./format";

function targetHref(a: AdminActionRow, roles: Map<string, string>): string | null {
  if (a.target_type === "consultation") return `/requests/${a.target_id}`;
  const role = roles.get(a.target_id);
  return role ? `/${role}/${a.target_id}` : null;
}

/** Admin action log entries, newest first. `roles` maps profile ids to their role for links. */
export function ActivityList({
  items,
  roles = new Map(),
  showTarget = true,
}: {
  items: AdminActionRow[];
  roles?: Map<string, string>;
  showTarget?: boolean;
}) {
  if (items.length === 0) {
    return (
      <p className="rounded-lg border border-dashed border-outline-variant bg-surface-low p-6 text-center text-sm text-on-surface-variant">
        No admin actions yet.
      </p>
    );
  }
  return (
    <ol className="flex flex-col divide-y divide-outline-variant/40 rounded-lg border border-outline-variant/60 bg-surface-lowest">
      {items.map((a) => {
        const href = showTarget ? targetHref(a, roles) : null;
        return (
          <li
            key={a.id}
            className="flex flex-col gap-1 px-4 py-3 sm:flex-row sm:items-start sm:justify-between sm:gap-4"
          >
            <div className="min-w-0">
              <p className="text-sm text-on-surface">
                <span className="font-semibold">{ACTION_LABEL[a.action] ?? a.action}</span>
                {showTarget ? (
                  <>
                    {" · "}
                    {href ? (
                      <Link href={href} className="font-semibold text-primary hover:underline">
                        {a.target_name ?? "Unknown"}
                      </Link>
                    ) : (
                      (a.target_name ?? "Unknown")
                    )}
                  </>
                ) : null}
                {a.from_status && a.to_status ? (
                  <span className="text-on-surface-variant">
                    {" "}
                    ({a.from_status} → {a.to_status})
                  </span>
                ) : null}
              </p>
              {a.note ? <p className="text-sm text-on-surface-variant">“{a.note}”</p> : null}
            </div>
            <p className="shrink-0 text-xs text-on-surface-variant">
              {a.admin_email ?? "admin"} · {formatDateTime(a.created_at)}
            </p>
          </li>
        );
      })}
    </ol>
  );
}
