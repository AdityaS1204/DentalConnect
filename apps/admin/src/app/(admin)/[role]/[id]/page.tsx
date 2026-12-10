import { getVerificationDetail, listAdminActions, type UserRole } from "@dc/shared";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AccountActions } from "@/components/account-actions";
import { ActivityList } from "@/components/activity-list";
import { formatDateTime } from "@/components/format";
import { StatusBadge } from "@/components/status-badge";
import { createClient } from "@/lib/supabase/server";
import { DocLink } from "./doc-link";

export const dynamic = "force-dynamic";

function Field({ label, value }: { label: string; value: string | number | null | undefined }) {
  return (
    <div className="flex justify-between gap-4 border-b border-outline-variant/40 py-2 last:border-0">
      <dt className="text-sm text-on-surface-variant">{label}</dt>
      <dd className="text-right text-sm font-medium text-on-surface">
        {value === null || value === undefined || value === "" ? "—" : String(value)}
      </dd>
    </div>
  );
}

export default async function DetailPage({ params }: { params: Promise<{ role: string; id: string }> }) {
  const { role: roleParam, id } = await params;
  if (roleParam !== "clinic" && roleParam !== "consultant") notFound();
  const role: UserRole = roleParam;

  const supabase = await createClient();
  const [{ profile, clinic, consultant }, history] = await Promise.all([
    getVerificationDetail(supabase, role, id),
    listAdminActions(supabase, { targetId: id }),
  ]);
  if (profile.role !== role) notFound();
  const name = role === "clinic" ? (clinic?.clinic_name ?? profile.full_name) : profile.full_name;

  const docs: { key: string | null; label: string }[] =
    role === "clinic"
      ? [{ key: clinic?.certificate_key ?? null, label: "View registration certificate" }]
      : [
          { key: consultant?.dci_doc_key ?? null, label: "View DCI registration" },
          { key: consultant?.mds_doc_key ?? null, label: "View MDS degree" },
        ];

  return (
    <section className="flex max-w-3xl flex-col gap-6">
      <Link href={`/${role}?status=${profile.status}`} className="text-sm font-semibold text-primary">
        ← Back to {role === "clinic" ? "clinics" : "specialists"}
      </Link>

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-bold text-on-surface">{name}</h2>
          <p className="text-sm text-on-surface-variant">
            {role === "clinic" ? `Clinic · ${profile.full_name}` : "Specialist"} · registered{" "}
            {formatDateTime(profile.created_at)}
          </p>
        </div>
        <StatusBadge status={profile.status} />
      </div>

      {profile.review_note ? (
        <p className="rounded-lg bg-surface-container px-4 py-3 text-sm text-on-surface">
          <span className="font-semibold">Note shown to the user:</span> {profile.review_note}
        </p>
      ) : null}

      <dl className="rounded-lg border border-outline-variant/60 bg-surface-lowest px-4 py-2">
        <Field label="Mobile" value={profile.mobile} />
        {role === "clinic" && clinic ? (
          <>
            <Field label="Clinic name" value={clinic.clinic_name} />
            <Field label="Owner dentist" value={clinic.owner_dentist_name} />
            <Field label="Address" value={clinic.address} />
            <Field label="City / State" value={`${clinic.city}, ${clinic.state}`} />
            <Field label="PIN" value={clinic.pin} />
            <Field label="Chairs" value={clinic.num_chairs} />
            <Field label="Equipment" value={clinic.equipment?.join(", ")} />
            <Field label="Registration ID" value={clinic.registration_id} />
          </>
        ) : null}
        {role === "consultant" && consultant ? (
          <>
            <Field label="Specialty" value={consultant.specialty} />
            <Field label="Qualifications" value={consultant.qualifications} />
            <Field label="Experience (yrs)" value={consultant.experience_years} />
            <Field label="Modes" value={consultant.consultation_modes?.join(", ")} />
            <Field label="Travel radius (km)" value={consultant.travel_radius_km} />
            <Field label="Base city" value={consultant.current_city} />
            <Field label="DCI reg. no." value={consultant.dci_registration_no} />
          </>
        ) : null}
      </dl>

      <div className="flex flex-col gap-3">
        <h3 className="font-display text-lg font-bold text-on-surface">Documents</h3>
        {docs.map((doc, i) =>
          doc.key ? (
            <DocLink key={i} docKey={doc.key} label={doc.label} />
          ) : (
            <p key={i} className="text-sm text-on-surface-variant">
              {doc.label.replace("View ", "")}: not uploaded
            </p>
          ),
        )}
      </div>

      <div className="flex flex-col gap-3">
        <h3 className="font-display text-lg font-bold text-on-surface">Actions</h3>
        <AccountActions profileId={id} status={profile.status} name={name} />
      </div>

      <div className="flex flex-col gap-3">
        <h3 className="font-display text-lg font-bold text-on-surface">History</h3>
        <ActivityList items={history} showTarget={false} />
      </div>
    </section>
  );
}
