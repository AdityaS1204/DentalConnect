import { NextResponse } from "next/server";
import { isCurrentUserAdmin } from "@dc/shared";
import { createClient } from "@/lib/supabase/server";
import { presignGet } from "@/lib/r2";

/** POST { key } -> { url }. Returns a short-lived presigned GET URL for an R2
 *  verification document. Admin-only. */
export async function POST(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user || !(await isCurrentUserAdmin(supabase))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let key: unknown;
  try {
    ({ key } = await request.json());
  } catch {
    return NextResponse.json({ error: "Invalid body" }, { status: 400 });
  }
  if (typeof key !== "string" || key.length === 0) {
    return NextResponse.json({ error: "Missing key" }, { status: 400 });
  }

  try {
    const url = await presignGet(key);
    return NextResponse.json({ url });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Presign failed" },
      { status: 500 },
    );
  }
}
