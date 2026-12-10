# Admin panel (PRD §10) — design

**Intent.** Let the team run Dental Connect from the admin web app without touching the database: see the
platform at a glance, review and police accounts, and step in on inappropriate requests, with every admin
action recorded permanently.

**Decided with the user (2026-12-11).** Order: (1) dashboard + full user lists + action log, (2) suspend +
request additional documents, (3) live-request monitoring. Specialty management is deferred (specialties are a
fixed list baked into the apps; making them editable ripples through registration, search and icons).

## Approaches considered

- **A. Admin RPCs that change state and write the log in one transaction (chosen).** Security-definer functions
  check `is_admin()`, validate the transition, update the row, insert into `admin_actions`, and notify. The log
  can't drift from reality and the rules live in one place.
- B. Keep direct table updates from the admin app (today's `profiles_update_admin` policy) and log from the
  Next.js server action. Two writes that can disagree; any admin session could skip the log.
- C. A trigger that logs every profile change. Can't capture the admin's note or intent ("request documents"
  vs "reject").

## Security fix bundled in

Today any signed-in user can `update profiles set status = 'verified'` on their own row (the code even notes
it). A `BEFORE INSERT/UPDATE` trigger on `profiles` now limits non-privileged sessions to: insert as
`incomplete`, and move `incomplete → pending` (submitting documents). Everything else is admin-RPC only. The
direct admin UPDATE policy is dropped.

## Account states

`incomplete → pending → verified`, plus `rejected` and the new `suspended`. Admin actions:

| Action            | From                  | To          | Note     | User sees                                     |
|-------------------|-----------------------|-------------|----------|-----------------------------------------------|
| Approve           | pending, rejected     | verified    | optional | "You're verified" notification                |
| Reject            | pending               | rejected    | required | status screen shows the note                  |
| Request documents | pending, rejected     | incomplete  | required | status screen shows the note + upload again   |
| Suspend           | verified              | suspended   | required | push + locked out to status screen with note  |
| Reinstate         | suspended             | verified    | optional | "Your account is active again" notification   |

The note lives on `profiles.review_note` (shown in the app); it clears when the user resubmits. Suspended
accounts drop out of search and new requests automatically (those require `verified`). The app refreshes the
profile on a realtime `account.status` ping and when the status screen regains focus.

## Live-request monitoring

Admin lists every consultation request (filters: Live, Active, Completed, Cancelled, All), opens one to see
the case, attachments, clinic, assigned specialist and everyone who reacted, and can **Close** a pending or
accepted request with a required reason. Close = `cancelled` + `admin_closed_at/admin_close_note`; the clinic,
the assigned specialist and interested specialists are told it was closed by Dental Connect (not by the clinic).

## Dashboard

KPIs from PRD §10.1 (clinics/specialists total, pending, verified; suspended; active requests; live requests;
completed) plus the latest admin actions.

## Left to the builder

Table layout, filter UI, copy details, pagination size.
