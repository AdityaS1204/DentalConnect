/**
 * Human-readable message for anything thrown. Supabase/PostgREST errors are
 * plain objects (not Error instances), so an `instanceof Error` check alone
 * hides their real message behind a generic fallback.
 */
export function toErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message) return error.message;
  if (error && typeof error === 'object' && 'message' in error) {
    const message = (error as { message?: unknown }).message;
    if (typeof message === 'string' && message) return message;
  }
  return fallback;
}
