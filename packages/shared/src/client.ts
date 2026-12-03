import {
  createClient,
  type SupabaseClient,
  type SupportedStorage,
} from '@supabase/supabase-js';
import type { Database } from './types/database';

export type DentalConnectClient = SupabaseClient<Database>;
export type { SupportedStorage, Session, User } from '@supabase/supabase-js';

export interface CreateClientOptions {
  url: string;
  key: string;
  /**
   * Platform-specific session storage. The mobile app injects the
   * `expo-sqlite/localStorage` shim; omit it for ephemeral/server use.
   */
  storage?: SupportedStorage;
}

/**
 * Builds a typed Supabase client. Platform-agnostic: callers inject their own
 * session storage so the same data-access layer works on RN, web admin, and
 * edge functions. `detectSessionInUrl` is false because auth redirects are
 * handled explicitly (deep links / none) rather than via the browser URL.
 */
export function createDentalConnectClient(options: CreateClientOptions): DentalConnectClient {
  return createClient<Database>(options.url, options.key, {
    auth: {
      storage: options.storage,
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: false,
    },
  });
}
