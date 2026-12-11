# Live request expiry + confirm scheduling / reschedule — design

PRD §6.2 (request expiry), §8.3 (Confirm Scheduling, Reschedule Request). The wider
status overhaul (§5.2 Scheduled / In Progress / Closed, §8 tabs) is deliberately
**not** part of this: consultation status stays `pending → accepted → completed`.

Migration: `supabase/migrations/20261216120000_expiry_scheduling.sql`.

## Live request expiry (decisions: duration picker, notify both)

- `consultation_requests.expires_at` — open requests only. Clinic picks 6 h / 12 h /
  24 h / 3 days on the form (default 24 h); stored as `least(now() + hours, preferred_at)`.
  Older app builds that don't send it get 24 h.
- New statuses: `consultation_status 'expired'`, `reaction_status 'expired'`.
- Enforcement is time-based, so it is exact even before the job runs:
  `dc_open_request_visible_to` requires `expires_at > now()` (feed, reacting,
  attachments), `assign_consultant_to_request` refuses expired requests.
- `dc_expire_requests()` (pg_cron, every minute) flips due requests to `expired`
  and their `interested` reactions to `expired`. The consultation trigger tells the
  clinic ("Your request expired") and interested specialists ("Request expired");
  everyone else who was told about it gets a silent realtime ping.
- Clinic can **Publish Again** (`republish_request`): new open request with the same
  case + attachments, a new preferred time and expiry.
- The app derives "expired" from `expires_at` too (`effectiveStatus`), so the UI is
  right between the deadline and the job.

## Confirm scheduling / reschedule (decision: propose / confirm)

Schedule is tracked beside the status (`accepted` throughout):

| column | meaning |
| --- | --- |
| `scheduled_at` | agreed / proposed time; set to `preferred_at` when the request is accepted |
| `schedule_confirmed_at` | null = awaiting the specialist's confirmation |
| `reschedule_proposed_at`, `_by`, `reschedule_note` | an open reschedule request |

- Accepted (direct accept or clinic selection) → time = clinic's preferred time,
  **awaiting confirmation**. Specialist: **Confirm Time** or **Propose Another Time**.
- Either side can **request a reschedule** (new time + optional note). The other side
  **accepts** (time moves, schedule confirmed) or **declines** (time unchanged). The
  proposer can **withdraw** it. A new proposal from the other side replaces the open one.
- Every step notifies the other party (push + inbox) via `dc_enqueue_notification`.
- "Upcoming" (Home KPIs, next visit) uses `scheduled_at`.

RPCs: `confirm_consultation_schedule`, `request_reschedule`, `respond_to_reschedule`,
`withdraw_reschedule`, `republish_request`; `create_consultation_request` gains
`p_expires_in_hours`.

Admin: `expired` badge; Live filter / KPI exclude expired; "Cancelled / expired" filter.
