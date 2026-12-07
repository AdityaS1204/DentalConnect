"use client";

import { useState } from "react";

/** Fetches a short-lived presigned URL for a private doc and opens it. */
export function DocLink({ docKey, label }: { docKey: string; label: string }) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const open = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/doc-url", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ key: docKey }),
      });
      const data = (await res.json()) as { url?: string; error?: string };
      if (!res.ok || !data.url) throw new Error(data.error ?? "Could not open document");
      window.open(data.url, "_blank", "noopener,noreferrer");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not open document");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex items-center gap-3">
      <button
        type="button"
        onClick={open}
        disabled={loading}
        className="rounded-full border border-primary px-4 py-2 text-sm font-semibold text-primary disabled:opacity-50"
      >
        {loading ? "Opening…" : label}
      </button>
      {error ? <span className="text-sm text-error">{error}</span> : null}
    </div>
  );
}
