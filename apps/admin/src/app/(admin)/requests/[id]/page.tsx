import { adminGetRequest, adminRequestReactions, listAdminActions } from "@dc/shared";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ActivityList } from "@/components/activity-list";
import { CloseRequestForm } from "@/components/close-request-form";
import { formatDateTime } from "@/components/format";
import { StatusBadge } from "@/components/status-badge";
import { createClient } from "@/lib/supabase/server";
import { DocLink } from "../../[role]/[id]/doc-link";

export const dynamic = "force-dynamic";

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex justify-between gap-4 border-b border-outline-variant/40 py-2 last:border-0">
      <dt className="text-sm text-on-surface-variant">{label}</dt>
      <dd className="text-right text-sm font-medium text-on-surface">{children}</dd>
    </div>
  );
}

/** One request: case, parties, reactions, attachments, history, and Close. */
export default async function RequestDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const [r, reactions, history] = await Promise.all([
    adminGetRequest(supabase, id),
    adminRequestReactions(supabase, id),
    listAdminActions(supabase, { targetId: id }),
  ]);
  if (!r) notFound();
  const closable = r.status === "pending" || r.status === "accepted";
  const attachments = [
    ...r.photo_keys.map((key, i) => ({ key, label: `Clinical photo ${i + 1}` })),
    ...r.xray_keys.map((key, i) => ({ key, label: `X-ray ${i + 1}` })),
  ];

  return (
    <section className="flex max-w-3xl flex-col gap-6">
      <Link href="/requests" className="text-sm font-semibold text-primary">
        ← Back to requests
      </Link>

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-bold text-on-surface">{r.treatment}</h2>
          <p className="text-sm text-on-surface-variant">
            {r.is_open ? "Open request" : "Direct request"} · {r.specialty} · published{" "}
            {formatDateTime(r.created_at)}
          </p>
        </div>
        <StatusBadge status={r.status} label={r.admin_closed_at ? "Closed by admin" : undefined} />
      </div>

      {r.admin_closed_at ? (
        <p className="rounded-lg bg-surface-container px-4 py-3 text-sm text-on-surface">
          <span className="font-semibold">Closed by admin {formatDateTime(r.admin_closed_at)}:</span>{" "}
          {r.admin_close_note}
        </p>
      ) : null}

      <dl className="rounded-lg border border-outline-variant/60 bg-surface-lowest px-4 py-2">
        <Field label="Clinic">
          <Link href={`/clinic/${r.clinic_id}`} className="text-primary hover:underline">
            {r.clinic_name ?? "Clinic"}
          </Link>
          {r.clinic_city ? `, ${r.clinic_city}` : ""}
        </Field>
        <Field label="Specialist">
          {r.consultant_id ? (
            <Link href={`/consultant/${r.consultant_id}`} className="text-primary hover:underline">
              {r.consultant_name ?? "Specialist"}
            </Link>
          ) : (
            "Not assigned"
          )}
        </Field>
        <Field label="Mode">{r.mode === "onsite" ? "On-site visit" : "Online"}</Field>
        <Field label="Preferred time">{formatDateTime(r.preferred_at)}</Field>
        <Field label="Address">{r.clinic_address}</Field>
        <Field label="Responded">{formatDateTime(r.responded_at)}</Field>
      </dl>

      <div className="flex flex-col gap-2">
        <h3 className="font-display text-lg font-bold text-on-surface">Case description</h3>
        <p className="whitespace-pre-wrap rounded-lg border border-outline-variant/60 bg-surface-lowest p-4 text-sm text-on-surface">
          {r.description}
        </p>
      </div>

      <div className="flex flex-col gap-3">
        <h3 className="font-display text-lg font-bold text-on-surface">Attachments</h3>
        {attachments.length === 0 ? (
          <p className="text-sm text-on-surface-variant">None.</p>
        ) : (
          attachments.map((a) => <DocLink key={a.key} docKey={a.key} label={a.label} />)
        )}
      </div>

      {r.is_open ? (
        <div className="flex flex-col gap-3">
          <h3 className="font-display text-lg font-bold text-on-surface">Specialist reactions</h3>
          {reactions.length === 0 ? (
            <p className="text-sm text-on-surface-variant">No one has reacted yet.</p>
          ) : (
            <ul className="flex flex-col divide-y divide-outline-variant/40 rounded-lg border border-outline-variant/60 bg-surface-lowest">
              {reactions.map((x) => (
                <li key={x.consultant_id} className="flex items-center justify-between gap-3 px-4 py-3">
                  <span className="min-w-0">
                    <Link
                      href={`/consultant/${x.consultant_id}`}
                      className="block truncate font-semibold text-primary hover:underline"
                    >
                      {x.full_name}
                    </Link>
                    <span className="block text-sm text-on-surface-variant">
                      {[x.specialty, x.city].filter(Boolean).join(" · ")} · {formatDateTime(x.updated_at)}
                    </span>
                  </span>
                  <StatusBadge status={x.status} />
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : null}

      {closable ? (
        <div className="flex flex-col gap-3">
          <h3 className="font-display text-lg font-bold text-on-surface">Moderation</h3>
          <CloseRequestForm requestId={r.id} />
        </div>
      ) : null}

      <div className="flex flex-col gap-3">
        <h3 className="font-display text-lg font-bold text-on-surface">Admin history</h3>
        <ActivityList items={history} showTarget={false} />
      </div>
    </section>
  );
}
