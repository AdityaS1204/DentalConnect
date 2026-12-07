import { getVerificationDetail, type UserRole } from "@dc/shared";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { approveAction, rejectAction } from "../../actions";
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

export default async function DetailPage({
  params,
}: {
  params: Promise<{ role: string; id: string }>;
}) {
  const { role: roleParam, id } = await params;
  const role: UserRole = roleParam === "clinic" ? "clinic" : "consultant";

  const supabase = await createClient();
  const { profile, clinic, consultant } = await getVerificationDetail(supabase, role, id);

  const docs: { key: string | null; label: string }[] =
    role === "clinic"
      ? [{ key: clinic?.certificate_key ?? null, label: "View registration certificate" }]
      : [
          { key: consultant?.dci_doc_key ?? null, label: "View DCI registration" },
          { key: consultant?.mds_doc_key ?? null, label: "View MDS degree" },
        ];

  return (
    <section className="flex flex-col gap-6">
      <Link href={`/?role=${role}`} className="text-sm font-semibold text-primary">
        ← Back to queue
      </Link>

      <div>
        <h2 className="font-display text-2xl font-bold text-on-surface">{profile.full_name}</h2>
        <p className="text-sm text-on-surface-variant">
          {role === "clinic" ? "Clinic" : "Specialist"} · status: {profile.status}
        </p>
      </div>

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

      <div className="flex gap-3">
        <form action={approveAction} className="flex-1">
          <input type="hidden" name="profileId" value={id} />
          <button className="w-full rounded-full bg-primary px-5 py-3 font-semibold text-on-primary">
            Approve
          </button>
        </form>
        <form action={rejectAction} className="flex-1">
          <input type="hidden" name="profileId" value={id} />
          <button className="w-full rounded-full border border-error px-5 py-3 font-semibold text-error">
            Reject
          </button>
        </form>
      </div>
    </section>
  );
}
