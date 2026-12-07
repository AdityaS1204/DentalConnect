import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import type { Database } from "@dc/shared";
import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Per-request Supabase client bound to the request cookies. Create a new one
 * for every request (never cache at module scope). `setAll` throws when called
 * from a Server Component render — that is expected and ignored (cookies are
 * refreshed from Server Actions / Route Handlers instead).
 */
export async function createClient(): Promise<SupabaseClient<Database>> {
  const cookieStore = await cookies();
  return createServerClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options),
            );
          } catch {
            // Called from a Server Component render — safe to ignore.
          }
        },
      },
    },
  );
}
