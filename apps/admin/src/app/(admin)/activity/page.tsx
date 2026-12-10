import { listAdminActions } from "@dc/shared";
import { ActivityList } from "@/components/activity-list";
import { profileRoles } from "@/lib/profile-roles";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

/** The immutable admin action log (PRD §10.2), newest first. */
export default async function ActivityPage() {
  const supabase = await createClient();
  const items = await listAdminActions(supabase, { limit: 200 });
  const roles = await profileRoles(supabase, items);
  return (
    <section className="flex flex-col gap-5">
      <div>
        <h2 className="font-display text-xl font-bold text-on-surface">Activity log</h2>
        <p className="text-sm text-on-surface-variant">
          Every admin decision, with who made it and why. Entries can&apos;t be edited or deleted.
        </p>
      </div>
      <ActivityList items={items} roles={roles} />
    </section>
  );
}
