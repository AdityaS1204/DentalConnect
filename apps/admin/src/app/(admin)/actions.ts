"use server";

import {
  accountActionNeedsNote,
  adminCloseRequest,
  adminSetProfileStatus,
  isCurrentUserAdmin,
  type AdminProfileAction,
} from "@dc/shared";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

/** Result shown next to an admin form. */
export type ActionState = { error?: string; ok?: string } | null;

const ACTIONS: AdminProfileAction[] = ["approve", "reject", "request_documents", "suspend", "reinstate"];

const DONE: Record<AdminProfileAction, string> = {
  approve: "Approved. They've been notified.",
  reject: "Rejected. They'll see your note in the app.",
  request_documents: "Sent back for documents. They'll see your note and can upload again.",
  suspend: "Suspended. They've been signed out of the main app and notified.",
  reinstate: "Reinstated. They've been notified.",
};

async function requireAdmin() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user || !(await isCurrentUserAdmin(supabase))) {
    throw new Error("Not authorized");
  }
  return supabase;
}

function messageOf(e: unknown): string {
  if (e && typeof e === "object" && "message" in e && typeof e.message === "string") return e.message;
  return "Something went wrong. Try again.";
}

export async function signOutAction() {
  const supabase = await createClient();
  await supabase.auth.signOut({ scope: "local" });
  redirect("/login");
}

/** Approve / reject / request documents / suspend / reinstate an account. */
export async function accountAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const profileId = String(formData.get("profileId") ?? "");
  const action = String(formData.get("action") ?? "") as AdminProfileAction;
  const note = String(formData.get("note") ?? "").trim();
  if (!profileId || !ACTIONS.includes(action)) return { error: "Unknown action." };
  if (accountActionNeedsNote(action) && !note) return { error: "Add a note — the user will see it." };

  try {
    const supabase = await requireAdmin();
    await adminSetProfileStatus(supabase, profileId, action, note || null);
  } catch (e) {
    return { error: messageOf(e) };
  }
  revalidatePath("/", "layout");
  return { ok: DONE[action] };
}

/** Close an inappropriate consultation request (reason goes to the clinic). */
export async function closeRequestAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const id = String(formData.get("requestId") ?? "");
  const note = String(formData.get("note") ?? "").trim();
  if (!id) return { error: "Unknown request." };
  if (!note) return { error: "Add a reason — the clinic will see it." };

  try {
    const supabase = await requireAdmin();
    await adminCloseRequest(supabase, id, note);
  } catch (e) {
    return { error: messageOf(e) };
  }
  revalidatePath("/", "layout");
  return { ok: "Request closed. The clinic and any specialists involved have been notified." };
}
