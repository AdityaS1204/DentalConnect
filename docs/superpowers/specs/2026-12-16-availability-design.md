# Specialist Availability — design (2026-12-16)

## Intent
Replace the "Coming next" Availability tab (specialist side) with the Stitch
"Manage Availability" screen, so specialists state when and how they work and
clinics send requests for times the specialist can make (fewer declines).
PRD §2.2 "Manage availability", §4.5 "Available days / time slots".

## Goals
- Specialist manages, in one tab: consultation modes, service location, weekly
  hours, time off.
- Clinics see weekly hours + upcoming time off on the specialist's public profile.
- Direct request form shows a soft hint when the preferred time is outside the
  specialist's hours or on a day off.

## Non-goals (later)
- Multiple service locations (one base city + radius stays).
- Search "Preferred date" filter / ranking by availability.
- Blocking requests outside hours; auto-scheduling.

## Approaches
1. **Weekly recurring hours + dated time off** (picked by user). Set once, stays
   true; time off covers holidays.
2. Dated one-off slots (literal Stitch cards "Mon, 24 Nov"). Precise, but
   specialists must keep adding slots or look unavailable.
3. Weekly hours stored as jsonb on `consultant_profiles` (instead of tables).
   Simpler write, but no per-row RLS/constraints; rejected.

## Design
**Data (migration `20261217120000_availability.sql`):**
- `consultant_weekly_hours(id, consultant_id → profiles, weekday smallint 0–6
  (Sun=0), start_minute, end_minute)`; check `0 ≤ start < end ≤ 1440`, end-start
  ≥ 30; overlap on the same weekday rejected by an exclusion
  constraint (migration `20261218120000_availability_no_overlap.sql`).
- `consultant_time_off(consultant_id, off_date date, primary key both)`.
- RLS: a specialist reads/writes only own rows; explicit grants to
  `authenticated`. Clinics read through security-definer RPC
  `get_consultant_availability(p_consultant_id)` (verified specialists only,
  readable by verified clinics or the specialist themself; time off from today
  on, "today" in India time).
- Times are wall-clock local time (all users in India); no tz conversion.

**Specialist tab (`consultant-availability`):** Stitch layout.
- Consultation Modes card: two checkboxes, save on toggle (existing
  `consultation_modes`; at least one must stay on).
- Service Location: chip "Pune (Within 20 km)" → opens existing
  `consultant-profile/locations` editor; "Set location" chip if empty.
- Weekly Hours: card per range ("Mon · 5:00 PM – 8:00 PM", edit/delete) sorted by
  day then time; "Add Time Slot" opens a sheet with day chips (multi-select on
  add) + start/end time chips (30-min steps, 6 AM–10 PM). Delete via ConfirmSheet.
- Time Off: upcoming dates as removable chips + "Add day off" (14-day picker
  like the request form's, extended to 60 days). Past dates hidden.

**Clinic side:**
- Public profile (`clinic-search/[id]`): "Availability" section — hours grouped
  by day ("Mon, Wed · 5–8 PM"), "Away: 24 Dec, 25 Dec"; hidden when neither hours nor days off are set (days off alone still show, and still trigger the "away" hint).
- Request form (`clinic-requests/new`, direct only): under the date field, a
  warning-coloured hint "Outside Dr X's usual hours" / "Dr X is away that day".
  Never blocks.

**Shared:** `@dc/shared` data fns (`getMyAvailability`, `addWeeklyHours`,
`updateWeeklyHours`, `deleteWeeklyHours`, `addTimeOff`, `removeTimeOff`,
`getConsultantAvailability`) + pure helpers (`formatMinutes`,
`isWithinAvailability`, `groupHoursForDisplay`) with unit tests.

## Left to the builder
Component split, exact copy, empty-state wording.
