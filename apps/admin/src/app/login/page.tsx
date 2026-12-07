"use client";

import { loginSchema } from "@dc/shared";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const parsed = loginSchema.safeParse({ email, password });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Enter a valid email and password.");
      return;
    }
    setSubmitting(true);
    const supabase = createClient();
    const { error: signInError } = await supabase.auth.signInWithPassword(parsed.data);
    if (signInError) {
      setError(signInError.message);
      setSubmitting(false);
      return;
    }
    router.replace("/");
    router.refresh();
  };

  return (
    <main className="flex min-h-screen items-center justify-center px-5">
      <form
        onSubmit={onSubmit}
        className="w-full max-w-sm rounded-xl border border-outline-variant/60 bg-surface-lowest p-6"
      >
        <h1 className="font-display text-2xl font-bold text-on-surface">Admin sign in</h1>
        <p className="mt-1 text-sm text-on-surface-variant">
          Dental Connect verification panel.
        </p>

        {error ? (
          <p className="mt-4 rounded-md bg-error-container px-3 py-2 text-sm text-on-error-container">
            {error}
          </p>
        ) : null}

        <label className="mt-5 block text-sm font-semibold text-on-surface">
          Email
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete="email"
            className="mt-1 w-full rounded-md border border-outline-variant bg-surface-lowest px-4 py-2.5 text-on-surface outline-none focus:border-primary"
            placeholder="admin@example.in"
          />
        </label>

        <label className="mt-4 block text-sm font-semibold text-on-surface">
          Password
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="current-password"
            className="mt-1 w-full rounded-md border border-outline-variant bg-surface-lowest px-4 py-2.5 text-on-surface outline-none focus:border-primary"
            placeholder="Your password"
          />
        </label>

        <button
          type="submit"
          disabled={submitting}
          className="mt-6 w-full rounded-full bg-primary px-5 py-3 font-semibold text-on-primary disabled:opacity-50"
        >
          {submitting ? "Signing in…" : "Sign in"}
        </button>
      </form>
    </main>
  );
}
