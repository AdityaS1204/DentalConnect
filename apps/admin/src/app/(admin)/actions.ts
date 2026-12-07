"use server";

import { isCurrentUserAdmin, setVerificationStatus } from "@dc/shared";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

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

export async function signOutAction() {
  const supabase = await createClient();
  await supabase.auth.signOut({ scope: "local" });
  redirect("/login");
}

export async function approveAction(formData: FormData) {
  const profileId = String(formData.get("profileId"));
  const supabase = await requireAdmin();
  await setVerificationStatus(supabase, profileId, "verified");
  redirect("/");
}

export async function rejectAction(formData: FormData) {
  const profileId = String(formData.get("profileId"));
  const supabase = await requireAdmin();
  await setVerificationStatus(supabase, profileId, "rejected");
  redirect("/");
}
