"use client";

import { useActionState } from "react";
import { accountAction, type ActionState } from "@/app/(admin)/actions";
import { pillButton } from "./page-ui";

/** One-click Approve for a pending account whose documents are all uploaded. */
export function QuickApprove({ profileId, name }: { profileId: string; name: string }) {
  const [state, formAction, pending] = useActionState<ActionState, FormData>(accountAction, null);
  return (
    <form action={formAction} className="inline-flex items-center gap-2">
      <input type="hidden" name="profileId" value={profileId} />
      <input type="hidden" name="action" value="approve" />
      {state?.error && (
        <span role="alert" className="max-w-40 truncate text-xs text-error" title={state.error}>
          {state.error}
        </span>
      )}
      <button type="submit" disabled={pending} className={pillButton.filled} aria-label={`Approve ${name}`}>
        {pending ? "Approving…" : "Approve"}
      </button>
    </form>
  );
}
