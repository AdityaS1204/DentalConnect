# Live requests: reactions, clinic selection, realtime (design)

Date: 2026-12-08 · Status: approved by user in chat ("lets go with the prd…", "yes built it")

## Intent
Follow PRD §6.5–6.7: an open request collects interest from several specialists, and the clinic picks one.
This replaces "first to accept wins". Changes appear live on both sides (§6, §20) without waiting for a poll.

## Goals
- Specialist on an open request: **I'm Interested** / **Not Interested**, and can **withdraw** before the
  clinic decides. A new **Interested** tab in Requests lists their responses (PRD "Live Request Responses").
- Clinic on its open pending request: an **Interested Specialists** list (photo, name, verified,
  qualifications, experience, city, distance) with **View Profile** and **Select**.
- Selecting is atomic (`assign_consultant_to_request`, row locked `for update`): the request becomes
  `accepted` with that consultant. Reactions become `selected` for the chosen specialist and `filled` for
  the other interested ones.
- Notifications (via the existing outbox):
  - clinic "New interest in your case"
  - chosen specialist "You've been selected"
  - others **"Case filled"**: *"<Clinic> went with another specialist for <treatment>. Thanks for your interest
    — more cases near you are on the way."*
  - interested specialists are also told if the clinic cancels.
- Wording (user asked for polite copy instead of "Not selected"): reaction chips are *Interest sent*,
  *Selected*, **Position filled**, *Withdrawn*.
- Direct requests are unchanged.

## Non-goals
Shortlist, rejecting one specialist at a time, request expiry, in-app notification list.

## Approaches
1. **Reactions table + RPCs + realtime pings to per-user private channels (chosen).** The DB sends
   `realtime.send(..., topic 'user:<uid>', private)` for every outbox row, plus silent pings (withdrawal,
   a request leaving the feed). The app re-fetches through the existing RPCs. All permission checks stay in
   the RPCs, and no case data travels over the socket.
2. Postgres Changes on the tables. Rejected: specialists can't SELECT open requests under RLS (they read
   them through RPCs), so they'd get nothing, or RLS would have to be loosened.
3. Polling only, made faster. Rejected: it feels slow and wastes battery and data.

## Design
- **Migration `20261213120000_live_reactions.sql`**
  - Enum `reaction_status`.
  - `consultation_reactions(request_id, consultant_id, status, timestamps)` with PK on the pair.
    RLS: the consultant reads their own rows; the clinic reads rows on its requests.
  - RPCs:
    - `react_to_request`, `withdraw_reaction`
    - `list_request_reactions` (clinic)
    - `list_my_reactions(p_id default null)` (specialist; consultation-shaped rows + reaction status, so
      filled cases stay readable)
    - `assign_consultant_to_request`
  - `respond_to_consultation` on an open request: accept = react (for older app builds), decline =
    dismiss as today.
  - `dc_consultation_notify`: no "accepted" push to the clinic for open requests (the clinic did it).
    On cancel, notify the interested specialists.
  - Reaction trigger → outbox.
  - `dc_realtime_ping(user, consultation, kind)`: never raises. It's called from `dc_enqueue_notification`,
    and for silent changes. Assigning or cancelling an open request pings everyone who was notified about it.
  - RLS policy on `realtime.messages`: a user may receive only `user:<their uid>` broadcasts.
- **Mobile `src/lib/realtime.tsx`**
  - `RealtimeProvider` holds one private channel per signed-in, verified user.
  - `useRealtimeRefresh(cb, consultationId?)` subscribes a screen to pings.
  - `useLiveValue` takes a `realtime` option, so lists reload on any ping and detail screens on pings
    for their consultation.
  - The fallback poll drops to 2 minutes.
- **Reconnect strategy**
  - App goes to the background: remove the channel and disconnect the socket. The OS would kill it anyway,
    and this frees a connection slot.
  - App becomes active: rejoin, then emit a **resync** so every mounted screen re-fetches what it missed
    (broadcasts aren't replayed).
  - `CHANNEL_ERROR` / `TIMED_OUT`: tear down and retry with backoff (1 s → 2 s → 5 s → 10 s → 30 s cap), and
    resync on the next `SUBSCRIBED`.
  - Login token refreshes reach Realtime automatically (supabase-js 2.120).

## User actions
Apply the migration. In Supabase Realtime Settings, turn **off "Allow public access"** so private
channels are enforced.
