import { isCurrentUserAdmin } from "@dc/shared";
import type { User } from "@supabase/supabase-js";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { AdminNav } from "@/components/admin-nav";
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

  return (
    <div className="mx-auto flex min-h-screen w-full max-w-6xl flex-col">
      <header className="flex flex-col gap-3 border-b border-outline-variant/60 bg-surface-lowest px-5 py-4">
        <div className="flex items-center justify-between gap-4">
          <h1 className="font-display text-lg font-bold text-on-surface">Dental Connect · Admin</h1>
          <div className="flex items-center gap-3">
            <span className="hidden text-sm text-on-surface-variant sm:inline">{user.email}</span>
            <form action={signOutAction}>
              <button className="rounded-full border border-outline-variant px-4 py-1.5 text-sm font-semibold text-on-surface">
                Sign out
              </button>
            </form>
          </div>
        </div>
        <AdminNav />
      </header>
      <div className="flex-1 px-5 py-6">{children}</div>
    </div>
  );
}
