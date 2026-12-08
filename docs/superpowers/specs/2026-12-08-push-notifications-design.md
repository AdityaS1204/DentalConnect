# Push notifications: consultation events (design)

Date: 2026-12-08 · Status: approved by user ("move ahead and implement")

## Intent
People hear about consultation events without the app open. This is the first slice of a general
notification system. Later the user wants local, on-device notifications too, such as inactivity
reminders. Those are out of scope now, but the design must leave room for them.

## Goals
- Specialist: new direct request; new open request in their area (the same visibility rule as the feed);
  clinic cancelled a direct request.
- Clinic: request accepted, declined, completed.
- Tapping a notification opens that consultation's detail screen.
- Sending is generic: any server-side event writes a row to one outbox.

## Non-goals (now)
- In-app notification list or bell, notification preferences, local reminders, messaging, iOS APNs setup
  (needs a paid Apple account; EAS handles it later).

## Approaches considered
1. **Outbox table + DB trigger + Edge Function dispatcher (chosen).** Triggers on `consultation_requests`
   write `notification_outbox` rows (title/body/data built in SQL). An outbox insert kicks the
   `notify-dispatch` Edge Function through `pg_net`. The dispatcher claims pending rows, sends them to the
   Expo push API, and marks the results. Durable and retryable, with one path for every future server event.
2. Supabase Database Webhook (dashboard) straight to a function per event. Less SQL, but the config lives
   in the dashboard, not the repo, and there's no retry or history.
3. Client-side sends after each RPC. Rejected: it's unreliable, and it exposes tokens to other users.

## Design
- **DB (migration `20261212120000_notifications.sql`)**
  - `push_tokens(token pk, user_id, platform, timestamps)`. RPCs `register_push_token` and
    `unregister_push_token`. RLS on, and clients never read other users' tokens.
  - `notification_outbox(id, user_id, kind, title, body, data jsonb, created_at, claimed_at, sent_at,
    attempts, last_error)`. Service role only.
  - `dc_enqueue_notification(...)` helper, plus the triggers on consultation insert and status change.
  - `dc_kick_notify_dispatch()`: an after-insert statement trigger on the outbox. It calls `net.http_post`
    with the URL and secret read from Vault (`notify_dispatch_url`, `notify_dispatch_secret`). Any error
    is swallowed, so a notification failure never blocks a consultation write.
  - Service-role RPCs: `claim_notifications(limit)` (`for update skip locked`; reclaims rows stuck for
    more than 5 min; gives up after 5 attempts) and `finish_notifications(...)`.
- **Edge Function `notify-dispatch`** (deployed with `--no-verify-jwt`; checks the
  `x-dispatch-secret` header against `NOTIFY_DISPATCH_SECRET`). Testable `handler.ts` with injected
  dependencies. Batches of ≤100 messages to `https://exp.host/--/api/v2/push/send`. Deletes the token on
  `DeviceNotRegistered`.
- **Mobile `src/lib/notifications/`**: the foreground handler, the Android channel `consultations`,
  permission + Expo token (projectId from `Constants.expoConfig.extra.eas.projectId ??
  Constants.easConfig.projectId`), and registration via RPC once a verified user is signed in. The token
  is unregistered before sign-out. Tap → `router.push(data.url)`, including a cold start. Pure helpers
  (url parsing) are unit-tested. Local scheduling goes in this module later.
- **Shared**: RPC wrappers `registerPushToken` / `unregisterPushToken` and their DB types.

## Left to the builder
Copy text, and when to ask for permission (on reaching the home tabs). If there's no EAS projectId,
registration is skipped and a warning is logged.

## User actions
`eas init` (projectId), Firebase project + `google-services.json`, FCM V1 key uploaded to EAS, the
Vault secrets + function secret, deploy `notify-dispatch`, apply the migration, and a new dev build.
