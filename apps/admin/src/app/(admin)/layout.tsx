import { getAdminStats, isCurrentUserAdmin } from "@dc/shared";
import type { User } from "@supabase/supabase-js";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { AdminNav } from "@/components/admin-nav";
import { Icon } from "@/components/icons";
import { ThemeToggle } from "@/components/theme-toggle";
import { createClient } from "@/lib/supabase/server";
import { signOutAction } from "./actions";

export const dynamic = "force-dynamic";

export default async function AdminLayout({ children }: { children: ReactNode }) {
  const supabase = await createClient();

  // Treat any missing session / auth error as unauthenticated. redirect() is
  // kept OUTSIDE the try so its NEXT_REDIRECT control-flow isn't swallowed.
  let user: User | null = null;
  try {
    const { data } = await supabase.auth.getUser();
    user = data.user ?? null;
  } catch {
    user = null;
  }
  if (!user) redirect("/login");

  let admin = false;
  try {
    admin = await isCurrentUserAdmin(supabase);
  } catch {
    admin = false;
  }
  if (!admin) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center gap-4 px-6 text-center">
        <h1 className="font-display text-xl font-bold text-on-surface">Not authorized</h1>
        <p className="text-sm text-on-surface-variant">{user.email} is not an admin account.</p>
        <form action={signOutAction}>
          <button className="rounded-full border border-outline-variant px-5 py-2.5 text-sm font-semibold text-on-surface">
            Sign out
          </button>
        </form>
      </main>
    );
  }

  // Pending counts for the sidebar badges; the panel still renders if this fails.
  let pending = { clinics: 0, consultants: 0 };
  try {
    const stats = await getAdminStats(supabase);
    pending = { clinics: stats.clinics_pending, consultants: stats.consultants_pending };
  } catch {
    // badges just stay hidden
  }
  const initials = (user.email ?? "A").slice(0, 2).toUpperCase();

  return (
    <div className="flex min-h-screen flex-col bg-surface md:flex-row">
      <aside className="flex shrink-0 flex-col gap-4 border-b border-outline-variant/60 bg-surface-lowest p-4 md:sticky md:top-0 md:h-screen md:w-64 md:justify-between md:border-r md:border-b-0">
        <div className="flex flex-col gap-6">
          <div className="flex items-center gap-2 px-2">
            <div className="flex size-9 items-center justify-center rounded-md bg-primary text-xl text-on-primary">
              <Icon name="tooth" fill="currentColor" strokeWidth={0} />
            </div>
            <div className="flex flex-col">
              <span className="font-display text-base leading-[22px] font-semibold text-on-surface">
                Dental Connect
              </span>
              <span className="text-[11px] leading-[14px] font-semibold tracking-[0.3px] text-primary">
                Super Admin
              </span>
            </div>
          </div>
          <AdminNav pending={pending} />
        </div>

        <div className="flex flex-col gap-3">
          <div className="px-2">
            <ThemeToggle />
          </div>
          <div className="flex items-center gap-2 border-t border-outline-variant/40 px-2 pt-3">
            <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary text-[11px] font-semibold text-on-primary">
              {initials}
            </div>
            <div className="flex min-w-0 flex-1 flex-col">
              <span className="text-sm leading-5 font-semibold text-on-surface">Admin Console</span>
              <span className="truncate text-xs leading-4 text-on-surface-variant" title={user.email}>
                {user.email}
              </span>
            </div>
            <form action={signOutAction}>
              <button
                aria-label="Sign out"
                title="Sign out"
                className="flex size-8 items-center justify-center rounded-full text-lg text-on-surface-variant hover:bg-surface-low"
              >
                <Icon name="logout" />
              </button>
            </form>
          </div>
        </div>
      </aside>
      <main className="flex min-w-0 flex-1 flex-col gap-6 p-6">{children}</main>
    </div>
  );
}
