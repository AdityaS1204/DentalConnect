import type { ActionState } from "@/app/(admin)/actions";

/** Success or error line under an admin form. */
export function FormMessage({ state }: { state: ActionState }) {
  if (state?.error) {
    return (
      <p role="alert" className="rounded-md bg-error-container px-3 py-2 text-sm text-on-error-container">
        {state.error}
      </p>
    );
  }
  if (state?.ok) {
    return (
      <p
        role="status"
        className="rounded-md bg-success-container px-3 py-2 text-sm text-on-success-container"
      >
        {state.ok}
      </p>
    );
  }
  return null;
}
