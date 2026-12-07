import { isCurrentUserAdmin } from "@dc/shared";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { createClient } from "@/lib/supabase/server";
import { signOutAction } from "./actions";

export const dynamic = "force-dynamic";

export default async function AdminLayout({ children }: { children: ReactNode }) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const admin = await isCurrentUserAdmin(supabase);
  if (!admin) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center gap-4 px-6 text-center">
        <h1 className="font-display text-xl font-bold text-on-surface">Not authorized</h1>
        <p className="text-sm text-on-surface-variant">
          {user.email} is not an admin account.
        </p>
        <form action={signOutAction}>
          <button className="rounded-full border border-outline-variant px-5 py-2.5 text-sm font-semibold text-on-surface">
            Sign out
          </button>
        </form>
      </main>
    );
  }

  return (
    <div className="mx-auto flex min-h-screen w-full max-w-3xl flex-col">
      <header className="flex items-center justify-between border-b border-outline-variant/60 bg-surface-lowest px-5 py-4">
        <h1 className="font-display text-lg font-bold text-on-surface">Admin Panel</h1>
        <form action={signOutAction}>
          <button className="rounded-full border border-outline-variant px-4 py-1.5 text-sm font-semibold text-on-surface">
            Sign out
          </button>
        </form>
      </header>
      <div className="flex-1 px-5 py-6">{children}</div>
    </div>
  );
}
