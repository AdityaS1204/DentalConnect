import type { AdminAccountItem, UserRole } from "@dc/shared";
import Link from "next/link";
import { formatDate } from "./format";
import { pillButton } from "./page-ui";
import { QuickApprove } from "./quick-approve";
import { StatusBadge } from "./status-badge";

function Avatar({ name, url }: { name: string; url: string | null }) {
  if (url) {
    // Supabase public-bucket URL; plain <img> avoids configuring next/image remote hosts.
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={url} alt="" className="size-10 shrink-0 rounded-full object-cover" />;
  }
  const initials = name
    .replace(/^dr\.?\s+/i, "")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join("");
  return (
    <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary-soft text-xs font-semibold text-on-primary-soft">
      {initials || "?"}
    </span>
  );
}

const TH = "px-4 py-3 text-xs leading-4 font-semibold tracking-[0.2px] text-on-surface-variant";

/** Verification table (Stitch "Admin Web Panel"): applicant, qualifications, reg. no, status, actions. */
export function AccountsTable({ role, items }: { role: UserRole; items: AdminAccountItem[] }) {
  const isClinic = role === "clinic";
  return (
    <div className="overflow-x-auto rounded-lg border border-outline-variant/60 bg-surface-lowest">
      <table className="w-full border-collapse text-left">
        <thead>
          <tr className="border-b border-outline-variant/60 bg-surface-low">
            <th className={TH}>{isClinic ? "Clinic" : "Applicant"}</th>
            <th className={TH}>{isClinic ? "Owner Dentist" : "Qualifications"}</th>
            <th className={TH}>{isClinic ? "Registration ID" : "Council Reg No."}</th>
            <th className={TH}>Documents</th>
            <th className={TH}>Status</th>
            <th className={`${TH} text-right`}>Actions</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-outline-variant/40">
          {items.map((i) => {
            const name = isClinic ? i.primaryLabel : i.fullName;
            const sub = [i.secondaryLabel, formatDate(i.createdAt)].filter(Boolean).join(" · ");
            const qualifications = isClinic
              ? i.detailLabel || i.fullName
              : [i.detailLabel, i.primaryLabel && `(${i.primaryLabel})`].filter(Boolean).join(" ");
            const docsComplete = i.docsUploaded >= i.docsRequired;
            const href = `/${role}/${i.id}`;
            return (
              <tr key={i.id} className="hover:bg-surface-low/60">
                <td className="px-4 py-3">
                  <Link href={href} className="flex items-center gap-3">
                    <Avatar name={name} url={i.avatarUrl} />
                    <span className="flex min-w-0 flex-col">
                      <span className="text-sm leading-5 font-semibold text-on-surface">{name}</span>
                      <span className="text-xs leading-4 text-on-surface-variant">{sub}</span>
                    </span>
                  </Link>
                </td>
                <td className="px-4 py-3 text-sm text-on-surface">{qualifications || "—"}</td>
                <td className="px-4 py-3 font-mono text-xs font-medium text-on-surface-variant tabular-nums">
                  {i.regNo || "—"}
                </td>
                <td className="px-4 py-3 text-xs text-on-surface-variant tabular-nums">
                  <span className={docsComplete ? "text-success" : undefined}>
                    {i.docsUploaded}/{i.docsRequired} uploaded
                  </span>
                </td>
                <td className="px-4 py-3">
                  <StatusBadge status={i.status} />
                </td>
                <td className="px-4 py-3 text-right">
                  <div className="inline-flex items-center gap-2">
                    {i.status === "pending" ? (
                      <>
                        <Link href={href} className={pillButton.outline}>
                          View Docs
                        </Link>
                        {docsComplete && <QuickApprove profileId={i.id} name={name} />}
                      </>
                    ) : i.status === "rejected" ? (
                      <Link href={href} className={pillButton.outline}>
                        Request Docs
                      </Link>
                    ) : (
                      <Link href={href} className={pillButton.outline}>
                        View Application
                      </Link>
                    )}
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
