"use client";

import { useActionState, useState } from "react";
import { closeRequestAction, type ActionState } from "@/app/(admin)/actions";
import { FormMessage } from "./form-message";

/** "Close request" with a required reason; a confirm step guards the click. */
export function CloseRequestForm({ requestId }: { requestId: string }) {
  const [state, formAction, pending] = useActionState<ActionState, FormData>(closeRequestAction, null);
  const [open, setOpen] = useState(false);

  if (state?.ok) return <FormMessage state={state} />;

  return (
    <div className="flex flex-col gap-3">
      <FormMessage state={state} />
      {open ? (
        <form
          action={formAction}
          className="flex flex-col gap-3 rounded-lg border border-error/40 bg-surface-lowest p-4"
        >
          <input type="hidden" name="requestId" value={requestId} />
          <p className="text-sm text-on-surface-variant">
            The request is cancelled for everyone. The clinic gets your reason; the assigned or interested
            specialists are told it was closed by Dental Connect.
          </p>
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-semibold text-on-surface">Reason (sent to the clinic)</span>
            <textarea
              name="note"
              rows={3}
              maxLength={500}
              required
              className="rounded-md border border-outline-variant bg-surface-lowest px-3 py-2 text-on-surface outline-none focus:border-primary"
              placeholder="e.g. This looks like advertising rather than a clinical case."
            />
          </label>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setOpen(false)}
              disabled={pending}
              className="flex-1 rounded-full border border-outline-variant px-5 py-2.5 text-sm font-semibold text-on-surface"
            >
              Back
            </button>
            <button
              type="submit"
              disabled={pending}
              className="flex-1 rounded-full bg-error px-5 py-2.5 text-sm font-semibold text-on-primary disabled:opacity-60"
            >
              {pending ? "Closing…" : "Confirm close"}
            </button>
          </div>
        </form>
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="self-start rounded-full border border-error px-5 py-2.5 text-sm font-semibold text-error"
        >
          Close request
        </button>
      )}
    </div>
  );
}
