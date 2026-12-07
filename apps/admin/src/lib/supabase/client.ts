import { createBrowserClient } from "@supabase/ssr";
import type { Database } from "@dc/shared";

/** Browser Supabase client (singleton under the hood) for the login form. */
export function createClient() {
  return createBrowserClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
  );
}
