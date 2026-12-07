"use client";

import Link from "next/link";

export default function AdminError({ reset }: { reset: () => void }) {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-4 px-6 text-center">
      <h1 className="font-display text-xl font-bold text-on-surface">
        Something went wrong
      </h1>
      <p className="max-w-md text-sm text-on-surface-variant">
        The admin panel couldn&apos;t load this page. Try again, or sign in from
        the login page.
      </p>
      <div className="flex items-center gap-3">
        <button
          onClick={reset}
          className="rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-on-primary"
        >
          Try again
        </button>
        <Link
          href="/login"
          className="rounded-full border border-outline-variant px-5 py-2.5 text-sm font-semibold text-on-surface"
        >
          Go to login
        </Link>
      </div>
    </main>
  );
}
