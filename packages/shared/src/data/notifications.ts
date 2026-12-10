import type { DentalConnectClient } from '../client';
import type { InboxNotification, PushPlatform } from '../types/database';

/** Links this device's Expo push token to the signed-in user (moves it if another user had it). */
export async function registerPushToken(
  client: DentalConnectClient,
  token: string,
  platform: PushPlatform,
): Promise<void> {
  const { error } = await client.rpc('register_push_token', { p_token: token, p_platform: platform });
  if (error) throw error;
}

/** Stops pushes to this device for the signed-in user (call before signing out). */
export async function unregisterPushToken(client: DentalConnectClient, token: string): Promise<void> {
  const { error } = await client.rpc('unregister_push_token', { p_token: token });
  if (error) throw error;
}

/** Inbox page size. */
export const INBOX_PAGE_SIZE = 30;

/** My stored notifications, newest first. Pass the last id you have as `before` to load older ones. */
export async function listMyNotifications(
  client: DentalConnectClient,
  before: number | null = null,
  limit: number = INBOX_PAGE_SIZE,
): Promise<InboxNotification[]> {
  const { data, error } = await client.rpc('list_my_notifications', { p_before: before, p_limit: limit });
  if (error) throw error;
  return ((data as InboxNotification[] | null) ?? []).map((n) => ({
    ...n,
    id: Number(n.id),
    data: n.data ?? {},
  }));
}

/** How many of my notifications are unread (the bell badge). */
export async function getUnreadNotificationCount(client: DentalConnectClient): Promise<number> {
  const { data, error } = await client.rpc('unread_notification_count');
  if (error) throw error;
  return Number(data ?? 0);
}

/** Marks my notifications with id <= `upTo` as read (ones that arrive later stay unread). */
export async function markNotificationsRead(client: DentalConnectClient, upTo: number): Promise<void> {
  const { error } = await client.rpc('mark_notifications_read', { p_up_to: upTo });
  if (error) throw error;
}

/** Badge text: hidden at 0, "9+" above 9. */
export function badgeLabel(count: number): string | null {
  if (!count || count < 1) return null;
  return count > 9 ? '9+' : String(count);
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** Compact inbox time: "Just now", "5m", "3h", "Yesterday", "4d", then "12 Dec". */
export function notificationTime(iso: string, now: Date = new Date()): string {
  const t = new Date(iso);
  const mins = Math.floor((now.getTime() - t.getTime()) / 60_000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h`;
  const days = Math.floor(hours / 24);
  if (days === 1) return 'Yesterday';
  if (days < 7) return `${days}d`;
  return `${t.getDate()} ${MONTHS[t.getMonth()]}`;
}
