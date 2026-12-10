"use client";

import {
  accountActionNeedsNote,
  allowedAccountActions,
  type AdminProfileAction,
  type VerificationStatus,
} from "@dc/shared";
import { useActionState, useState } from "react";
import { accountAction, type ActionState } from "@/app/(admin)/actions";
import { FormMessage } from "./form-message";

const LABEL: Record<AdminProfileAction, string> = {
  approve: "Approve",
  reject: "Reject",
  request_documents: "Request documents",
  suspend: "Suspend",
  reinstate: "Reinstate",
};

const EXPLAIN: Record<AdminProfileAction, string> = {
  approve: "They get full access and a “You're verified” notification.",
  reject: "Their application is closed. Your note is shown to them in the app.",
  request_documents: "Their account goes back to the upload step. Your note tells them what to send.",
  suspend:
    "They're locked out of the app right away and can't be found or receive requests. Your note is shown to them.",
  reinstate: "They get full access again and a notification.",
};

const DANGER = new Set<AdminProfileAction>(["reject", "suspend"]);

/** Account action buttons for the current status; each opens a confirm step (with a note where needed). */
export function AccountActions({
  profileId,
  status,
  name,
}: {
  profileId: string;
  status: VerificationStatus;
  name: string;
}) {
  const [state, formAction, pending] = useActionState<ActionState, FormData>(accountAction, null);
  const [picked, setChosen] = useState<AdminProfileAction | null>(null);
  const actions = allowedAccountActions(status);
  // Every successful action changes the status, which drops the picked action
  // from the list and closes the confirm step; errors keep it open.
  const chosen = picked && actions.includes(picked) ? picked : null;

  if (actions.length === 0) {
    return (
      <div className="flex flex-col gap-2">
        <FormMessage state={state} />
        <p className="text-sm text-on-surface-variant">
          {status === "incomplete"
            ? "Waiting for the user to upload their documents."
            : "No actions available in this state."}
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <FormMessage state={state} />
      {chosen ? (
        <form
          action={formAction}
          className="flex flex-col gap-3 rounded-lg border border-outline-variant/60 bg-surface-lowest p-4"
        >
          <input type="hidden" name="profileId" value={profileId} />
          <input type="hidden" name="action" value={chosen} />
          <p className="text-sm font-semibold text-on-surface">
            {LABEL[chosen]} {name}?
          </p>
          <p className="text-sm text-on-surface-variant">{EXPLAIN[chosen]}</p>
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-semibold text-on-surface">
              Note to the user{accountActionNeedsNote(chosen) ? "" : " (optional)"}
            </span>
            <textarea
              name="note"
              rows={3}
              maxLength={500}
              required={accountActionNeedsNote(chosen)}
              className="rounded-md border border-outline-variant bg-surface-lowest px-3 py-2 text-on-surface outline-none focus:border-primary"
              placeholder={
                chosen === "request_documents"
                  ? "e.g. Your DCI certificate scan is blurry — please upload a clearer copy."
                  : "Explain the decision in a sentence or two."
              }
            />
          </label>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setChosen(null)}
              disabled={pending}
              className="flex-1 rounded-full border border-outline-variant px-5 py-2.5 text-sm font-semibold text-on-surface"
            >
              Back
            </button>
            <button
              type="submit"
              disabled={pending}
              className={`flex-1 rounded-full px-5 py-2.5 text-sm font-semibold disabled:opacity-60 ${
                DANGER.has(chosen) ? "bg-error text-on-primary" : "bg-primary text-on-primary"
              }`}
            >
              {pending ? "Saving…" : `Confirm ${LABEL[chosen].toLowerCase()}`}
            </button>
          </div>
        </form>
      ) : (
        <div className="flex flex-wrap gap-2">
          {actions.map((a) => (
            <button
              key={a}
              type="button"
              onClick={() => setChosen(a)}
              className={`rounded-full px-5 py-2.5 text-sm font-semibold ${
                a === "approve" || a === "reinstate"
                  ? "bg-primary text-on-primary"
                  : DANGER.has(a)
                    ? "border border-error text-error"
                    : "border border-outline-variant text-on-surface"
              }`}
            >
              {LABEL[a]}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
