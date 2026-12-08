/**
 * Where a tapped notification should take the user. The server puts an in-app
 * path in `data.url` (e.g. `/clinic-requests/<id>`). Only plain app paths are
 * accepted, so a payload can never open an external URL or a scheme link.
 */
const APP_PATH = /^\/[a-z0-9-]+(?:\/[A-Za-z0-9-]+)*$/;

export function notificationHref(data: unknown): string | null {
  if (!data || typeof data !== 'object') return null;
  const url = (data as { url?: unknown }).url;
  return typeof url === 'string' && APP_PATH.test(url) ? url : null;
}
